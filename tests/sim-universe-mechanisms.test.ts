import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { TIER1_ENEMIES } from '../src/config/enemies/tier1.js';
import { SKILLS } from '../src/config/skills.config.js';
import { createPet } from '../src/models/SaveData.js';
import { createCombatant, executeSkill, processActorTurnStart, processActorTurnEnd } from '../src/core/battle.js';
import { createBattleResourceContext } from '../src/core/battleResourceContext.js';
import { applyIncomingDamage, consumeCombatantShield } from '../src/core/battleIncoming.js';
import { healCombatant } from '../src/core/battleHealing.js';
import { addBleedDot, setElementalShock } from '../src/core/battleDotSystem.js';
import { applyToughnessOnHit } from '../src/core/battleToughness.js';
import { runFollowUpChain } from '../src/core/battleFollowUp.js';
import { applySimUniverseOpeningEffects, tryApplySimUniverseResonance } from '../src/core/battleResonance.js';
import { applyEnemyBlessings, applySuBattleBonuses, buildSuBattleOverrides } from '../src/services/simulatedUniverse/BattleAdapter.js';
import { addCurio, aggregateRunBuffs, createRun, getRunSummary, normalizeRunCatalog } from '../src/services/simulatedUniverse/RunService.js';
import { generateBlessingChoices } from '../src/services/simulatedUniverse/BlessingService.js';
import { getCurioById } from '../src/config/simulatedUniverse/curios.js';
import { getBlessingsForPath, getBlessingById } from '../src/config/simulatedUniverse/blessings.js';
import { getProgress } from '../src/config/simulatedUniverse/nodeMap.js';
import { handleEventNode, handleRestNode } from '../src/cli/menus/simulatedUniverse/nodeHandlers.js';
import { handleTradeNodeLoop } from '../src/cli/menus/simulatedUniverse/tradeNodeHandler.js';
import { MAIN_MENU_SIGNAL } from '../src/cli/menuUtils.js';
import { t } from '../src/i18n/index.js';
import { assertPresent, mockPrompt } from './testHelpers.js';
import type { Combatant } from '../src/types/battle.js';
import type { SuEffects, SuTradeOffer } from '../src/types/simUniverse.js';

function unit(species = 'rabbit') {
  const template = PET_TEMPLATES[species];
  const pet = createPet(template, template.name, 'common', 'calm');
  const actor = createCombatant({ ...pet, template }, true);
  return Object.assign(actor, { entityId: pet.id, atk: 100, def: 100, crit: 0, critDmg: 150, maxHp: 1000, currentHp: 1000, battlePath: 'abundance' });
}

let enemyId = 0;
function enemy() {
  const target = createCombatant({ ...TIER1_ENEMIES[0], level: 1 });
  return Object.assign(target, { entityId: 'enemy-' + enemyId++, maxHp: 10000, currentHp: 10000, atk: 100, def: 0, crit: 0, shield: 0 });
}

function battle(blessings: SuEffects, players: Combatant[], enemies: Combatant[], curios: SuEffects = {}) {
  const context = createBattleResourceContext(buildSuBattleOverrides(blessings, curios));
  context._playerCombatants = players;
  context._enemyFrontline = enemies;
  context._playerSummons = [];
  context._enemySummons = [];
  applySuBattleBonuses(players, context, null);
  applyEnemyBlessings(enemies, context);
  return context;
}

function deterministic<T>(fn: () => T, random = 0.1): T {
  const original = Math.random;
  try { Math.random = () => random; return fn(); }
  finally { Math.random = original; }
}

test('以血还血：一次敌方主动攻击触发固定40%攻击力反击', () => deterministic(() => {
  const p = unit(), e = enemy();
  const context = battle({ counterPct: 0.4 }, [p], [e]);
  executeSkill(e, p, 'basic_attack', context);
  assert.equal(e.maxHp - e.currentHp, 40);
}));

test('单体狙击：单体加伤，群体技能不错误获得单体倍率', () => deterministic(() => {
  const singleActor = unit(), target = enemy();
  assert.equal(executeSkill(singleActor, target, 'wind_slash', battle({ singleTargetDmg: 0.12 }, [singleActor], [target])).damage, 168);
  const group = (bonus: number) => {
    const actor = unit('warp_jingyuan'), a = enemy(), b = enemy();
    executeSkill(actor, a, 'warp_jing_skill', battle({ singleTargetDmg: bonus }, [actor], [a, b]));
    return [a.maxHp - a.currentHp, b.maxHp - b.currentHp];
  };
  assert.deepEqual(group(0.12), group(0));
}));

