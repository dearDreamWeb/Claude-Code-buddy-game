/**
 * 玩家可见稀有度文案：跃迁限定角色不显示「神话」，统一为「限定」。
 */

import { PET_TEMPLATES } from '../config/pets.config.js';
import { t } from '../i18n/index.js';
import type { Pet } from '../types/game.js';

export function isWarpLanePet(pet: Partial<Pick<Pet, 'speciesId'>> | null | undefined): boolean {
  if (!pet?.speciesId) return false;
  return PET_TEMPLATES[pet.speciesId]?.series === 'warp_lane';
}

/** 纯文案，供统计/战斗头/灰字括号等 */
export function getPetRarityDisplayName(pet: Pick<Pet, 'speciesId' | 'rarity'>): string {
  if (isWarpLanePet(pet)) return t('rarity.limited');
  return t(`rarity.${pet.rarity}`);
}
