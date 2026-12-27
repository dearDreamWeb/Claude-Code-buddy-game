/**
 * 编队 Boss 挑战（每日 / 周本 / 等级）
 */

import {
  getDailyResetStart,
  getWeeklyResetStart,
  now,
} from '../utils/time.js';
import { LEVEL_BOSSES } from '../config/boss.config.js';
import { BossService } from './BossService.js';
import { ResourceService } from './ResourceService.js';
import { calcLevelFromExpForPet } from '../core/experience.js';
import { startTeamBossBattle, runTeamBattle } from './TeamBattleService.js';
import { settleTeamBossBattle } from './TeamBattleSettlement.js';
import { snapshotParticipation } from './teamBattleCarry.js';
import { t } from '../i18n/index.js';
import type { BattleRenderer } from '../types/battle.js';
import type { BossRecord, Inventory, Pet, Resources } from '../types/game.js';

const DAILY_RESET_HOUR = 4;
const WEEKLY_RESET_WEEKDAY = 1;
const WEEKLY_RESET_HOUR = 4;

export async function challengeDailyBossTeam(teamPets: Pet[], resources: Resources, bossRecord: BossRecord, onTurn: BattleRenderer | null = null, inventory: Inventory | null = null, allPets: Pet[] | null = null, expectedBossId?: string) {
  const currentTime = now();
  if (!BossService.canChallengeDailyBoss(bossRecord, currentTime)) {
    const remaining = BossService.dailyBossCooldownRemaining(bossRecord, currentTime);
    return { success: false as const, message: t('boss.msg.dailyBlock', { line: BossService.formatCooldown(remaining) }) };
  }
  const boss = BossService.getDailyBoss(bossRecord, currentTime);
  if (expectedBossId && boss.id !== expectedBossId) {
    return { success: false as const, message: t('boss.msg.refreshed') };
  }
  const refLevel = Math.max(...teamPets.map(p => calcLevelFromExpForPet(p).level), 1);

  const startResult = startTeamBossBattle(teamPets, resources, boss, refLevel, {
    inventory, allPets, teamBondPets: teamPets,
  });
  if (!startResult.success) return { success: false as const, message: startResult.message };

  if (startResult.startLogs.length > 0 && onTurn) await onTurn(startResult.startLogs);
  const battleResult = await runTeamBattle(
    startResult.playerCombatants,
    startResult.enemyFrontline,
    startResult.enemyReserve,
    onTurn,
    { battleCtx: startResult.battleCtx, teamPets },
  );
  const settlement = settleTeamBossBattle(teamPets, resources, boss, battleResult.winner, {
    inventory, allPets, teamBondPets: teamPets,
    participation: snapshotParticipation(battleResult.playerCombatants),
  });

  const updatedBossRecord = battleResult.winner === 'player'
    ? {
        ...bossRecord,
        dailyBoss: {
          lastChallengeTime: currentTime,
          currentBossId: boss.id,
          periodStart: getDailyResetStart(currentTime, DAILY_RESET_HOUR),
        },
      }
    : bossRecord;

  return { success: true as const, boss, enemy: startResult.enemy, battleResult, settlement, updatedBossRecord };
}

export async function challengeWeeklyBossTeam(teamPets: Pet[], resources: Resources, bossRecord: BossRecord, onTurn: BattleRenderer | null = null, inventory: Inventory | null = null, allPets: Pet[] | null = null, expectedBossId?: string) {
  const currentTime = now();
  if (!BossService.canChallengeWeeklyBoss(bossRecord, currentTime)) {
    const remaining = BossService.weeklyBossCooldownRemaining(bossRecord, currentTime);
    return { success: false as const, message: t('boss.msg.weeklyBlock', { line: BossService.formatCooldown(remaining) }) };
  }
  const boss = BossService.getWeeklyBoss(bossRecord, currentTime);
  if (expectedBossId && boss.id !== expectedBossId) {
    return { success: false as const, message: t('boss.msg.refreshed') };
  }
  const refLevel = Math.max(...teamPets.map(p => calcLevelFromExpForPet(p).level), 1);

  const startResult = startTeamBossBattle(teamPets, resources, boss, refLevel, {
    inventory, allPets, teamBondPets: teamPets,
  });
  if (!startResult.success) return { success: false as const, message: startResult.message };

  if (startResult.startLogs.length > 0 && onTurn) await onTurn(startResult.startLogs);
  const battleResult = await runTeamBattle(
    startResult.playerCombatants,
    startResult.enemyFrontline,
    startResult.enemyReserve,
    onTurn,
    { battleCtx: startResult.battleCtx, teamPets },
  );
  const settlement = settleTeamBossBattle(teamPets, resources, boss, battleResult.winner, {
    inventory, allPets, teamBondPets: teamPets,
    participation: snapshotParticipation(battleResult.playerCombatants),
  });

  const updatedBossRecord = battleResult.winner === 'player'
    ? {
        ...bossRecord,
        weeklyBoss: {
          lastChallengeTime: currentTime,
          currentBossId: boss.id,
          periodStart: getWeeklyResetStart(currentTime, WEEKLY_RESET_WEEKDAY, WEEKLY_RESET_HOUR),
        },
      }
    : bossRecord;

  return { success: true as const, boss, enemy: startResult.enemy, battleResult, settlement, updatedBossRecord };
}

export async function challengeLevelBossTeam(teamPets: Pet[], resources: Resources, bossRecord: BossRecord, bossId: string, onTurn: BattleRenderer | null = null, inventory: Inventory | null = null, allPets: Pet[] | null = null) {
  const boss = LEVEL_BOSSES.find(b => b.id === bossId);
  if (!boss) return { success: false as const, message: t('svc.boss.notFound') };

  const refLevel = Math.max(...teamPets.map(p => calcLevelFromExpForPet(p).level), 1);
  if (refLevel < boss.requiredLevel) {
    return { success: false as const, message: t('svc.boss.levelRequired', { level: boss.requiredLevel }) };
  }

  const tokenCost = boss.tokenCost || 1;
  if (!ResourceService.hasEnough(resources, { bossTokens: tokenCost })) {
    return { success: false as const, message: t('svc.boss.tokenInsufficient', { cost: tokenCost }) };
  }

  const resourcesAfterToken = ResourceService.deduct(resources, { bossTokens: tokenCost });
  const startResult = startTeamBossBattle(teamPets, resourcesAfterToken, boss, refLevel, {
    inventory, allPets, teamBondPets: teamPets,
  });
  if (!startResult.success) return { success: false as const, message: startResult.message };

  if (startResult.startLogs.length > 0 && onTurn) await onTurn(startResult.startLogs);
  const battleResult = await runTeamBattle(
    startResult.playerCombatants,
    startResult.enemyFrontline,
    startResult.enemyReserve,
    onTurn,
    { battleCtx: startResult.battleCtx, teamPets },
  );
  const settlement = settleTeamBossBattle(teamPets, resourcesAfterToken, boss, battleResult.winner, {
    inventory, allPets, teamBondPets: teamPets,
    isLevelBoss: true,
    participation: snapshotParticipation(battleResult.playerCombatants),
  });

  const updatedBossRecord = {
    ...bossRecord,
    levelBossClears: {
      ...bossRecord.levelBossClears,
      [bossId]: (bossRecord.levelBossClears[bossId] || 0) + (battleResult.winner === 'player' ? 1 : 0),
    },
  };

  return { success: true as const, boss, enemy: startResult.enemy, battleResult, settlement, updatedBossRecord };
}