test('连环追击：一次行动至多发动一次额外普攻', () => deterministic(() => {
  const p = unit(), e = enemy(), context = battle({ extraAtkChance: 0.3 }, [p], [e]);
  const logs = runFollowUpChain({ playerCombatants: [p], enemyFrontline: [e], battleCtx: context }, p, e, 'wind_slash', { logs: [], damage: 1, hadCrit: false });
  assert.equal(e.maxHp - e.currentHp, 100);
  assert.equal(logs.filter(line => line.includes(t('su.effect.extraAttack', { name: p.name }))).length, 1);
}));

test('博学之光：真实群攻对所有在场敌人增加伤害', () => deterministic(() => {
  const run = (bonus: number) => {
    const p = unit('warp_jingyuan'), a = enemy(), b = enemy();
    executeSkill(p, a, 'warp_jing_skill', battle({ aoeDmg: bonus }, [p], [a, b]));
    return [a.maxHp - a.currentHp, b.maxHp - b.currentHp];
  };
  const base = run(0), boosted = run(0.15);
  assert.ok(base.every((value, index) => value > 0 && boosted[index] > value));
}));

test('连锁反应：击杀只溅射相邻存活敌人', () => deterministic(() => {
  const p = unit(), a = enemy(), b = enemy(), c = enemy(), d = enemy();
  b.currentHp = 1;
  executeSkill(p, b, 'wind_slash', battle({ splashOnKill: 0.3 }, [p], [a, b, c, d]));
  assert.equal(b.currentHp, 0);
  assert.equal(a.maxHp - a.currentHp, 45);
  assert.equal(c.maxHp - c.currentHp, 45);
  assert.equal(d.maxHp, d.currentHp);
}));

test('神君召集：追加攻次数预算+1，且追击伤害增加', () => deterministic(() => {
  const run = (extra: number, bonus: number) => {
    const p = unit(), h1 = unit(), h2 = unit(), e = enemy();
    h1.battlePath = h2.battlePath = 'hunt';
    const context = battle({ followUpExtraCount: extra, followUpDmg: bonus }, [p, h1, h2], [e]);
    runFollowUpChain({ playerCombatants: [p, h1, h2], enemyFrontline: [e], battleCtx: context }, p, e, 'wind_slash', { logs: [], damage: 1, hadCrit: false });
    return e.maxHp - e.currentHp;
  };
  assert.equal(run(0, 0), 100);
  assert.equal(run(1, 0.1), 220);
}));

test('超新星：伤害终结技全体化且不重复消耗能量', () => deterministic(() => {
  const p = unit('warp_jingyuan'), a = enemy(), b = enemy();
  const context = battle({ ultAoe: true, ultDmgBonus: 0.2 }, [p], [a, b]);
  p.currentEnergy = p.maxEnergy;
  executeSkill(p, a, 'warp_jing_ultimate', context, { skipEnergyGain: true });
  assert.ok(a.currentHp < a.maxHp && b.currentHp < b.maxHp);
  assert.equal(p.currentEnergy, 0);
}));

test('协奏能量：全队开场20，终结后施放者额外10', () => deterministic(() => {
  const p = unit('warp_jingyuan'), ally = unit(), e = enemy();
  const context = battle({ teamStartEnergy: 20, teamUltEnergy: 10 }, [p, ally], [e]);
  assert.equal(ally.currentEnergy, 20);
  p.currentEnergy = p.maxEnergy;
  executeSkill(p, e, 'warp_jing_ultimate', context, { skipEnergyGain: true });
  assert.equal(p.currentEnergy, 10);
  assert.equal(ally.currentEnergy, 20);
}));

test('安可：同谐战技后随机队友拉条30%', () => deterministic(() => {
  const p = unit('warp_sparkle'), ally = unit(), other = unit(), e = enemy();
  p.battlePath = 'harmony';
  executeSkill(p, ally, 'warp_sparkle_skill', battle({ harmonyAdvance: 0.3 }, [p, ally, other], [e]));
  assert.equal(ally.actionGauge + other.actionGauge, 8000);
}));

