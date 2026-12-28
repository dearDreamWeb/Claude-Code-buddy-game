import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { addBlessing, createRun, recordNodeReward, updateCarry } from '../src/services/simulatedUniverse/RunService.js';
import { createSimUniverseState, currentSuPeriodKey } from '../src/services/simulatedUniverse/StateService.js';
import { getProgress } from '../src/config/simulatedUniverse/nodeMap.js';
import { runLoop } from '../src/cli/menus/simulatedUniverse/runLoop.js';
import { showSimUniverseMenu } from '../src/cli/menus/simulatedUniverse/mainEntry.js';
import { handleEventNode, handleRestNode } from '../src/cli/menus/simulatedUniverse/nodeHandlers.js';
import { promptBlessingPick } from '../src/cli/menus/simulatedUniverse/blessingPicker.js';
import { calculateNodeReward, generatePlanarOrnament } from '../src/services/simulatedUniverse/RewardService.js';
import { countBlessingsByPath, getRandomBlessing } from '../src/services/simulatedUniverse/BlessingService.js';
import { isMainMenuSignal, MAIN_MENU_SIGNAL, persistPromptSaveContext, setPromptSaveStorage, consumeLastPromptSavedData } from '../src/cli/menuUtils.js';
import { mockPrompt, immediateTimeout, assertPresent } from './testHelpers.js';
import type { SaveData } from '../src/types/game.js';
import type { SuNodeType, SuRun } from '../src/types/simUniverse.js';
import { expToLevel } from '../src/core/experience.js';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { enhanceRelic, enhanceLightCone } from '../src/logic/Equipment.js';
import { getCurioById } from '../src/config/simulatedUniverse/curios.js';
import { SU_EVENTS } from '../src/config/simulatedUniverse/events.js';
import { MAX_STAMINA_OVERFLOW } from '../src/config/game.config.js';
import { createCombatant } from '../src/core/battleCombatant.js';
import { applyRunCarryEffects, applySuBattleBonuses, buildSuBattleOverrides, runSuBossBattle } from '../src/services/simulatedUniverse/BattleAdapter.js';
import { createBattleResourceContext } from '../src/core/battleResourceContext.js';
import { applyIncomingDamage, executeSkill, getAvailableSkills, processActorTurnStart } from '../src/core/battle.js';
import { TIER1_ENEMIES } from '../src/config/enemies/tier1.js';
import { buildSkillDeclaration } from '../src/services/BattleLogger.js';
import { t } from '../src/i18n/index.js';
import { addBleedDot, detonateDotsOnTarget } from '../src/core/battleDotSystem.js';
import { runFollowUpChain } from '../src/core/battleFollowUp.js';
import { createSummonCombatant } from '../src/core/battleSummon.js';
import { runTeamBattle } from '../src/services/teamBattleRunner.js';
import { applyToughnessOnHit } from '../src/core/battleToughness.js';
import { SKILLS } from '../src/config/skills.config.js';

test('模拟宇宙命途专属祝福保留命途并计入回响进度', () => {
  const blessing = getRandomBlessing('path_normal', 'hunt');
  assert.ok(blessing);
  assert.equal(blessing.path, 'hunt');
  assert.equal(countBlessingsByPath([blessing]).hunt, 1);
});

