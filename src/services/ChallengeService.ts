/**
 * 周期挑战服务入口
 * 子模块：challengeData / challengeUtils / challengeEnemies
 */

export { EVENT_DUNGEON_POOL } from './challengeData.js';
export {
  ensureChallengeRecords, getActiveEventInfo,
  recordDungeonChallenge, getRankingSummary,
} from './challengeUtils.js';

import { BattleService } from './BattleService.js';
import { settleBattle } from './BattleSettlement.js';
import { ResourceService } from './ResourceService.js';
import { PET_TEMPLATES } from '../config/pets.config.js';
import { createCombatant } from '../core/battle.js';
import { createBattleResourceContext } from '../core/battleResourceContext.js';
import { calcLevelFromExpForPet } from '../core/experience.js';
import { ELITE_STAMINA_COST } from '../config/game.config.js';
import { normalizeEventRewards, mergeInventoryRewards } from './challengeData.js';
import { ensureChallengeRecords, getActiveEventInfo, settleTowerProgress, recordEventWin } from './challengeUtils.js';
import { buildTowerEnemy, buildEventEnemy } from './challengeEnemies.js';
import { t } from '../i18n/index.js';
import type { ChallengeOptions } from '../types/battle.js';
import type { ChallengeRecords, Pet, Resources } from '../types/game.js';

export async function challengeEndlessTower(pet: Pet, resources: Resources, challengeRecords: ChallengeRecords, floor: number, options: ChallengeOptions = {}) {
  const { inventory = null, allPets = null, onTurn = null } = options;
  const normalized = ensureChallengeRecords(challengeRecords);
  const staminaCost = ELITE_STAMINA_COST + Math.floor(Math.max(0, floor - 1) / 5) * 2;

  if (!ResourceService.hasEnough(resources, { stamina: staminaCost })) {
    return { success: false as const, message: t('battle.svc.stamina', { n: staminaCost }) };
  }

  const { level } = calcLevelFromExpForPet(pet);
  const enemy = buildTowerEnemy(floor, level);
  const template = PET_TEMPLATES[pet.speciesId];
  const playerCombatant = createCombatant({ ...pet, template, inventory }, true, { allPets, chainRound: 1 });
  const enemyCombatant = createCombatant(enemy, false);

  if (onTurn) {
    await onTurn([
      t('challenge.battle.towerOpen', { floor }),
      t('challenge.battle.target', { name: enemy.name, lv: enemy.level }),
    ]);
  }

  const battleCtx = createBattleResourceContext();
  const battleResult = await BattleService.runBattle(playerCombatant, enemyCombatant, onTurn, battleCtx);
  const settlement = settleBattle(pet, resources, enemy, battleResult.winner, 'elite', { inventory, allPets });

  let newResources = settlement.newResources;
  if (staminaCost > ELITE_STAMINA_COST) {
    newResources = ResourceService.deduct(newResources, { stamina: staminaCost - ELITE_STAMINA_COST });
  }

  const { firstClear, extraRewards, updatedRecords } = settleTowerProgress(normalized, floor, battleResult.winner === 'player');
  newResources = ResourceService.add(newResources, extraRewards);

  return {
    success: true as const, floor, enemy, firstClear, battleResult,
    settlement: { ...settlement, extraRewards, newResources },
    updatedChallengeRecords: updatedRecords,
  };
}

export async function challengeEventDungeon(pet: Pet, resources: Resources, challengeRecords: ChallengeRecords, tier: number, options: ChallengeOptions = {}) {
  const { inventory = null, allPets = null, onTurn = null } = options;
  const info = getActiveEventInfo(challengeRecords);
  const { challengeRecords: normalized, event, remainingClears } = info;

  if (remainingClears <= 0) {
    return { success: false as const, message: t('challenge.msg.eventExhausted') };
  }

  const staminaCost = ELITE_STAMINA_COST + tier * 2;
  if (!ResourceService.hasEnough(resources, { stamina: staminaCost })) {
    return { success: false as const, message: t('battle.svc.stamina', { n: staminaCost }) };
  }

  const { level } = calcLevelFromExpForPet(pet);
  const enemy = buildEventEnemy(event, tier, level);
  const template = PET_TEMPLATES[pet.speciesId];
  const playerCombatant = createCombatant({ ...pet, template, inventory }, true, { allPets, chainRound: 1 });
  const enemyCombatant = createCombatant(enemy, false);

  if (onTurn) {
    await onTurn([
      t('challenge.battle.eventOpen', { name: event.name, tier }),
      t('challenge.battle.targetDesc', { desc: event.description }),
    ]);
  }

  const battleCtx = createBattleResourceContext();
  const battleResult = await BattleService.runBattle(playerCombatant, enemyCombatant, onTurn, battleCtx);
  const settlement = settleBattle(pet, resources, enemy, battleResult.winner, 'elite', { inventory, allPets });

  let newResources = settlement.newResources;
  if (staminaCost > ELITE_STAMINA_COST) {
    newResources = ResourceService.deduct(newResources, { stamina: staminaCost - ELITE_STAMINA_COST });
  }

  const extraRewards = battleResult.winner === 'player' ? normalizeEventRewards(event.rewards(tier)) : normalizeEventRewards();
  newResources = ResourceService.add(newResources, extraRewards.resources);

  return {
    success: true as const, tier, event, enemy, battleResult,
    settlement: { ...settlement, extraRewards, newResources },
    newInventory: mergeInventoryRewards(inventory, extraRewards),
    updatedChallengeRecords: battleResult.winner === 'player' ? recordEventWin(normalized, tier) : normalized,
  };
}
