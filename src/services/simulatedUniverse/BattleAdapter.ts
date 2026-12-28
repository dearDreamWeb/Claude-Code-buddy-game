/**
 * 模拟宇宙 — 战斗适配器
 * 将祝福/奇物/回响效果注入到 TeamBattleService 的 battleCtx
 */
import { randInt, pickRandom, chance } from '../../utils/random.js';
import { getEnemiesForLevel, getEliteEnemiesForLevel } from '../../config/enemies.config.js';
import { DAILY_BOSS_POOL } from '../../config/boss.config.js';
import { startTeamBattle, runTeamBattle, startTeamBossBattle } from '../TeamBattleService.js';
import { settleTeamBattle, settleTeamBossBattle } from '../TeamBattleSettlement.js';
import { snapshotParticipation, snapshotTeamCarry } from '../teamBattleCarry.js';
import { calcLevelFromExpForPet } from '../../core/experience.js';
import { SU_REWARD_TABLES } from '../../config/simulatedUniverse/rewards.js';
import { getDifficulty, DEFAULT_DIFFICULTY_ID } from '../../config/simulatedUniverse/difficulty.js';
import { addEnergy } from '../../core/battleSpEnergy.js';

import type { BaseStats, Pet, SaveData } from '../../types/game.js';
import type { BattleContext, BattleEnemy, BattleRenderer, Combatant, EnemyEncounterTemplate, TeamCarryState } from '../../types/battle.js';
import type { SuEffects, SuRun } from '../../types/simUniverse.js';
import type { SuDifficulty } from '../../config/simulatedUniverse/difficulty.js';

function refLevel(teamPets: readonly Pet[]) {
  return Math.max(...teamPets.map(p => calcLevelFromExpForPet(p).level), 1);
}

function scaleStats(base: BaseStats, difficulty: SuDifficulty, bossMult = 1): BaseStats {
  if (!base) return base;
  const hp = Math.round((base.hp || 0) * difficulty.enemyHpMult * bossMult);
  const atk = Math.round((base.atk || 0) * difficulty.enemyAtkMult * bossMult);
  const def = Math.round((base.def || 0) * difficulty.enemyDefMult);
  return { ...base, hp, atk, def };
}

function makeEnemy(template: EnemyEncounterTemplate, level: number, idx: number, difficulty = getDifficulty(DEFAULT_DIFFICULTY_ID), bossMult = 1): BattleEnemy {
  const [minLv, maxLv] = template.levelRange;
  const bonus = difficulty.enemyLevelBonus || 0;
  const lv = Math.min(maxLv + bonus, Math.max(minLv, level + bonus + randInt(-2, 4)));
  const scaledBase = scaleStats(template.baseStats, difficulty, bossMult);
  const maxT = template.maxToughness
    ? Math.round(template.maxToughness * difficulty.enemyToughnessMult)
    : template.maxToughness;
  return {
    ...template,
    id: `${template.id}_su_${idx}_${Date.now()}`,
    level: lv,
    rarity: 'common',
    baseStats: scaledBase || template.baseStats,
    ...(maxT ? { maxToughness: maxT } : {}),
    _suDifficultyId: difficulty.id,
  };
}

/**
 * 构建 battleCtx 覆盖项（祝福 + 奇物效果）
 */
export function buildSuBattleOverrides(blessingEffects: SuEffects, curioEffects: SuEffects): Partial<BattleContext> {
  const overrides: Partial<BattleContext> = {};
  // 攻击加成
  const atkBonus = (blessingEffects.atkPct || 0) + (blessingEffects.teamAtkPct || 0) + (curioEffects.atkPct || 0);
  if (atkBonus > 0) overrides.suAtkPct = atkBonus;
  // 防御加成
  const defBonus = (blessingEffects.teamDefPct || 0) + (curioEffects.teamDefPct || 0) + (blessingEffects.defPct || 0);
  if (defBonus > 0) overrides.suDefPct = defBonus;
  // 速度加成
  const spdBonus = (blessingEffects.spdPct || 0) + (blessingEffects.teamSpdPct || 0) + (curioEffects.spdPct || 0);
  if (spdBonus > 0) overrides.suSpdPct = spdBonus;
  // 暴击
  overrides.suCritRate = (blessingEffects.critRate || 0) + (blessingEffects.teamCritRate || 0) + (curioEffects.critRate || 0);
  overrides.suCritDmg = (blessingEffects.critDmg || 0) + (blessingEffects.teamCritDmg || 0) + (curioEffects.critDmg || 0);
  // HP
  overrides.suHpPct = (blessingEffects.teamHpPct || 0) + (curioEffects.teamHpPct || 0);
  // 回复
  if (blessingEffects.regenPct || curioEffects.regenPct) overrides.suRegenPct = (blessingEffects.regenPct || 0) + (curioEffects.regenPct || 0);
  // 伤害加成
  if (blessingEffects.allDmg || curioEffects.allDmg) overrides.suDmgBonus = (blessingEffects.allDmg || 0) + (curioEffects.allDmg || 0);
  // 标记
  overrides.isSimUniverse = true;
  overrides.suBlessingEffects = blessingEffects;
  overrides.suCurioEffects = curioEffects;
  return overrides;
}