test('模拟宇宙追击、持续伤害、护盾和存护减伤按祝福倍率实际结算', () => {
  const originalRandom = Math.random;
  try {
    Math.random = () => 0.5;
    const makeUnit = (speciesId: string) => {
      const template = PET_TEMPLATES[speciesId];
      const pet = createPet(template, template.name, 'common', 'calm');
      const unit = createCombatant({ ...pet, template }, true);
      Object.assign(unit, { entityId: pet.id, atk: 100, def: 100, crit: 0, maxHp: 1000, currentHp: 1000 });
      return unit;
    };
    const makeTarget = () => {
      const enemy = createCombatant({ ...TIER1_ENEMIES[0], level: 1 });
      Object.assign(enemy, { entityId: 'enemy', maxHp: 10000, currentHp: 10000, def: 0, shield: 0 });
      return enemy;
    };

    const actor = makeUnit('rabbit');
    const target = makeTarget();
    const damageContext = createBattleResourceContext(buildSuBattleOverrides({ singleTargetDmg: 0.12, dotDmgBonus: 0.15 }, {}));
    applySuBattleBonuses([actor], damageContext, null);
    assert.equal(executeSkill(actor, target, 'wind_slash', damageContext).damage, 168);
    const dotTarget = makeTarget();
    addBleedDot(dotTarget, actor, 0.04, 3);
    processActorTurnStart(dotTarget);
    assert.equal(dotTarget.currentHp, 9540);
    assert.equal(detonateDotsOnTarget(dotTarget, actor, 1, applyIncomingDamage, []), 460);

    const defender = makeUnit('warp_aventurine');
    const ally = makeUnit('rabbit');
    const shieldContext = createBattleResourceContext(buildSuBattleOverrides({ shieldBonus: 0.20, presReduceDmg: 0.15 }, {}));
    shieldContext._playerCombatants = [defender, ally];
    applySuBattleBonuses([defender, ally], shieldContext, null);
    executeSkill(defender, makeTarget(), 'warp_aventurine_skill', shieldContext);
    assert.equal(defender.shield, 372);
    assert.equal(ally.shield, 372);
    defender.shield = 0;
    ally.shield = 0;
    assert.equal(applyIncomingDamage(defender, 100).hpDamage, 85);
    assert.equal(applyIncomingDamage(ally, 100).hpDamage, 100);

    const shieldAttacker = makeUnit('rabbit');
    const shieldAttackContext = createBattleResourceContext(buildSuBattleOverrides({ shieldToAtk: 0.15 }, {}));
    applySuBattleBonuses([shieldAttacker], shieldAttackContext, null);
    shieldAttacker.shield = 100;
    assert.equal(executeSkill(shieldAttacker, makeTarget(), 'wind_slash', shieldAttackContext).damage, 172);
    const iceTarget = makeTarget();
    iceTarget.toughness = 1;
    const freezeContext = createBattleResourceContext(buildSuBattleOverrides({ freezeExtend: 1 }, {}));
    applyToughnessOnHit(actor, iceTarget, SKILLS.water_blast, [], applyIncomingDamage, {}, freezeContext);
    assert.equal(iceTarget.stunDuration, 2);

    const hunter = makeUnit('rat');
    hunter.battlePath = 'hunt';
    const followUpTarget = makeTarget();
    const followUpContext = createBattleResourceContext(buildSuBattleOverrides({ followUpDmg: 0.20 }, {}));
    applySuBattleBonuses([actor, hunter], followUpContext, null);
    Math.random = () => 0;
    runFollowUpChain({ playerCombatants: [actor, hunter], enemyFrontline: [followUpTarget], battleCtx: followUpContext }, actor, followUpTarget, 'basic_attack', { damage: 1, logs: [], hadCrit: false });
    assert.equal(followUpTarget.maxHp - followUpTarget.currentHp, 120);
  } finally {
    Math.random = originalRandom;
  }
});

test('模拟宇宙难度倍率实际作用于 Boss 韧性', async () => {
  const save = createWarpLaneDevSave();
  const oldRandom = Math.random;
  const toughness: number[] = [];
  try {
    for (const difficultyId of ['I', 'II', 'III', 'IV']) {
      Math.random = () => 0.5;
      let firstToughness: number | undefined;
      await runSuBossBattle(save.pets, save, buildSuBattleOverrides({}, {}), (_logs, frame) => {
        if (frame?.phase === 'start' && firstToughness === undefined) firstToughness = frame.enemies[0]?.maxToughness;
      }, null, { difficultyId });
      toughness.push(assertPresent(firstToughness));
    }
    assert.deepEqual(toughness, [1, 1.1, 1.2, 1.3].map(mult => Math.round(toughness[0] * mult)));
  } finally {
    Math.random = oldRandom;
  }
});

