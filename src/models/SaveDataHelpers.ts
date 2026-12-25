/**
 * 存档数据辅助函数（从 SaveData.js 拆出以控制行数）
 */
import { createSaveDataFromPets } from './SaveData.js';
import type { Pet, Player, SaveData } from '../types/game.js';

/** @deprecated 使用 createSaveDataFromPets；保留兼容单宠创建 */
export function createSaveData(player: Player, pet: Pet): SaveData {
  return createSaveDataFromPets(player, [pet]);
}

/**
 * 获取当前激活的宠物
 */
export function getActivePet(saveData: SaveData): Pet | undefined {
  return saveData.pets.find(p => p.id === saveData.activePetId) || saveData.pets[0];
}

/**
 * 更新存档中的宠物数据
 */
export function updatePetInSave(saveData: SaveData, updatedPet: Pet): SaveData {
  const idx = saveData.pets.findIndex(p => p.id === updatedPet.id);
  if (idx !== -1) {
    saveData.pets[idx] = updatedPet;
  }
  return saveData;
}