test('腐蚀之触：感电状态持续伤害也享受15%增伤', () => {
  const p = unit(), e = enemy();
  battle({ dotDmgBonus: 0.15 }, [p], [e]);
  setElementalShock(e, p);
  processActorTurnStart(e);
  assert.equal(e.maxHp - e.currentHp, 345);
});

test('虚无侵蚀：一次多段技能最多新增一层额外裂伤', () => deterministic(() => {
  const p = unit(), e = enemy();
  executeSkill(p, e, 'cheek_bomb', battle({ bleedOnHit: 0.25 }, [p], [e]));
  assert.equal(e.dotStacks?.filter(stack => stack.type === 'bleed').length, 1);
}));

test('坍缩引爆：结算额外20%而原栈不被清除', () => {
  const p = unit(), e = enemy();
  battle({ dotDetonate: 0.2 }, [p], [e]);
  addBleedDot(e, p, 0.04, 3);
  processActorTurnStart(e);
  assert.equal(e.maxHp - e.currentHp, 480);
  assert.equal(e.dotStacks?.[0].duration, 2);
});

test('风切撕裂：风化裂伤来源上限由五层提升至六层', () => {
  const plain = unit(), boosted = unit(), a = enemy(), b = enemy();
  battle({}, [plain], [a]);
  battle({ dotStackCap: 1, dotDmgBonus: 0.1 }, [boosted], [b]);
  for (let i = 0; i < 8; i++) { addBleedDot(a, plain); addBleedDot(b, boosted); }
  assert.equal(a.dotStacks?.length, 5);
  assert.equal(b.dotStacks?.length, 6);
  assert.equal(b.dotStacks?.[0].damageMult, 1.1);
});

test('深渊凝视：每层DoT易伤5%，最高30%', () => {
  const p = unit(), e = enemy();
  battle({ dotVuln: 0.05, dotVulnCap: 0.3 }, [p], [e]);
  for (let i = 0; i < 2; i++) addBleedDot(e, p);
  assert.equal(applyIncomingDamage(e, 100).hpDamage, 110);
  for (let i = 0; i < 7; i++) addBleedDot(e, { ...p, entityId: 'source-' + i });
  assert.equal(applyIncomingDamage(e, 100).hpDamage, 130);
});

test('荆棘之盾：受盾吸收的伤害也返还20%，不递归', () => deterministic(() => {
  const p = unit(), e = enemy();
  const context = battle({ shieldReflect: 0.2 }, [p], [e]);
  p.def = 0;
  p.shield = 1000;
  executeSkill(e, p, 'basic_attack', context);
  assert.equal(e.maxHp - e.currentHp, 20);
  assert.equal(p.currentHp, p.maxHp);
}));

test('生命之泉：治疗基础250提升至287', () => {
  const p = unit(), e = enemy();
  const context = battle({ healBonus: 0.15 }, [p], [e]);
  p.currentHp = 500;
  executeSkill(p, e, 'heal', context);
  assert.equal(p.currentHp, 787);
});

test('护泉涟漪：按实际回复量转化护盾', () => {
  const p = unit();
  battle({ healToShield: 0.1 }, [p], []);
  p.currentHp = 950;
  assert.equal(healCombatant(p, 250), 50);
  assert.equal(p.shield, 5);
});

test('净化之风：治疗40%概率清除一个减益', () => deterministic(() => {
  const p = unit();
  battle({ cleanseChance: 0.4 }, [p], []);
  p.currentHp = 500;
  p.debuffs = [{ stat: 'atk', value: -0.2, duration: 2 }, { stat: 'def', value: -0.2, duration: 2 }];
  healCombatant(p, 100);
  assert.equal(p.debuffs.length, 1);
}));

test('溢出生机：过量盾总量上限15%且消耗后补充', () => {
  const p = unit();
  battle({ overhealShield: 0.15 }, [p], []);
  healCombatant(p, 250);
  healCombatant(p, 250);
  assert.equal(p.shield, 150);
  consumeCombatantShield(p, 100);
  healCombatant(p, 250);
  assert.equal(p.shield, 150);
});

