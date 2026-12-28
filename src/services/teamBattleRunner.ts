/**
 * 编队战斗（行动值时间轴，SP/能量/插队终结技与单宠战共用机制）
 */

import {
  executeSkill, processActorTurnStart, processActorTurnEnd, aiChooseSkill, getAvailableSkills, checkBossPhaseTransition,
} from '../core/battle.js';
import { SKILLS } from '../config/skills.config.js';
import { getEffectiveSkill } from '../services/SkillGrowthService.js';
import { buildSkillDeclaration, buildBattleRenderFrame } from './BattleLogger.js';
import { advanceTimelineAndPickActor, formatTimelineSnapshot } from '../core/battleActionTimeline.js';
import { formatUpcomingActors } from '../core/battleTimelinePreview.js';
import { runFollowUpChain } from '../core/battleFollowUp.js';
import { addSp, createBattleResourceContext } from '../core/battleResourceContext.js';
import { flushUltimateInterrupts } from '../core/battleUltimateInterrupt.js';
import { spawnInitialSummons } from '../core/battleSummonSpawn.js';
import { addEnergy } from '../core/battleSpEnergy.js';
import { applySimUniverseOpeningEffects, tryApplySimUniverseResonance, finishUnusedResonance } from '../core/battleResonance.js';
import {
  attachEnvironmentToCombatants,
  getTurbulenceLogsAndApply,
  registerTurbulenceTargets,
} from '../core/battleEnvironment.js';
import { t } from '../i18n/index.js';
import { buildTeamBattleStateLines } from './teamBattleRunnerUi.js';
import type { BattleContext, BattleRenderer, Combatant, TeamBattleResult, BattleRenderFrame } from '../types/battle.js';
import type { Pet } from '../types/game.js';

const MAX_ACTIONS = 320;
const skillCatalog: Record<string, { targetSide?: string }> = SKILLS;

function pickTarget(units: Combatant[]): Combatant {
  const pool = units.filter(u => !u.untargetable);
  const base = pool.length ? pool : units;
  return [...base].sort((a, b) => a.currentHp - b.currentHp || b.spd - a.spd)[0];
}

function pickAllyForBuff(playerCombatants: Combatant[], playerSummons: Combatant[], self: Combatant): Combatant {
  const pool = [...playerCombatants, ...playerSummons]
    .filter(u => u && u.currentHp > 0 && u !== self && !u.untargetable);
  if (pool.length === 0) return self;
  return pool.sort((a, b) => b.atk - a.atk)[0];
}

function pruneFrontline(frontline: Combatant[]): Combatant[] {
  return frontline.filter(unit => unit.currentHp > 0);
}

function autoSelectPlayerSkill(player: Combatant, enemy: Combatant, battleCtx: BattleContext): string {
  const available = getAvailableSkills(player, battleCtx);
  if (available.length === 0) return 'basic_attack';
  const heal = available.find(skill => skill.type === 'heal');
  if (heal && player.currentHp / player.maxHp < 0.4) return heal.id;
  const ult = available.find(skill => skill.type === 'ultimate');
  if (ult && (player.turnsTaken >= 2 || enemy.currentHp / enemy.maxHp < 0.55)) return ult.id;
  const active = available.find(skill => skill.type === 'active');
  if (active) return active.id;
  return available[0].id;
}

