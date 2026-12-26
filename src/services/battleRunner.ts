/**
 * 战斗主循环执行器（行动值时间轴 + SP/能量/插队终结技）
 */

import {
  executeSkill, processActorTurnStart, processActorTurnEnd, aiChooseSkill,
  checkBossPhaseTransition,
} from '../core/battle.js';
import {
  buildBattleStateLine, buildStatusLine,
  buildCooldownLine, buildSkillDeclaration, formatWinner, buildBattleRenderFrame,
} from './BattleLogger.js';
import { advanceTimelineAndPickActor, formatTimelineSnapshot } from '../core/battleActionTimeline.js';
import { formatUpcomingActors } from '../core/battleTimelinePreview.js';
import { runFollowUpChain } from '../core/battleFollowUp.js';
import { createBattleResourceContext } from '../core/battleResourceContext.js';
import { flushUltimateInterrupts } from '../core/battleUltimateInterrupt.js';
import { t } from '../i18n/index.js';
import type { BattleContext, BattleRenderer, BattleResult, BattleWinner, Combatant, BattleRenderFrame } from '../types/battle.js';

const MAX_ACTIONS = 200;

export async function runBattle(
  playerCombatant: Combatant, enemyCombatant: Combatant, onTurn: BattleRenderer | null = null,
  autoSelectSkill: (actor: Combatant, target: Combatant, context: BattleContext) => string,
  battleCtx: BattleContext | null = null,
): Promise<BattleResult> {
  const allLogs: string[] = [];
  let actionIdx = 0;
  const ctxSp = battleCtx ?? createBattleResourceContext();

  playerCombatant.actionGauge = playerCombatant.actionGauge ?? 0;
  enemyCombatant.actionGauge = enemyCombatant.actionGauge ?? 0;

  const emitFrame = async (phase: BattleRenderFrame['phase'] | undefined, ...items: (string | string[] | null | undefined)[]) => {
    const lines = items.flat().filter((line): line is string => Boolean(line && line.trim()));
    if (lines.length === 0) return;
    allLogs.push(...lines);
    if (onTurn) await onTurn(lines, phase ? buildBattleRenderFrame(phase, actionIdx, [playerCombatant], [enemyCombatant], ctxSp) : undefined);
  };
  const emitLogs = (...items: (string | string[] | null | undefined)[]) => emitFrame(undefined, ...items);

  while (playerCombatant.currentHp > 0 && enemyCombatant.currentHp > 0 && actionIdx < MAX_ACTIONS) {
    await emitLogs(...flushUltimateInterrupts({
      playerCombatants: [playerCombatant],
      enemyFrontline: [enemyCombatant],
      battleCtx: ctxSp,
    }));

    const { actor, logs: tl } = advanceTimelineAndPickActor([playerCombatant, enemyCombatant]);
    if (!actor) break;
    actionIdx += 1;

    await emitFrame('start',
      `\n${t('battle.action.header', { n: actionIdx })}`,
      ...tl,
      formatTimelineSnapshot([playerCombatant, enemyCombatant]),
      formatUpcomingActors([playerCombatant, enemyCombatant]),
      buildBattleStateLine(playerCombatant, enemyCombatant, ctxSp),
      buildStatusLine(playerCombatant, enemyCombatant),
      buildCooldownLine(playerCombatant, enemyCombatant),
    );
    await emitLogs(checkBossPhaseTransition(enemyCombatant));

    await emitLogs(...processActorTurnStart(actor));
    if (actor.currentHp <= 0) {
      await emitLogs(...processActorTurnEnd(actor));
      continue;
    }

    const isPlayer = actor.isPlayer;
    const target = isPlayer ? enemyCombatant : playerCombatant;

    if (actor.isStunned) {
      await emitLogs(t('battle.stunned', { name: actor.name }));
      actor.turnsTaken++;
      await emitLogs(...processActorTurnEnd(actor));
      continue;
    }

    const skillId = isPlayer ? autoSelectSkill(actor, target, ctxSp) : aiChooseSkill(actor, target, ctxSp);
    await emitLogs(buildSkillDeclaration(actor, target, skillId, ctxSp));
    const result = executeSkill(actor, target, skillId, ctxSp);
    await emitLogs(result.logs);
    await emitLogs(checkBossPhaseTransition(target));
    await emitLogs(checkBossPhaseTransition(actor));

    await emitLogs(...flushUltimateInterrupts({
      playerCombatants: [playerCombatant],
      enemyFrontline: [enemyCombatant],
      battleCtx: ctxSp,
    }));

    const ctx = {
      playerCombatants: [playerCombatant],
      enemyFrontline: [enemyCombatant],
      skipFollowUp: false,
      battleCtx: ctxSp,
    };
    await emitLogs(runFollowUpChain(ctx, actor, target, skillId, result));

    actor.turnsTaken++;
    if (target.currentHp <= 0) await emitLogs(t('battle.fainted', { name: target.name }));
    await emitLogs(...processActorTurnEnd(actor));
    await emitFrame('end', buildBattleStateLine(playerCombatant, enemyCombatant, ctxSp), buildStatusLine(playerCombatant, enemyCombatant));
  }

  let winner: BattleWinner;
  if (playerCombatant.currentHp <= 0 && enemyCombatant.currentHp <= 0) winner = 'draw';
  else if (playerCombatant.currentHp <= 0) winner = 'enemy';
  else if (enemyCombatant.currentHp <= 0) winner = 'player';
  else {
    winner = playerCombatant.currentHp >= enemyCombatant.currentHp ? 'player' : 'enemy';
    allLogs.push(t('battle.timeout'));
    if (onTurn) await onTurn([t('battle.timeout')]);
  }

  const finalLogs = [
    t('battle.endLine', {
      outcome: formatWinner(winner, playerCombatant.name, enemyCombatant.name),
      actions: actionIdx,
    }),
    buildBattleStateLine(playerCombatant, enemyCombatant, ctxSp),
  ];
  allLogs.push(...finalLogs);
  if (onTurn) await onTurn(finalLogs, buildBattleRenderFrame('final', actionIdx, [playerCombatant], [enemyCombatant], ctxSp));

  return { winner, logs: allLogs, turns: actionIdx, battleCtx: ctxSp };
}
