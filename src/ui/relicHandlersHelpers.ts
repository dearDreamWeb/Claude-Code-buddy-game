/**
 * 遗器处理辅助
 */

import { getRelicMaxLevel } from '../config/starRailLeveling.js';
import { getEquippedRelics } from '../logic/EquipManager.js';
import { fmtRelic } from './equipUtils.js';
import { getDisplayUnitName } from '../i18n/displayUnits.js';

import type { Inventory, Pet, Relic } from '../types/game.js';

export function findRelicOccupant(pets: readonly Pet[], relicId: string, currentPetId: string) {
  return (pets || []).find(p =>
    p.id !== currentPetId && Object.values(p.equippedRelics || {}).includes(relicId));
}

export function buildEquipRelicChoices(candidates: Relic[], currentId: string | null, pets: Pet[], currentPetId: string) {
  return candidates.map(relic => {
    const occupant = findRelicOccupant(pets, relic.id, currentPetId);
    return {
      name: fmtRelic(relic, { equipped: relic.id === currentId, occupantName: occupant ? getDisplayUnitName(occupant) : undefined }),
      value: relic.id,
    };
  });
}

export function getEnhanceableEquippedRelics(pet: Pet, inventory: Inventory) {
  return getEquippedRelics(pet, inventory).filter(relic => relic.level < getRelicMaxLevel(relic.stars));
}

export function previewDecomposeReward(relic: Relic) {
  const cfg: Record<number, { dustBase: number; dustPerLevel: number; goldBase: number; goldPerLevel: number }> = {
    3: { dustBase: 2, dustPerLevel: 1, goldBase: 50, goldPerLevel: 20 },
    4: { dustBase: 4, dustPerLevel: 2, goldBase: 100, goldPerLevel: 50 },
    5: { dustBase: 8, dustPerLevel: 3, goldBase: 200, goldPerLevel: 100 },
  };
  const c = cfg[relic.stars] || cfg[3];
  return {
    relicDust: c.dustBase + c.dustPerLevel * relic.level,
    gold: c.goldBase + c.goldPerLevel * relic.level,
  };
}