test('记忆祝福实际提高召唤物攻击、生命并在行动之后为主人回能', async () => {
  const template = PET_TEMPLATES.warp_jingyuan;
  const pet = createPet(template, template.name, 'common', 'calm');
  const owner = createCombatant({ ...pet, template }, true);
  owner.entityId = pet.id;
  owner.atk = 1000;
  owner.spd = 1;
  const baseSummon = createSummonCombatant(owner, pet, 'lightning_lord', true);
  const enemy = createCombatant({ ...TIER1_ENEMIES[0], level: 1 });
  enemy.spd = 1;
  enemy.currentHp = 1;
  const battleCtx = createBattleResourceContext(buildSuBattleOverrides({ summonAtkPct: 0.15, summonHpPct: 0.25, summonEnergy: 10 }, {}));
  const result = await runTeamBattle([owner], [enemy], [], null, { battleCtx, teamPets: [pet] });
  const summon = assertPresent(result.playerSummons[0]);
  assert.equal(summon.atk, Math.floor(baseSummon.atk * 1.15));
  assert.equal(summon.maxHp, Math.floor(baseSummon.maxHp * 1.25));
  assert.equal(owner.currentEnergy, 10);
  assert.equal(result.winner, 'player');
});

function makeSave() {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.simUniverseState = { ...createSimUniverseState(), periodKey: currentSuPeriodKey() };
  return save;
}

function runWithOnlyNode(type: SuNodeType) {
  const run = createRun('hunt');
  let pending = true;
  for (const world of run.nodeMap.worlds) {
    for (const node of world.nodes) {
      node.completed = !(pending && node.type === type);
      if (!node.completed) pending = false;
    }
  }
  assert.equal(pending, false);
  return run;
}

