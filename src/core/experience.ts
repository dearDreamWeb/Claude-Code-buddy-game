/**
 * 宠物经验：星铁式 Lv.1–80 + 晋阶上限（详见 src/config/starRailLeveling.js）
 */

import {
  expToPetLevel,
  calcPetLevelFromExp,
  addPetExp,
  expForNextPetLevel,
  PET_LC_MAX_LEVEL,
} from '../config/starRailLeveling.js';
import { MAX_LEVEL } from '../config/game.config.js';
import type { ExperienceGain, LevelProgress, Pet } from '../types/game.js';

type PetExperience = Pick<Pet, 'totalExp'> & Partial<Pick<Pet, 'breakthroughStage'>>;

export { PET_LC_MAX_LEVEL };

/** 累计经验 → 达到 level 所需（与历史 API 名兼容） */
export function expToLevel(level: number): number {
  return expToPetLevel(level);
}

export function expForNextLevel(currentLevel: number): number {
  return expForNextPetLevel(currentLevel);
}

/**
 * @param {number} totalExp
 * @param {number} [breakthroughStage] 晋阶阶数 0–6；缺省按满晋阶（6）估算（仅用于无宠物上下文处）
 */
export function calcLevelFromExp(totalExp: number, breakthroughStage = 6): LevelProgress {
  return calcPetLevelFromExp(totalExp, breakthroughStage);
}

export function calcLevelFromExpForPet(pet: PetExperience): LevelProgress {
  return calcPetLevelFromExp(pet.totalExp || 0, pet.breakthroughStage ?? 0);
}

/**
 * @param {number} breakthroughStage
 */
export function addExp(currentTotalExp: number, gainedExp: number, breakthroughStage = 6): ExperienceGain {
  return addPetExp(currentTotalExp, gainedExp, breakthroughStage);
}

export function addExpForPet(pet: PetExperience, gainedExp: number): ExperienceGain {
  return addPetExp(pet.totalExp || 0, gainedExp, pet.breakthroughStage ?? 0);
}

/** @deprecated 使用 MAX_LEVEL；保留导出避免漏改 */
export function getMaxPetLevel(): number {
  return MAX_LEVEL;
}