test('归生回潮：复活与低生命急救各按能量上限回能', () => {
  const p = unit();
  battle({ reviveOnce: true, reviveHpPct: 0.3, reviveEnergy: 30 }, [p], []);
  p.currentHp = 100;
  healCombatant(p, 100);
  assert.equal(p.currentEnergy, 30);
  applyIncomingDamage(p, 200);
  assert.equal(p.currentHp, 300);
  assert.equal(p.currentEnergy, 60);
});

test('不死鸟之翼：各角色首倒独立复活30%，第二次倒下不复活', () => {
  const p = unit(), q = unit();
  battle({ reviveOnce: true, reviveHpPct: 0.3 }, [p, q], []);
  p.currentHp = q.currentHp = 100;
  applyIncomingDamage(p, 200);
  applyIncomingDamage(q, 200);
  assert.equal(p.currentHp, 300);
  assert.equal(q.currentHp, 300);
  applyIncomingDamage(p, 300);
  assert.equal(p.currentHp, 0);
  assert.equal(q.currentHp, 300);
});

test('碎冰：冻结解除才发生25%来源攻击力伤害', () => {
  const p = unit(), e = enemy();
  const context = battle({ shatterDmg: 0.25 }, [p], [e]);
  e.toughness = 1;
  applyToughnessOnHit(p, e, SKILLS.water_blast, [], applyIncomingDamage, {}, context);
  const before = e.currentHp;
  processActorTurnEnd(e);
  assert.equal(before - e.currentHp, 25);
  processActorTurnEnd(e);
  assert.equal(before - e.currentHp, 25);
});

test('忆灵追击：召唤物攻击后40%概率追加普攻，不递归', () => deterministic(() => {
  const p = unit(), e = enemy();
  p.isSummon = true;
  const context = battle({ summonFollowUpChance: 0.4 }, [p], [e]);
  runFollowUpChain({ playerCombatants: [p], enemyFrontline: [e], battleCtx: context }, p, e, 'wind_slash', { damage: 1, hadCrit: false, logs: [] });
  assert.equal(e.maxHp - e.currentHp, 100);
}));

test('永冻领域：开场一次50%概率冻结全体在场敌人', () => deterministic(() => {
  const p = unit(), a = enemy(), b = enemy();
  const context = battle({ startFreezeChance: 0.5 }, [p], [a,b]);
  applySimUniverseOpeningEffects([p], [a,b], context);
  assert.equal(a.stunDuration, 1);
  assert.equal(b.stunDuration, 1);
}));

test('虚空透镜：全伤倍率也覆盖持续伤害', () => {
  const p = unit(), e = enemy();
  battle({}, [p], [e], { allDmg: 0.08 });
  addBleedDot(e, p, 0.04, 3);
  processActorTurnStart(e);
  assert.equal(e.maxHp - e.currentHp, 432);
});

test('宇宙罗盘：额外选项获得50探索金币并推进事件记录', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    const run = addCurio(createRun('hunt'), assertPresent(getCurioById('curio_compass')));
    inquirer.prompt = mockPrompt(([question]) => {
      assert.ok(question.choices.some(choice => choice.value === -2));
      return { [question.name]: -2 };
    });
    const result = await handleEventNode(run);
    assert.equal(result.run.gold, 350);
    assert.equal(result.run.eventsSeen.length, 1);
  } finally { inquirer.prompt = oldPrompt; console.log = oldLog; }
});

test('商人通行证：奇物96、祝福64、恢复48，报价保存后仍一致', async () => {
  const originalPrompt = inquirer.prompt, oldLog = console.log;
  try {
    console.log = () => {};
    const run = addCurio(createRun('hunt'), assertPresent(getCurioById('curio_merchant_pass')));
    let offer: SuTradeOffer | undefined;
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: { type: 'leave' } }));
    await handleTradeNodeLoop(run, async current => { offer = current.tradeOffer; });
    assert.equal(assertPresent(offer).slots[0].price, 96);
    assert.equal(assertPresent(offer).blessingPrice, 64);
    assert.equal(assertPresent(offer).healPrice, 48);
  } finally { inquirer.prompt = originalPrompt; console.log = oldLog; }
});