test('模拟宇宙事件、祝福和休整选择不会显示导致自动购买的返回选项', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldRandom = Math.random;
  const run = createRun('hunt');
  const initial = structuredClone(run);
  try {
    console.log = () => {};
    Math.random = () => 0;
    inquirer.prompt = mockPrompt(([question]) => {
      const options = question.choices.map(choice => choice.value);
      assert.ok(!options.includes('back'));
      assert.ok(options.includes(MAIN_MENU_SIGNAL));
      return { action: MAIN_MENU_SIGNAL };
    });
    const event = await handleEventNode(run);
    assert.equal(event.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(event.run, initial);

    const rest = await handleRestNode(run);
    assert.equal(rest.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(rest.run, initial);

    const blessing = assertPresent(getRandomBlessing('path_normal', 'hunt'));
    assert.equal((await promptBlessingPick([blessing])).signal, MAIN_MENU_SIGNAL);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    Math.random = oldRandom;
  }
});

test('模拟宇宙完成战斗和休整后等待回车时退出，保存已结算的节点', async () => {
  const save = createWarpLaneDevSave();
  save.simUniverseState = { ...createSimUniverseState(), periodKey: currentSuPeriodKey() };
  save.pets = save.pets.map(pet => ({ ...pet, level: 80, totalExp: expToLevel(80), breakthroughStage: 6 }));
  save.inventory.relics = save.inventory.relics.map(relic => enhanceRelic(relic, 15));
  save.inventory.lightCones = save.inventory.lightCones.map(cone => enhanceLightCone({ ...cone, breakthroughStage: 6 }, 80));
  const pet = save.pets[0];
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    for (const type of ['battle', 'rest'] as const) {
      const run = runWithOnlyNode(type);
      run.curios.push(assertPresent(getCurioById('curio_stamina_drink')));
      if (type === 'rest') run.carryState = { [pet.id]: { currentHp: 1, currentMp: 0 } };
      inquirer.prompt = mockPrompt(async ([question]) => {
        if (question.name === '_') {
          assert.equal(await persistPromptSaveContext(), true);
          throw interrupted;
        }
        const choices = question.choices.map(choice => choice.value);
        const pick = choices.includes('enter') ? 'enter' : choices.includes('heal') ? 'heal' : 0;
        return { [question.name]: pick };
      });
      await assert.rejects(runLoop(run, save.pets, save), error => error === interrupted);
      const storedRun: SuRun = assertPresent(assertPresent(saved as SaveData | null).simUniverseState?.activeRun);
      assert.equal(assertPresent(saved as SaveData | null).player.resources.stamina, save.player.resources.stamina + 5);
      assert.equal(getProgress(storedRun.nodeMap).done, getProgress(storedRun.nodeMap).total);
      if (type === 'battle') {
        assert.ok(storedRun.totalSuPoints > 0);
        assert.ok(storedRun.blessings.length > 0);
      } else {
        assert.equal(storedRun.totalSuPoints, 10);
        assert.deepEqual(storedRun.carryState, run.carryState);
        assert.deepEqual(storedRun.pendingCarryEffects, [{ hpPct: 0.5 }]);
      }
    }
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙休整与事件按实际生命和能量上限依次生效，不额外恢复 MP', async () => {
  const save = makeSave();
  const pet = save.pets[0];
  const unit = createCombatant({ ...pet, template: PET_TEMPLATES.rabbit }, true);
  unit.maxHp = 100;
  unit.currentHp = 20;
  unit.currentMp = 3;
  unit.currentEnergy = 0;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    let run = createRun('hunt');
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: 'heal' }));
    run = (await handleRestNode(run)).run;
    run.eventsSeen = SU_EVENTS.filter(event => event.id !== 'evt_treasure').map(event => event.id);
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: 2 }));
    run = (await handleEventNode(run)).run;
    run.eventsSeen = SU_EVENTS.filter(event => event.id !== 'evt_anomaly').map(event => event.id);
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: 0 }));
    run = (await handleEventNode(run)).run;
    applyRunCarryEffects([unit], run);
    assert.equal(unit.currentHp, 55);
    assert.equal(unit.currentMp, 3);
    assert.equal(unit.currentEnergy, 30);
    assert.deepEqual(updateCarry(run, null).pendingCarryEffects, []);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('模拟宇宙数值祝福和奇物真正改变战斗属性、回复和低血量减伤', () => {
  const pet = makeSave().pets[0];
  const unit = createCombatant({ ...pet, template: PET_TEMPLATES.rabbit }, true);
  Object.assign(unit, { entityId: pet.id, maxHp: 100, currentHp: 20, atk: 100, def: 100, spd: 100, crit: 20, critDmg: 100, breakDmg: 0 });
  const context = createBattleResourceContext(buildSuBattleOverrides(
    { atkPct: 0.12, teamAtkPct: 0.1, teamDefPct: 0.15, spdPct: 0.1, teamSpdPct: 0.08, teamHpPct: 0.1, regenPct: 0.03, critRate: 0.08, teamCritRate: 0.06, teamCritDmg: 12, breakDmgBonus: 0.15 },
    { teamDefPct: 0.12, teamHpPct: 0.15, regenPct: 0.02, allDmg: 0.08, lowHpReduce: 0.3, breakDmgBonus: 0.25 },
  ));
  applySuBattleBonuses([unit], context, { [pet.id]: { currentHp: 20 } });
  assert.equal(unit.atk, 122);
  assert.equal(unit.def, 127);
  assert.equal(unit.spd, 118);
  assert.equal(unit.maxHp, 125);
  assert.equal(unit.currentHp, 20);
  assert.equal(unit.crit, 34);
  assert.equal(unit.critDmg, 112);
  assert.equal(unit.breakDmg, 0.4);
  assert.equal(unit._envOutgoingMult, 1.08);
  assert.equal(applyIncomingDamage(unit, 10).hpDamage, 7);
  processActorTurnStart(unit);
  assert.equal(unit.currentHp, 19);
});

