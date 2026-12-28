import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIER1_ENEMIES } from '../src/config/enemies/tier1.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createCombatant } from '../src/core/battleCombatant.js';
import { BATTLE_EVENT_TYPES } from '../src/core/battleEventBus.js';
import { t, setLang } from '../src/i18n/index.js';
import { SKILLS } from '../src/config/skills.config.js';
import { applyDamageOverTime } from '../src/core/battleModifiers.js';
import { createPet } from '../src/models/SaveData.js';
import { runTeamBattle } from '../src/services/teamBattleRunner.js';
import { startTeamBattle } from '../src/services/TeamBattleService.js';
import { runChainTeamBattle } from '../src/services/ChainTeamBattleService.js';
import { createSummonCombatant } from '../src/core/battleSummon.js';
import { applyElementalAnomaly } from '../src/core/battleElemental.js';
import { applyToughnessOnHit } from '../src/core/battleToughness.js';
import { addBleedDot } from '../src/core/battleDotSystem.js';
import { executeSkill, processActorTurnStart } from '../src/core/battle.js';
import { applyIncomingDamage } from '../src/core/battleIncoming.js';
import { createBattleResourceContext } from '../src/core/battleResourceContext.js';
import { INITIAL_RESOURCES } from '../src/config/game.config.js';
import type { Combatant } from '../src/types/battle.js';

function player(speciesId: string) {
  const template = PET_TEMPLATES[speciesId];
  const pet = createPet(template, template.name, 'common', 'calm');
  const unit = createCombatant({ ...pet, template, skills: ['basic_attack'] }, true);
  unit.atk = 1000;
  return unit;
}

async function checkFollowUp(team: Combatant[], attacker: Combatant, messageKey: string) {
  const crab = TIER1_ENEMIES.find(enemy => enemy.id === 'mud_crab');
  assert.ok(crab);
  const enemies = [3, 4].map(level => createCombatant({ ...crab, level }));
  enemies.forEach((enemy, index) => { enemy.name = `${enemy.name} #${index + 1}`; });
  team[0].spd = 200;

  // 强制暴击与追击，让首击击倒第一只，追加普攻击倒第二只。
  const random = Math.random;
  let result;
  try {
    Math.random = () => 0;
    result = await runTeamBattle(team, enemies, []);
  } finally {
    Math.random = random;
  }

  assert.equal(result.winner, 'player');
  assert.equal(result.turns, 1);
  assert.ok(result.logs.includes(t(messageKey, { name: attacker.name })));
  for (const enemy of enemies) {
    assert.equal(result.logs.filter(line => line === t('battle.faintedMark', { name: enemy.name })).length, 1);
  }
  const followUps = result.battleCtx.events.getHistory()
    .filter(event => event.type === BATTLE_EVENT_TYPES.FOLLOW_UP);
  assert.deepEqual(followUps.map(event => event.payload), [
    { ally: attacker.name, target: enemies[1].name },
  ]);
}

test('巡猎队友在主攻目标倒下后追击下一只敌人', async () => {
  const rat = player('rat');
  await checkFollowUp([player('rabbit'), rat], rat, 'battle.fu.hunt');
});

test('毁灭角色暴击后再动并正常结算战斗', async () => {
  const tiger = player('tiger');
  await checkFollowUp([tiger], tiger, 'battle.fu.dest');
});

test('插队终结技清空前排后，后备敌人补位并继续战斗', async () => {
  const jingyuan = player('warp_jingyuan');
  jingyuan.atk = 100000;
  jingyuan.currentEnergy = jingyuan.maxEnergy;
  const crab = TIER1_ENEMIES.find(enemy => enemy.id === 'mud_crab');
  assert.ok(crab);
  const enemies = ['前排', '后备'].map(name => {
    const enemy = createCombatant({ ...crab, level: 3 });
    enemy.name = name;
    enemy.currentHp = 1;
    return enemy;
  });
  const battleCtx = createBattleResourceContext();
  battleCtx.environment = { enemyAtkPct: 0.04, enemyDamageTakenPct: -0.06 };
  const result = await runTeamBattle([jingyuan], [enemies[0]], [enemies[1]], null, { maxFrontEnemies: 1, battleCtx });
  assert.equal(result.winner, 'player');
  assert.equal(result.enemyReserve.length, 0);
  assert.equal(enemies[1].currentHp, 0);
  assert.ok(result.logs.includes(t('battle.summon.reinforce', { name: enemies[1].name })));
  for (const enemy of enemies) {
    assert.equal(enemy._envOutgoingMult, 1.04);
    assert.equal(enemy._envDamageTakenMult, 0.94);
  }
});