test('星图碎片：只给未完成世界添加战斗，首领保持最后且不可重复获得', () => {
  const run = createRun('hunt'), fragment = assertPresent(getCurioById('curio_map_fragment'));
  for (const node of run.nodeMap.worlds[0].nodes) node.completed = true;
  const next = addCurio(run, fragment);
  assert.equal(getProgress(next.nodeMap).total, 16);
  assert.equal(next.nodeMap.worlds[0].nodes.length, 4);
  assert.equal(next.nodeMap.worlds[1].nodes.at(-1)?.type, 'battle');
  assert.equal(next.nodeMap.worlds[2].nodes.at(-1)?.type, 'boss');
  assert.equal(next.nodeMap.worlds[2].nodes.at(-2)?.type, 'battle');
  assert.equal(addCurio(next, fragment), next);
});

test('祝福放大器：数值乘1.15，开关保留，整数减耗安全取整', () => {
  const run = createRun('hunt');
  run.blessings = [assertPresent(getBlessingById('hunt_spd')), assertPresent(getBlessingById('erud_sp')), assertPresent(getBlessingById('abun_revive'))];
  const next = addCurio(run, assertPresent(getCurioById('curio_blessing_amp')));
  const effects = aggregateRunBuffs(next).blessingEffects;
  assert.ok(Math.abs((effects.spdPct || 0) - 0.115) < 1e-8);
  assert.equal(effects.reviveOnce, true);
  const p = unit(), e = enemy(), context = battle(effects, [p], [e]);
  executeSkill(p, e, 'wind_slash', context);
  assert.equal(context.playerSp, 3);
});

test('命途聚焦镜：概率影响休整站与交易站的实际祝福候选', async () => {
  const oldPrompt = inquirer.prompt, oldRandom = Math.random, oldLog = console.log;
  try {
    Math.random = () => 0.6;
    console.log = () => {};
    const run = addCurio(createRun('hunt'), assertPresent(getCurioById('curio_path_focus')));
    let offer: SuTradeOffer | undefined;
    inquirer.prompt = mockPrompt(([q]) => ({ [q.name]: { type: 'leave' } }));
    await handleTradeNodeLoop(run, async current => { offer = current.tradeOffer; });
    assert.ok(assertPresent(offer).blessingChoices.every(blessing => blessing.path === 'hunt'));
    let calls = 0;
    inquirer.prompt = mockPrompt(([q]) => {
      if (++calls === 1) return { [q.name]: 'blessing' };
      assert.ok(q.choices.filter(choice => choice.value !== MAIN_MENU_SIGNAL).every(choice => choice.name.includes('巡猎')));
      return { [q.name]: MAIN_MENU_SIGNAL };
    });
    await handleRestNode(run);
    assert.equal(calls, 2);
  } finally { inquirer.prompt = oldPrompt; Math.random = oldRandom; console.log = oldLog; }
});

test('品质提升器：稀有候选能升级为核心，概率通用入口可重复验证', () => {
  const original = Math.random;
  try {
    const sequence = [0.1, 0.5, 0.1, 0.1];
    Math.random = () => sequence.shift() ?? 0.5;
    assert.equal(generateBlessingChoices('hunt', [], { blessingTierUp: 0.2 })[0].tier, 'core');
  } finally { Math.random = original; }
});

test('八命途回响：5解锁、7构音，每战只执行一次', () => deterministic(() => {
  for (const path of ['destruction','hunt','erudition','harmony','nihility','preservation','abundance','remembrance']) {
    const run = createRun(path);
    run.blessings = getBlessingsForPath(path).slice(0, 5);
    assert.equal(getRunSummary(run).resonanceUnlocked, true);
    assert.equal(getRunSummary(run).resonanceEnhanced, false);
    run.blessings = getBlessingsForPath(path);
    assert.equal(getRunSummary(run).resonanceEnhanced, true);
    const p = unit(), e = enemy(), other = enemy();
    const context = battle({}, [p], [e,other]);
    context.suResonance = {path, enhanced: true, used: false};
    p.currentHp = 300;
    context.playerSp = 0;
    addBleedDot(e, p);
    const logs = applySimUniverseOpeningEffects([p], [e,other], context);
    assert.ok(logs.some(line => line.includes(t('su.effect.resonance', {name:''}).trim())));
    assert.equal(context.suResonance.used, true);
    switch(path) {
      case 'destruction': assert.ok(e.currentHp < e.maxHp && other.currentHp < other.maxHp); break;
      case 'hunt': assert.ok(e.currentHp < e.maxHp);assert.equal(p.actionGauge, 10000);break;
      case 'erudition': assert.ok(e.currentHp < e.maxHp && other.currentHp < other.maxHp);break;
      case 'harmony': assert.ok(p.buffs.some(buf => buf.stat === 'critDmg'));assert.equal(context.playerSp,4);break;
      case 'nihility': assert.ok(e.currentHp < e.maxHp);assert.ok((e.dotStacks?.length || 0) > 0);break;
      case 'preservation': assert.equal(p.shield, 600);break;
      case 'abundance': assert.equal(p.currentHp, 800);assert.equal(p.currentEnergy, 20);break;
      case 'remembrance': assert.equal(e.stunDuration, 3);assert.equal(other.stunDuration,3);break;
    }
    assert.deepEqual(applySimUniverseOpeningEffects([p], [e,other],context), []);
  }
}));