test('模拟宇宙幸运硬币提升精英掉落星级，双重祝福奖励同命途且不重复', () => {
  const oldRandom = Math.random;
  try {
    const draws = [0.1, 0.1, 0.1, 0.1, 0.1, 0.9, 0.9];
    Math.random = () => draws.shift() ?? oldRandom();
    const drops = calculateNodeReward('elite', { dropQualityUp: 1 }, 0).items;
    assert.equal(drops.length, 1);
    assert.equal(drops[0].stars, 4);

    Math.random = () => 0;
    const run = createRun('hunt');
    run.curios.push(assertPresent(getCurioById('curio_double_blessing')));
    const blessing = assertPresent(getRandomBlessing('path_normal', 'hunt'));
    const updated = addBlessing(run, blessing);
    assert.equal(updated.blessings.length, 2);
    assert.ok(updated.blessings.every(item => item.path === 'hunt' && item.tier === 'normal'));
    assert.notEqual(updated.blessings[0].id, updated.blessings[1].id);
    assert.equal(addBlessing(updated, blessing), updated);
  } finally {
    Math.random = oldRandom;
  }
});

test('模拟宇宙战技减耗与额外回能在零战技点时仍能正常结算', () => {
  const pet = makeSave().pets[0];
  const unit = createCombatant({ ...pet, template: PET_TEMPLATES.rabbit }, true);
  unit.skills = ['wind_slash'];
  const enemy = createCombatant({ ...TIER1_ENEMIES[0], level: 1 });
  enemy.currentHp = 1;
  enemy.weaknesses = ['wind'];
  const context = createBattleResourceContext({ ...buildSuBattleOverrides({ spDiscount: 1, skillEnergy: 8, weakDmg: 0.2, killAdvance: 0.5 }, {}), playerSp: 0 });
  applySuBattleBonuses([unit], context, null);
  assert.ok(getAvailableSkills(unit, context).some(skill => skill.id === 'wind_slash'));
  assert.ok(buildSkillDeclaration(unit, enemy, 'wind_slash', context).some(line => line.includes(t('battle.skill.cost.spZero'))));
  const result = executeSkill(unit, enemy, 'wind_slash', context);
  assert.ok(result.damage > 0);
  assert.equal(context.playerSp, 0);
  assert.equal(unit.currentEnergy, 38);
  assert.equal(unit.actionGauge, 5000);
});