type RunBattleState = Pick<SuRun, 'difficultyId' | 'pendingCarryEffects'>;

export function applySuBattleBonuses(combatants: Combatant[], context: BattleContext, carryState: TeamCarryState | null) {
  const blessings = context.suBlessingEffects || {};
  const curios = context.suCurioEffects || {};
  for (const unit of combatants) {
    unit.atk = Math.floor(unit.atk * (1 + (context.suAtkPct || 0)));
    unit.def = Math.floor(unit.def * (1 + (context.suDefPct || 0)));
    unit.spd = Math.max(1, Math.floor(unit.spd * (1 + (context.suSpdPct || 0))));
    unit.crit = Math.min(100, unit.crit + (context.suCritRate || 0) * 100);
    unit.critDmg += context.suCritDmg || 0;
    unit.maxHp = Math.floor(unit.maxHp * (1 + (context.suHpPct || 0)));
    const carriedHp = carryState?.[unit.entityId ?? '']?.currentHp;
    unit.currentHp = Math.max(0, Math.min(unit.maxHp, carriedHp ?? unit.maxHp));
    unit.breakDmg = (unit.breakDmg || 0) + (blessings.breakDmgBonus || 0) + (curios.breakDmgBonus || 0);
    unit.effectHit = (unit.effectHit || 0) + (blessings.effectHit || 0) * 100;
    unit._envOutgoingMult = (unit._envOutgoingMult ?? 1) * (1 + (context.suDmgBonus || 0));
    unit.suRegenPct = context.suRegenPct || 0;
    unit.suFireDmg = curios.fireDmg || 0;
    unit.suLowHpReduce = curios.lowHpReduce || 0;
    unit.suLowHpDmg = blessings.lowHpDmg || 0;
    unit.suUltDmgBonus = (blessings.ultDmgBonus || 0) + (blessings.teamUltDmgBonus || 0);
    unit.suSpDiscount = blessings.spDiscount || 0;
    unit.suSkillEnergy = blessings.skillEnergy || 0;
    unit.suSpPerTurn = blessings.spPerTurn || 0;
    unit.suUltEnergy = blessings.teamUltEnergy || 0;
    unit.suUltKillEnergy = blessings.ultKillEnergy || 0;
    unit.suUltLifesteal = blessings.ultLifesteal || 0;
    unit.suWeakDmg = blessings.weakDmg || 0;
    unit.suKillAdvance = blessings.killAdvance || 0;
    unit.shield += Math.floor(unit.maxHp * (blessings.startShieldPct || 0));
    addEnergy(unit, (blessings.teamStartEnergy || 0) + (curios.startEnergy || 0));
  }
}

export function applyRunCarryEffects(combatants: Combatant[], run?: RunBattleState | null) {
  for (const effect of run?.pendingCarryEffects || []) {
    for (const unit of combatants) {
      if (effect.hpPct) {
        const amount = Math.round(unit.maxHp * effect.hpPct);
        unit.currentHp = Math.max(0, Math.min(unit.maxHp, unit.currentHp + amount));
      }
      if (effect.energy && unit.currentHp > 0) addEnergy(unit, effect.energy);
    }
  }
}

/**
 * 运行一场模拟宇宙战斗
 */