export async function runTeamBattle(
  playerCombatants: Combatant[], enemyFrontline: Combatant[], enemyReserve: Combatant[],
  onTurn: BattleRenderer | null = null,
  options: { maxFrontEnemies?: number; battleCtx?: BattleContext; teamPets?: Pet[] } = {},
): Promise<TeamBattleResult> {
  const { maxFrontEnemies = 5 } = options;
  const battleCtx = options.battleCtx ?? createBattleResourceContext();
  if (options.teamPets) battleCtx.teamPets = options.teamPets;
  battleCtx._playerCombatants = playerCombatants;
  battleCtx._playerSummons = null;
  battleCtx._enemyFrontline = enemyFrontline;
  battleCtx._enemySummons = null;

  const playerSummons: Combatant[] = [];
  const enemySummons: Combatant[] = [];
  battleCtx.summonState = { playerSummons, enemySummons };
  battleCtx._playerSummons = playerSummons;
  battleCtx._enemySummons = enemySummons;

  for (const p of playerCombatants) {
    const g = (p.lightConeEffects || []).find(e => e.type === 'warp_game');
    if (g) {
      battleCtx.partyCritFromGame = {
        ratePct: g.teamCritRatePct ?? 0,
        critDmgFlat: g.teamCritDmgFlat ?? 0,
      };
      break;
    }
  }

  /** 镜中故我：编队战中全队额外击破效率（与装备者面板击破特攻叠乘为独立加算项） */
  const hasPastSelf = playerCombatants.some(p =>
    (p.lightConeEffects || []).some(e => e.type === 'warp_past_self'));
  if (hasPastSelf) {
    const PARTY_BREAK_FLAT = 0.08;
    for (const p of playerCombatants) {
      p.breakDmg = (p.breakDmg || 0) + PARTY_BREAK_FLAT;
    }
  }

  // HSR：花火在队时我方战技点上限由 5 提升至 7（灵感一束）
  const hasSparkle = playerCombatants.some(u =>
    u?.speciesId === 'warp_sparkle' || u?.characterTemplateId === 'char_sparkle');
  if (hasSparkle) {
    battleCtx.maxPlayerSp = 7;
    battleCtx.playerSp = Math.min(battleCtx.maxPlayerSp, battleCtx.playerSp + 2);
  }

  const allLogs: string[] = [];
  let actionIdx = 0;
  const defeatedLogged = new Set(
    [...playerCombatants, ...enemyFrontline, ...enemyReserve].filter(unit => unit.currentHp <= 0),
  );

  const collectDefeatedLogs = () => {
    const logs: string[] = [];
    for (const unit of [...playerCombatants, ...playerSummons, ...enemyFrontline, ...enemySummons]) {
      if (unit.currentHp > 0 || defeatedLogged.has(unit)) continue;
      defeatedLogged.add(unit);
      logs.push(t('battle.faintedMark', { name: unit.name }));
    }
    return logs;
  };

  const refillEnemies = (frontline: Combatant[], reserve: Combatant[], logs: string[]) => {
    while (frontline.length < maxFrontEnemies && reserve.length > 0) {
      const nextEnemy = reserve.shift();
      if (!nextEnemy) break;
      frontline.push(nextEnemy);
      logs.push(t('battle.summon.reinforce', { name: nextEnemy.name }));
    }
  };

  const emitFrame = async (phase: BattleRenderFrame['phase'] | undefined, ...items: (string | string[] | null | undefined)[]) => {
    const lines = items.flat().filter((line): line is string => Boolean(line));
    for (const unit of [...playerCombatants, ...playerSummons, ...enemyFrontline, ...enemySummons]) {
      if (unit.pendingBattleLogs?.length) lines.push(...unit.pendingBattleLogs.splice(0));
    }
    if (lines.length === 0) return;
    allLogs.push(...lines);
    if (onTurn) await onTurn(lines, phase ? buildBattleRenderFrame(phase, actionIdx,
      [...playerCombatants, ...playerSummons], [...enemyFrontline, ...enemySummons], battleCtx, enemyReserve.length) : undefined);
  };
  const emitLogs = (...items: (string | string[] | null | undefined)[]) => emitFrame(undefined, ...items);

  const refreshFrontline = async () => {
    const logs = collectDefeatedLogs();
    enemyFrontline = pruneFrontline(enemyFrontline);
    refillEnemies(enemyFrontline, enemyReserve, logs);
    battleCtx._enemyFrontline = enemyFrontline;
    await emitLogs(logs);
  };

  await emitLogs(...spawnInitialSummons({
    teamPets: battleCtx.teamPets,
    playerCombatants,
    enemyFrontline,
    battleCtx,
  }));
  await emitLogs(applySimUniverseOpeningEffects([...playerCombatants, ...playerSummons], [...enemyFrontline, ...enemySummons], battleCtx));

  if (battleCtx.environment) {
    attachEnvironmentToCombatants(
      battleCtx.environment,
      playerCombatants,
      [...enemyFrontline, ...enemyReserve],
      playerSummons,
      enemySummons,
    );
    registerTurbulenceTargets(battleCtx, playerCombatants, enemyFrontline);
  }

  for (const u of [...playerCombatants, ...enemyFrontline, ...playerSummons, ...enemySummons]) {
    u.actionGauge = u.actionGauge ?? 0;
  }

  const livingPlayerUnits = () => [...getLiving(playerCombatants), ...getLiving(playerSummons).filter(unit => !unit.untargetable)];
  const removeDefeatedOwnerLord = () => {
    if (!battleCtx.jingLord || battleCtx.jingLord.ownerCombatant.currentHp > 0) return;
    const lord = playerSummons.find(unit => unit.summonTemplateId === 'lightning_lord' && unit.currentHp > 0);
    if (lord) lord.currentHp = 0;
  };

  while (livingPlayerUnits().length > 0
    && (getLiving(enemyFrontline).length + getLiving(enemySummons).length > 0 || enemyReserve.length > 0)
    && actionIdx < MAX_ACTIONS) {
    removeDefeatedOwnerLord();
    await refreshFrontline();

    await emitLogs(...flushUltimateInterrupts({ playerCombatants, enemyFrontline, battleCtx }));
    await emitLogs(tryApplySimUniverseResonance([...playerCombatants, ...playerSummons], [...enemyFrontline, ...enemySummons], battleCtx));
    await refreshFrontline();
    removeDefeatedOwnerLord();
    if (livingPlayerUnits().length === 0 || getLiving(enemyFrontline).length + getLiving(enemySummons).length === 0) break;

    const pool = [
      ...getLiving(playerCombatants),
      ...getLiving(playerSummons),
      ...getLiving(enemyFrontline),
      ...getLiving(enemySummons),
    ];
    if (pool.length === 0) break;

    const { actor, logs: tl } = advanceTimelineAndPickActor(pool);
    if (!actor) break;
    actionIdx += 1;
    if (battleCtx.environment) {
      registerTurbulenceTargets(battleCtx, playerCombatants, enemyFrontline);
      await emitLogs(...getTurbulenceLogsAndApply(battleCtx, actionIdx));
      await emitLogs(collectDefeatedLogs());
    }
    if (actor.isPlayer && !actor.isSummon && actor.currentHp > 0 && actor.suSpPerTurn) {
      const beforeSp = battleCtx.playerSp;
      addSp(actor, battleCtx, Math.floor(actor.suSpPerTurn));
      if (battleCtx.playerSp > beforeSp) await emitLogs(t('su.battleSp', { n: battleCtx.playerSp - beforeSp }));
    }

    await emitFrame('start',
      `\n${t('battle.action.header', { n: actionIdx })}`,
      ...tl,
      formatTimelineSnapshot(pool),
      formatUpcomingActors(pool),
      ...buildTeamBattleStateLines({
        playerCombatants,
        playerSummons,
        enemyFrontline,
        enemySummons,
        enemyReserveCount: enemyReserve.length,
        battleCtx,
      }),
    );

    for (const boss of getLiving(enemyFrontline).filter(u => !u.isPlayer && u.isBoss)) {
      await emitLogs(checkBossPhaseTransition(boss));
    }

    await emitLogs(...processActorTurnStart(actor));
    if (actor.currentHp <= 0) {
      await emitLogs(collectDefeatedLogs());
      await emitLogs(...processActorTurnEnd(actor));
      continue;
    }

    const opponents = actor.isPlayer
      ? [...getLiving(enemyFrontline), ...getLiving(enemySummons)]
      : [...getLiving(playerCombatants), ...getLiving(playerSummons).filter(u => !u.untargetable)];
    if (opponents.length === 0) break;

    if (actor.isStunned) {
      actor.turnsTaken++;
      await emitLogs(t('battle.stunned', { name: actor.name }));
      await emitLogs(...processActorTurnEnd(actor));
      continue;
    }

    if (actor.summonTemplateId === 'lightning_lord') {
      removeDefeatedOwnerLord();
      if (actor.currentHp <= 0) continue;
      const segs = battleCtx?.jingLord?.segments || 0;
      if (segs <= 0) {
        actor.turnsTaken++;
        await emitLogs(t('battle.summon.lordWait'));
        await emitLogs(...processActorTurnEnd(actor));
        continue;
      }
    }

    const tempTarget = pickTarget(opponents);
    const skillId = actor.isPlayer ? autoSelectPlayerSkill(actor, tempTarget, battleCtx) : aiChooseSkill(actor, tempTarget, battleCtx);
    const skillPreview = getEffectiveSkill(skillId, actor) || skillCatalog[skillId];
    let target = tempTarget;
    if (actor.isPlayer && skillPreview?.targetSide === 'ally') {
      target = pickAllyForBuff(playerCombatants, playerSummons, actor);
    }
    await emitLogs(buildSkillDeclaration(actor, target, skillId, battleCtx));
    const result = executeSkill(actor, target, skillId, battleCtx);
    actor.turnsTaken++;
    await emitLogs(result.logs);

    if (actor.isPlayer && actor.isSummon && battleCtx.suBlessingEffects?.summonEnergy) {
      const owner = playerCombatants.find(unit => unit.entityId === actor.summonerEntityId && unit.currentHp > 0);
      if (owner) {
        const before = owner.currentEnergy;
        addEnergy(owner, Math.floor(battleCtx.suBlessingEffects.summonEnergy));
        if (owner.currentEnergy > before) await emitLogs(t('su.battleEnergy', { name: owner.name, n: owner.currentEnergy - before }));
      }
    }

    const ctx = {
      playerCombatants,
      playerSummons,
      enemyFrontline,
      enemySummons,
      skipFollowUp: false,
      battleCtx,
    };
    await emitLogs(runFollowUpChain(ctx, actor, target, skillId, result));
    await emitLogs(tryApplySimUniverseResonance([...playerCombatants, ...playerSummons], [...enemyFrontline, ...enemySummons], battleCtx));

    await emitLogs(...flushUltimateInterrupts({ playerCombatants, enemyFrontline, battleCtx }));

    if (target.isBoss) await emitLogs(checkBossPhaseTransition(target));

    await refreshFrontline();
    await emitLogs(...processActorTurnEnd(actor));
    removeDefeatedOwnerLord();
    await emitFrame('end',
      ...buildTeamBattleStateLines({
        playerCombatants,
        playerSummons,
        enemyFrontline,
        enemySummons,
        enemyReserveCount: enemyReserve.length,
        battleCtx,
      }),
    );
  }

  removeDefeatedOwnerLord();
  await emitLogs(collectDefeatedLogs());
  await emitLogs(finishUnusedResonance(battleCtx));
  const playerAlive = livingPlayerUnits().length;
  const enemyAlive = getLiving(enemyFrontline).length + getLiving(enemySummons).length + enemyReserve.length;
  if (battleCtx.isSimUniverse && enemyAlive > 0 && actionIdx >= MAX_ACTIONS) {
    await emitLogs(t('battle.timeout'));
  }
  const winner = playerAlive > 0 && enemyAlive === 0
    ? 'player'
    : playerAlive === 0 || battleCtx.isSimUniverse
      ? 'enemy'
      : livingPlayerUnits().reduce((sum, unit) => sum + unit.currentHp, 0)
        >= getLiving(enemyFrontline).reduce((sum, unit) => sum + unit.currentHp, 0)
          + getLiving(enemySummons).reduce((sum, unit) => sum + unit.currentHp, 0)
        ? 'player'
        : 'enemy';

  const outcome = winner === 'player'
    ? t('battle.teamWins.player')
    : winner === 'enemy' ? t('battle.teamWins.enemy') : t('battle.teamWins.draw');
  await emitFrame('final', t('battle.endLine', { outcome, actions: actionIdx }));

  return {
    winner,
    logs: allLogs,
    turns: actionIdx,
    playerCombatants,
    enemyFrontline,
    enemyReserve,
    battleCtx,
    playerSummons,
    enemySummons,
  };
}

function getLiving(units: Combatant[]): Combatant[] {
  return units.filter(unit => unit.currentHp > 0);
}