test('模拟宇宙休整查看不消耗节点，金币不足的事件可以离开且不领取付费奖励', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    const run = runWithOnlyNode('rest');
    const picks = ['view_blessings', 'view_curios', MAIN_MENU_SIGNAL];
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: picks.shift() }));
    const rest = await handleRestNode(run);
    assert.equal(rest.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(rest.run, run);
    assert.equal(picks.length, 0);

    const poorRun = { ...run, gold: 0, eventsSeen: SU_EVENTS.filter(event => event.id !== 'evt_forge').map(event => event.id) };
    inquirer.prompt = mockPrompt(([question]) => {
      assert.ok(question.choices.filter(choice => typeof choice.value === 'number' && [0, 1, 2].includes(choice.value)).every(choice => choice.disabled));
      assert.ok(question.choices.some(choice => choice.value === -1));
      return { [question.name]: -1 };
    });
    const event = await handleEventNode(poorRun);
    assert.equal(event.run.gold, 0);
    assert.deepEqual(event.run.tempBuffs, poorRun.tempBuffs);
    assert.ok(event.run.eventsSeen.includes('evt_forge'));

    const save = makeSave();
    save.player.resources.stamina = MAX_STAMINA_OVERFLOW - 2;
    run.curios.push(assertPresent(getCurioById('curio_stamina_drink')));
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: question.choices?.some(choice => choice.value === 'enter') ? 'enter' : question.choices?.some(choice => choice.value === 'heal') ? 'heal' : '' }));
    const finished = await runLoop(run, save.pets, save);
    assert.equal(finished.resources.stamina, MAX_STAMINA_OVERFLOW);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('模拟宇宙交易站购买后退出和重新进入，保留扣款、奇物与商品售罄状态', async () => {
  const save = makeSave();
  const run = runWithOnlyNode('trade');
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : { type: 'curio', index: 0 } };
    });
    await assert.rejects(runLoop(run, save.pets, save), error => error === interrupted);
    const storedRun = assertPresent(assertPresent(saved as SaveData | null).simUniverseState?.activeRun);
    const offer = assertPresent(storedRun.tradeOffer);
    assert.equal(storedRun.gold, run.gold - offer.slots[0].price);
    assert.equal(storedRun.curios.length, 1);
    assert.equal(offer.slots[0].sold, true);
    assert.notEqual(getProgress(storedRun.nodeMap).done, getProgress(storedRun.nodeMap).total);

    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : MAIN_MENU_SIGNAL }));
    const returned = await runLoop(storedRun, save.pets, save);
    assert.equal(returned.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(returned.run.tradeOffer, offer);
    assert.equal(returned.run.gold, storedRun.gold);

    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : { type: 'leave' } }));
    const finished = await runLoop(returned.run, save.pets, save);
    assert.equal(finished.completed, true);
    assert.equal(finished.run.tradeOffer, undefined);
    assert.equal(finished.run.curios.length, 1);
    assert.equal(finished.run.totalSuPoints, 20);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙普通节点和首领战失败时停止探索，不把失败节点计为通关', async () => {
  const save = makeSave();
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const oldRandom = Math.random;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    Math.random = () => 0.99;
    inquirer.prompt = mockPrompt(async ([q]) => {
      if (q.name === 'action') {
        assert.ok(q.choices.some(c => c.value === 'enter'), '战败后应立即结束');
        return { action: 'enter' };
      }
      return { [q.name]: '' };
    });
    for (const bossOnly of [false, true]) {
      const run = createRun('abundance', {}, { difficultyId: 'IV' });
      if (bossOnly) {
        for (const world of run.nodeMap.worlds) {
          for (const node of world.nodes) node.completed = node.type !== 'boss';
        }
      }
      const before = getProgress(run.nodeMap).done;
      const result = await runLoop(run, save.pets, save);
      assert.equal(result.failed, true);
      assert.equal(result.completed, false);
      assert.equal(getProgress(result.run.nodeMap).done, before);
    }
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    Math.random = oldRandom;
  }
});

test('模拟宇宙战败结算等待确认时退出，不会重新开始已失败的探索', async () => {
  const save = makeSave();
  assert.ok(save.simUniverseState);
  save.simUniverseState.activeRun = createRun('abundance', {}, { difficultyId: 'IV' });
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const oldRandom = Math.random;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    Math.random = () => 0.99;
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { [question.name]: question.choices.some(choice => choice.value === 'continue') ? 'continue' : 'enter' };
    });
    await assert.rejects(showSimUniverseMenu(save), error => error === interrupted);
    const state = assertPresent(assertPresent(saved as SaveData | null).simUniverseState);
    assert.equal(state.activeRun, null);
    assert.equal(state.totalRuns, 1);
    assert.equal(state.bestBossCleared, false);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    Math.random = oldRandom;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙节点金币、经验、积分和饰品记录并在通关时发放', async () => {
  const save = makeSave();
  const item = generatePlanarOrnament(1);
  const run = recordNodeReward(createRun('hunt'), { gold: 70, exp: 40, suPoints: 50, items: [item] });
  assert.equal(run.gold, 370);
  assert.equal(run.totalSuPoints, 50);
  for (const world of run.nodeMap.worlds) for (const node of world.nodes) node.completed = true;
  assert.ok(save.simUniverseState);
  save.simUniverseState.activeRun = run;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(async ([q]) => ({ [q.name]: q.name === 'action' ? 'continue' : '' }));
    const result = await showSimUniverseMenu(save);
    assert.ok(!isMainMenuSignal(result));
    assert.ok(result.simUniverseState);
    assert.equal(result.simUniverseState.activeRun, null);
    assert.equal(result.simUniverseState.weeklyScore, 550);
    assert.equal(result.simUniverseState.bestBossCleared, true);
    assert.ok(result.inventory.relics.some(relic => relic.id === item.id));
    assert.ok(result.pets[0].totalExp > save.pets[0].totalExp);
    assert.ok(result.player.playerTotalExp > save.player.playerTotalExp);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