export async function runSuBattle(teamPets: Pet[], saveData: SaveData, nodeType: string, overrides: Partial<BattleContext>, renderTurn: BattleRenderer, carryState: TeamCarryState | null, run?: RunBattleState | null) {
  const level = refLevel(teamPets);
  const difficulty = getDifficulty(run?.difficultyId || DEFAULT_DIFFICULTY_ID);
  const isElite = nodeType === 'elite';
  const pool = isElite ? getEliteEnemiesForLevel(level) : getEnemiesForLevel(level, false);
  const fallback = getEnemiesForLevel(level, false);
  const src = pool?.length ? pool : fallback;
  const baseCount = isElite ? randInt(2, 3) : randInt(3, 5);
  const extra = isElite ? (difficulty.eliteCountBonus || 0) : (difficulty.enemyCountBonus || 0);
  const count = baseCount + extra;
  const enemies = [];
  for (let i = 0; i < count; i++) enemies.push(makeEnemy(pickRandom(src) ?? src[0], level, i, difficulty));

  const opts = {
    enemies,
    inventory: saveData.inventory,
    allPets: saveData.pets,
    teamBondPets: teamPets,
    skipStaminaCheck: true,
    carryState,
    battleContextOverrides: overrides,
  };
  const start = startTeamBattle(teamPets, saveData.player.resources, 'wild', opts);
  if (!start.success) return { ok: false as const, message: start.message };
  applySuBattleBonuses(start.playerCombatants, start.battleCtx, carryState);
  applyRunCarryEffects(start.playerCombatants, run);

  if (start.startLogs?.length) await renderTurn(start.startLogs);
  const result = await runTeamBattle(start.playerCombatants, start.enemyFrontline, start.enemyReserve, renderTurn, { battleCtx: start.battleCtx, teamPets });
  const settlement = settleTeamBattle(teamPets, saveData.player.resources, start.enemies, result.winner, 'wild', {
    ...opts, participation: snapshotParticipation(result.playerCombatants), staminaCostOverride: 0,
  });

  const rewardTable = SU_REWARD_TABLES[nodeType] || SU_REWARD_TABLES.battle;
  return {
    ok: true as const,
    winner: result.winner,
    settlement,
    carry: result.winner === 'player' ? snapshotTeamCarry(result.playerCombatants) : null,
    suPoints: rewardTable.suPoints || 0,
    turns: result.turns,
  };
}

/**
 * 运行模拟宇宙 Boss 战
 */
export async function runSuBossBattle(teamPets: Pet[], saveData: SaveData, overrides: Partial<BattleContext>, renderTurn: BattleRenderer, carryState: TeamCarryState | null, run?: RunBattleState | null) {
  const level = refLevel(teamPets);
  const difficulty = getDifficulty(run?.difficultyId || DEFAULT_DIFFICULTY_ID);
  const rawBoss = pickRandom(DAILY_BOSS_POOL) ?? DAILY_BOSS_POOL[0];
  const boss = {
    ...rawBoss,
    baseStats: scaleStats(rawBoss.baseStats, difficulty, difficulty.bossScaleMult),
    _suDifficultyId: difficulty.id,
  };
  const opts = {
    inventory: saveData.inventory,
    allPets: saveData.pets,
    teamBondPets: teamPets,
    skipStaminaCheck: true,
    carryState,
    battleContextOverrides: overrides,
  };
  const start = startTeamBossBattle(teamPets, saveData.player.resources, boss, saveData.player.playerLevel || 1, opts);
  if (!start.success) return { ok: false as const, message: start.message };
  applySuBattleBonuses(start.playerCombatants, start.battleCtx, carryState);
  applyRunCarryEffects(start.playerCombatants, run);

  if (start.startLogs?.length) await renderTurn(start.startLogs);
  const result = await runTeamBattle(start.playerCombatants, start.enemyFrontline, start.enemyReserve, renderTurn, { battleCtx: start.battleCtx, teamPets });
  const settlement = settleTeamBossBattle(teamPets, saveData.player.resources, boss, result.winner, {
    ...opts, participation: snapshotParticipation(result.playerCombatants), staminaCostOverride: 0,
  });

  return {
    ok: true as const,
    winner: result.winner,
    settlement,
    suPoints: SU_REWARD_TABLES.boss.suPoints,
    bossName: boss.name,
    turns: result.turns,
  };
}