test('神君清场后停止剩余段数的伤害结算，不攻击已倒下的目标', () => {
  const pet = createPet(PET_TEMPLATES.warp_jingyuan, '景元', 'mythic', 'calm');
  const owner = createCombatant({ ...pet, template: PET_TEMPLATES.warp_jingyuan }, true);
  const lord = createSummonCombatant(owner, pet, 'lightning_lord', true);
  lord.atk = 100000;
  const crab = TIER1_ENEMIES.find(enemy => enemy.id === 'mud_crab');
  assert.ok(crab);
  const target = createCombatant({ ...crab, level: 3 });
  target.currentHp = 1;
  const battleCtx = createBattleResourceContext();
  battleCtx._enemyFrontline = [target];
  battleCtx.jingLord = { ownerCombatant: owner, segments: 5 };
  battleCtx.trackFictionDamage = true;
  const result = executeSkill(lord, target, 'warp_lord_strike', battleCtx);
  assert.equal(target.currentHp, 0);
  assert.equal(result.logs.filter(line => /神君斩.*造成/.test(line)).length, 1);
  assert.equal(battleCtx.jingLord.segments, 0);
  assert.equal(battleCtx.fictionDamageTotal, result.damage);
});

test('两种毒伤技能在中英文模式均保留 poison 类型和对应本地化战报', () => {
  const random = Math.random;
  try {
    Math.random = () => 0;
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      for (const id of ['venom_bite', 'poison_mist']) {
        const attacker = player('snake');
        const defender = player('rabbit');
        const logs: string[] = [];
        applyDamageOverTime(attacker, defender, SKILLS[id], logs);
        assert.equal(defender.dotStacks?.[0]?.type, 'poison');
        assert.equal(defender.burnLabel, t('battle.dot.label.poison'));
        assert.match(logs.join('\n'), lang === 'zh' ? /中毒/ : /Poison/);
        if (lang === 'en') assert.doesNotMatch(logs.join('\n'), /\p{Script=Han}/u);
      }
    }
  } finally {
    Math.random = random;
    setLang('zh');
  }
});

test('冰属性蒸汽压制清除实际灼烧但保留中毒，风属性延长实际持续回合', () => {
  const random = Math.random;
  try {
    Math.random = () => 0;
    const attacker = player('tiger');
    const defender = player('rabbit');
    const logs: string[] = [];
    applyElementalAnomaly(attacker, defender, SKILLS.fire_strike, logs, applyIncomingDamage);
    assert.equal(defender.dotStacks?.find(row => row.type === 'burn')?.duration, 3);
    applyDamageOverTime(player('snake'), defender, SKILLS.venom_bite, logs);
    const poison = defender.dotStacks?.find(row => row.type === 'poison');
    assert.ok(poison);
    const previousDuration = poison.duration;
    applyElementalAnomaly(attacker, defender, SKILLS.water_blast, logs, applyIncomingDamage);
    assert.equal(defender.dotStacks?.some(row => row.type === 'burn'), false);
    assert.equal(defender.dotStacks?.find(row => row.type === 'poison')?.duration, previousDuration);
    assert.equal(defender.burnLabel, t('battle.dot.label.poison'));
    applyElementalAnomaly(attacker, defender, SKILLS.wind_slash, logs, applyIncomingDamage);
    assert.equal(defender.dotStacks?.find(row => row.type === 'poison')?.duration, previousDuration + 1);
    processActorTurnStart(defender);
    assert.equal(defender.burnDuration, previousDuration);
  } finally {
    Math.random = random;
  }
});

