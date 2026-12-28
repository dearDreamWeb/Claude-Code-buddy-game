/**
 * 装备管理入口菜单（全局入口：先选目标宠物/角色）
 * 子模块：equipUtils / relicHandlers / relicMenu / lightConeMenu
 */

import chalk from 'chalk';
import { MAIN_MENU_SIGNAL, isMainMenuSignal, promptActionMenu, withPromptSaveContext } from '../cli/menuUtils.js';
import { promptTargetPetForBuild } from '../cli/petTargetPicker.js';
import { showRelicMenu } from './relicMenu.js';
import { showLightConeMenu } from './lightConeMenu.js';
import { showBuildMenu } from '../cli/menus/buildMenu.js';
import { colorStars, printEquipStats } from './equipUtils.js';
import { t } from '../i18n/index.js';
import { getDisplayUnitName } from '../i18n/displayUnits.js';

export { colorStars };

import type { SaveData } from '../types/game.js';
import type { MenuResult } from '../cli/menuUtils.js';

export async function showEquipmentMenu(saveData: SaveData): Promise<MenuResult> {
  return withPromptSaveContext(() => saveData, async () => {
    const petId = await promptTargetPetForBuild(saveData);
    if (petId === MAIN_MENU_SIGNAL) return MAIN_MENU_SIGNAL;
    if (petId == null) return saveData;

    while (true) {
      const pet = saveData.pets.find(p => p.id === petId);
      if (!pet) return saveData;

      console.log(chalk.bold.cyan(`\n${t('equip.title')}`));
      console.log(chalk.yellow(t('equip.currentTarget', { name: getDisplayUnitName(pet) })));
      const action = await promptActionMenu(t('common.selectAction'), [
        { name: t('equip.relicManage'), value: 'relic' },
        { name: t('equip.lcManage'), value: 'lc' },
        { name: t('equip.traces'), value: 'trace' },
        { name: t('equip.statsCompare'), value: 'stats' },
      ]);
      if (isMainMenuSignal(action)) return MAIN_MENU_SIGNAL;
      if (action === 'back') return saveData;
      let next: MenuResult = saveData;
      if (action === 'relic') next = await showRelicMenu(saveData, { targetPetId: petId });
      if (action === 'lc') next = await showLightConeMenu(saveData, { targetPetId: petId });
      if (action === 'trace') next = await showBuildMenu(saveData, { targetPetId: petId });
      if (isMainMenuSignal(next)) return MAIN_MENU_SIGNAL;
      saveData = next;
      if (action === 'stats' && pet) printEquipStats(pet, saveData.inventory);
    }
  });
}