test('虚无和丰饶回响等待有效目标，随后自动释放一次', () => deterministic(() => {
  const p = unit(), e = enemy();
  const nihility = battle({}, [p], [e]);
  nihility.suResonance = { path: 'nihility', enhanced: false, used: false };
  assert.deepEqual(applySimUniverseOpeningEffects([p], [e], nihility), []);
  assert.equal(nihility.suResonance.used, false);
  addBleedDot(e, p, 0.04, 3);
  tryApplySimUniverseResonance([p], [e], nihility);
  assert.equal(e.maxHp - e.currentHp, 600);
  assert.equal(e.dotStacks?.length, 1);
  assert.equal(nihility.suResonance.used, true);

  const q = unit(), abundance = battle({}, [q], [e]);
  abundance.suResonance = { path: 'abundance', enhanced: false, used: false };
  applySimUniverseOpeningEffects([q], [e], abundance);
  assert.equal(abundance.suResonance.used, false);
  q.currentHp = 500;
  tryApplySimUniverseResonance([q], [e], abundance);
  assert.equal(q.currentHp, 850);
  assert.equal(abundance.suResonance.used, true);
}));

test('终结技吸血按实际扣除生命值计算，溢出伤害不计入', () => deterministic(() => {
  const p = unit('warp_jingyuan'), e = enemy();
  const context = battle({ ultLifesteal: 0.2 }, [p], [e]);
  p.currentHp = 100;
  e.currentHp = 10;
  p.currentEnergy = p.maxEnergy;
  executeSkill(p, e, 'warp_jing_ultimate', context, { skipEnergyGain: true });
  assert.equal(p.currentHp, 102);
}));

test('额外普攻按主动攻击事件触发，即使原攻击完全被护盾吸收', () => deterministic(() => {
  const p = unit(), e = enemy();
  const context = battle({ extraAtkChance: 0.3 }, [p], [e]);
  e.shield = 1000;
  const result = executeSkill(p, e, 'basic_attack', context);
  assert.equal(result.damage, 0);
  runFollowUpChain({ playerCombatants: [p], enemyFrontline: [e], battleCtx: context }, p, e, 'basic_attack', result);
  assert.equal(e.shield, 800);
}));

test('普通玩法保持既有技能目标范围，模拟宇宙的新全体化效果不泄漏', () => deterministic(() => {
  const p = unit('warp_jingyuan'), a = enemy(), b = enemy();
  const context = createBattleResourceContext();
  context._playerCombatants = [p];
  context._enemyFrontline = [a,b];
  executeSkill(p, a, 'warp_jing_skill', context);
  assert.ok(a.currentHp < a.maxHp);
  assert.equal(b.currentHp, b.maxHp);
}));

test('旧探索档保留进度，修复祝福命途并补发尚未生效的星图碎片', () => {
  const run = createRun('hunt');
  run.blessings = getBlessingsForPath('hunt').slice(0, 5).map(blessing => ({ ...blessing, path: undefined }));
  run.curios = [assertPresent(getCurioById('curio_map_fragment'))];
  delete run.mapFragmentApplied;
  for (const node of run.nodeMap.worlds[0].nodes) node.completed = true;
  const restored = normalizeRunCatalog(run);
  assert.equal(getRunSummary(restored).resonanceUnlocked, true);
  assert.equal(getProgress(restored.nodeMap).done, 4);
  assert.equal(getProgress(restored.nodeMap).total, 16);
  assert.equal(getProgress(normalizeRunCatalog(restored).nodeMap).total, 16);
});
