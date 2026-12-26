/**
 * 养成加速：开拓者 / 宠物 经验书批量升级
 */

import type { SaveData } from '../../types/game.js';

import inquirer from 'inquirer';
import chalk from 'chalk';
import { calcPlayerLevelFromTotalExp } from '../../core/playerExperience.js';
import { calcLevelFromExpForPet } from '../../core/experience.js';
import {
  applyPlayerGrowthMode,
  applyPetGrowthMode,
  EXP_PER_TRAVELER_GUIDE,
  EXP_PER_CHARACTER_MATERIAL,
} from '../../services/BulkGrowthService.js';
import { MAIN_MENU_SIGNAL, isMainMenuSignal, promptActionMenu, withPromptSaveContext } from '../menuUtils.js';
import { promptTargetPetForBuild } from '../petTargetPicker.js';
import { t } from '../../i18n/index.js';
import { getDisplayUnitName } from '../../i18n/displayUnits.js';

async function pressEnter() {
  await inquirer.prompt([{ type: 'input', name: '_', message: chalk.gray(t('common.pressEnter')) }]);
}

export async function showGrowthBoostMenu(saveData: SaveData) {
  return withPromptSaveContext(() => saveData, async () => {
    while (true) {
      const r = saveData.player.resources;
      console.log(chalk.bold.cyan(`\n${t('title.growth')}`));
      console.log(chalk.gray(
        t('growth.materials', { guides: r.travelerGuides || 0, guideExp: EXP_PER_TRAVELER_GUIDE, mats: r.characterMaterials || 0, matExp: EXP_PER_CHARACTER_MATERIAL }),
      ));

      const section = await promptActionMenu(t('growth.choose'), [
        { name: t('growth.player'), value: 'player' },
        { name: t('growth.pet'), value: 'pet' },
      ]);
      if (isMainMenuSignal(section)) return MAIN_MENU_SIGNAL;
      if (section === 'back') return saveData;

      if (section === 'player') {
        const pl = calcPlayerLevelFromTotalExp(saveData.player.playerTotalExp || 0);
        console.log(chalk.yellow(t('growth.playerCurrent', { level: pl.level, exp: saveData.player.playerTotalExp || 0 })));
        const mode = await promptActionMenu(t('growth.mode'), [
          { name: t('growth.plus1'), value: 'plus1' },
          { name: t('growth.playerPlus10'), value: 'plus10' },
          { name: t('growth.playerCap'), value: 'materialCap' },
          { name: t('growth.playerMax'), value: 'maxLevel' },
        ]);
        if (isMainMenuSignal(mode)) return MAIN_MENU_SIGNAL;
        if (mode === 'back') continue;
        const res = applyPlayerGrowthMode(saveData.player, saveData.player.resources, mode);
        if (res.usedGuides <= 0) {
          console.log(chalk.yellow(t('growth.guideUnused')));
        } else {
          console.log(chalk.green(t('growth.guideUsed', { n: res.usedGuides, exp: res.gainedExp })));
          const after = calcPlayerLevelFromTotalExp(res.player.playerTotalExp || 0);
          console.log(chalk.cyan(t('growth.playerAfter', { level: after.level, exp: res.player.playerTotalExp })));
        }
        saveData = {
          ...saveData,
          player: { ...saveData.player, ...res.player, resources: res.resources },
        };
        await pressEnter();
        continue;
      }

      if (section === 'pet') {
        const pick = await promptTargetPetForBuild(saveData);
        if (pick === MAIN_MENU_SIGNAL) return MAIN_MENU_SIGNAL;
        if (pick == null) continue;
        let pet = saveData.pets.find(p => p.id === pick);
        if (!pet) continue;
        const before = calcLevelFromExpForPet(pet);
        console.log(chalk.yellow(t('growth.petCurrent', { name: getDisplayUnitName(pet), level: before.level, exp: pet.totalExp || 0 })));
        const mode = await promptActionMenu(t('growth.mode'), [
          { name: t('growth.plus1'), value: 'plus1' },
          { name: t('growth.plus10'), value: 'plus10' },
          { name: t('growth.petCap'), value: 'materialCap' },
          { name: t('growth.petMax'), value: 'maxLevel' },
        ]);
        if (isMainMenuSignal(mode)) return MAIN_MENU_SIGNAL;
        if (mode === 'back') continue;
        const res = applyPetGrowthMode(pet, saveData.player.resources, mode);
        if (res.message) console.log(chalk.yellow(res.message));
        if (res.usedMats <= 0) {
          if (!res.message) console.log(chalk.yellow(t('growth.aetherUnused')));
        } else {
          const after = calcLevelFromExpForPet(res.pet);
          console.log(chalk.green(t('growth.aetherUsed', { n: res.usedMats })));
          console.log(chalk.cyan(t('growth.petAfter', { name: getDisplayUnitName(pet), before: before.level, after: after.level, exp: res.pet.totalExp })));
        }
        saveData = {
          ...saveData,
          player: { ...saveData.player, resources: res.resources },
          pets: saveData.pets.map(p => (p.id === pet.id ? res.pet : p)),
        };
        await pressEnter();
        continue;
      }
    }
  });
}