test('火属性击破的灼烧在已有裂伤时正常生效，持续伤害击倒角色后光佑不会复活', () => {
  const attacker = player('tiger');
  const crab = TIER1_ENEMIES.find(enemy => enemy.id === 'mud_crab');
  assert.ok(crab);
  const defender = createCombatant({ ...crab, level: 3 });
  defender.toughness = 1;
  addBleedDot(defender, attacker);
  applyToughnessOnHit(attacker, defender, SKILLS.fire_strike, [], applyIncomingDamage);
  assert.ok(defender.dotStacks?.some(row => row.type === 'burn' && row.maxHpRatio >= 0.08));
  defender.currentHp = 1;
  defender.elementalStatuses = { ...defender.elementalStatuses, radiance: 2 };
  processActorTurnStart(defender);
  assert.equal(defender.currentHp, 0);
});

test('景元力竭后神君不能独立宣布胜利，残留召唤不会计为存活角色', async () => {
  const pet = createPet(PET_TEMPLATES.warp_jingyuan, '景元', 'mythic', 'calm');
  const crab = TIER1_ENEMIES.find(enemy => enemy.id === 'mud_crab');
  assert.ok(crab);
  const start = startTeamBattle([pet], INITIAL_RESOURCES, 'wild', { enemies: [{ ...crab, level: 3, rarity: 'common' }] });
  assert.ok(start.success);
  start.playerCombatants[0].currentHp = 0;
  start.enemyFrontline[0].currentHp = 1;
  const result = await runTeamBattle(start.playerCombatants, start.enemyFrontline, start.enemyReserve, null, { battleCtx: start.battleCtx });
  assert.equal(result.winner, 'enemy');
  assert.equal(result.playerSummons.length, 0);

  const duringBattle = startTeamBattle([pet], INITIAL_RESOURCES, 'wild', { enemies: [{ ...crab, level: 3, rarity: 'common' }] });
  assert.ok(duringBattle.success);
  const owner = duringBattle.playerCombatants[0];
  owner.currentHp = 1;
  owner.spd = 1;
  const enemy = duringBattle.enemyFrontline[0];
  enemy.currentHp = 1;
  enemy.atk = 100000;
  enemy.spd = 10000;
  enemy.skills = ['basic_attack'];
  const oldRandom = Math.random;
  try {
    Math.random = () => 0.5;
    const defeated = await runTeamBattle(duringBattle.playerCombatants, duringBattle.enemyFrontline, duringBattle.enemyReserve, null, { battleCtx: duringBattle.battleCtx });
    assert.equal(owner.currentHp, 0);
    assert.equal(defeated.winner, 'enemy');
    assert.equal(defeated.playerSummons[0]?.currentHp, 0);
  } finally {
    Math.random = oldRandom;
  }
});

test('编队连战升级后神君的第二场属性基于最新等级', async () => {
  const oldRandom = Math.random;
  const pets = ['warp_jingyuan', 'tiger'].map(id => createPet(PET_TEMPLATES[id], PET_TEMPLATES[id].name, 'mythic', 'calm'));
  let firstTeam: typeof pets | null = null;
  let summonedHp: number | undefined;
  try {
    Math.random = () => 0.2;
    const result = await runChainTeamBattle(pets, INITIAL_RESOURCES, 'training', 2, {
      onRoundEnd: (round, _enemies, _logs, _winner, _rare, settlement) => {
        if (round === 1) firstTeam = settlement.updatedPets;
      },
      onTurn: (round, _enemies, _logs, _rare, frame) => {
        if (round === 2 && frame?.phase === 'start' && summonedHp == null) summonedHp = frame.allies.find(unit => unit.name === '神君')?.maxHp;
      },
    }, { allPets: pets, teamBondPets: pets });
    assert.equal(result.summary.total, 2);
    assert.ok(firstTeam);
    const updatedTeam = firstTeam as typeof pets;
    assert.ok(updatedTeam[0].level > pets[0].level);
    const owner = createCombatant({ ...updatedTeam[0], template: PET_TEMPLATES.warp_jingyuan }, true, { allPets: pets, teamBondPets: pets, chainRound: 2 });
    const expected = createSummonCombatant(owner, updatedTeam[0], 'lightning_lord', true);
    assert.equal(summonedHp, expected.maxHp);
  } finally {
    Math.random = oldRandom;
  }
});
