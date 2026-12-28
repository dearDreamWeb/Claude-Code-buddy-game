/**
 * 遗器管理菜单主入口 + 装备方案
 */

import inquirer from 'inquirer';
import chalk from 'chalk';
import { t } from '../i18n/index.js';
import { getRelicSetName, getRelicSetBonusDescription } from '../logic/Equipment.js';
import { getDisplayUnitName } from '../i18n/displayUnits.js';
import { getEquippedRelics, calcSetBonuses } from '../logic/EquipManager.js';
import { saveLoadout, applyLoadout, deleteLoadout } from '../services/LoadoutService.js';
import { MAIN_MENU_SIGNAL, isMainMenuSignal, mainMenuChoice, promptActionMenu, withPromptSaveContext } from '../cli/menuUtils.js';
import {
  handleEquipRelic, handleEnhanceRelic, handleLockRelic,
  handleDecomposeRelic, handleRecommendEquip,
} from './relicHandlers.js';
import { printEquipStats } from './equipUtils.js';
import { promptTargetPetForBuild } from '../cli/petTargetPicker.js';

import type { SaveData, Pet } from '../types/game.js';
import type { MenuResult } from '../cli/menuUtils.js';

export async function showRelicMenu(saveData: SaveData, options: { targetPetId?: string } = {}): Promise<MenuResult> {
  return withPromptSaveContext(() => saveData, async () => {
    let targetPetId = options.targetPetId;
    if (!targetPetId) {
      const pick = await promptTargetPetForBuild(saveData);
      if (pick === MAIN_MENU_SIGNAL) return MAIN_MENU_SIGNAL;
      if (pick == null) return saveData;
      targetPetId = pick;
    }

    let pet = saveData.pets.find(p => p.id === targetPetId);
    if (!pet) return saveData;

    while (true) {
      const equipped = getEquippedRelics(pet, saveData.inventory);
      const { bonuses } = calcSetBonuses(equipped);

      console.log(chalk.bold.cyan('\n' + t('relic.title')));
      console.log(chalk.yellow(t('relic.target', { name: getDisplayUnitName(pet) })));
      console.log(t('relic.equippedCount', { count: chalk.yellow(equipped.length) }));
      if (bonuses.length) {
        for (const b of bonuses) console.log(chalk.green(`  ✦ ${t('relicSet.bonusLine', { name: getRelicSetName(b.setId), pieces: b.pieces, desc: getRelicSetBonusDescription(b.setId, b.pieces, b) })}`));
      }

      const action = await promptActionMenu(t('common.selectAction'), [
        { name: t('relic.change'), value: 'equip' },
        { name: t('relic.enhance'), value: 'enhance' },
        { name: t('relic.lock'), value: 'lock' },
        { name: t('relic.decompose'), value: 'decompose' },
        { name: t('relic.recommend'), value: 'recommend' },
        { name: t('relic.loadout'), value: 'loadout' },
        { name: t('relic.stats'), value: 'stats' },
      ]);

      if (isMainMenuSignal(action)) return MAIN_MENU_SIGNAL;
      if (action === 'back') return saveData;
      let next: MenuResult = saveData;
      if (action === 'equip')     next = await handleEquipRelic(saveData, pet);
      if (action === 'enhance')   next = await handleEnhanceRelic(saveData, pet);
      if (action === 'lock')      next = await handleLockRelic(saveData);
      if (action === 'decompose') next = await handleDecomposeRelic(saveData, pet);
      if (action === 'recommend') next = await handleRecommendEquip(saveData, pet);
      if (action === 'loadout')   next = await handleLoadoutMenu(saveData, pet);
      if (isMainMenuSignal(next)) return MAIN_MENU_SIGNAL;
      saveData = next;
      if (action === 'stats')     printEquipStats(pet, saveData.inventory);

      const updatedPet = saveData.pets.find(p => p.id === targetPetId);
      if (updatedPet) {
        Object.assign(pet, updatedPet);
      }
    }
  });
}

async function handleLoadoutMenu(saveData: SaveData, pet: Pet): Promise<MenuResult> {
  return withPromptSaveContext(() => saveData, async () => {
    while (true) {
      const loadouts = saveData.equipmentLoadouts || [];
      const petLoadouts = loadouts.filter(l => l.petId === pet.id);
      console.log(chalk.bold.cyan(`\n${t('relic.loadoutTitle')}`));
      console.log(chalk.gray(t('relic.loadoutCurrent', { name: getDisplayUnitName(pet), count: petLoadouts.length })));

      const action = await promptActionMenu(t('common.selectAction'), [
        { name: t('relic.loadoutSave'), value: 'save' },
        ...(petLoadouts.length > 0 ? [{ name: `${t('relic.loadoutApply')}  ${chalk.gray(petLoadouts.length)}`, value: 'apply' }] : []),
        ...(petLoadouts.length > 0 ? [{ name: t('relic.loadoutDelete'), value: 'delete' }] : []),
      ]);

      if (isMainMenuSignal(action)) return MAIN_MENU_SIGNAL;
      if (action === 'back') return saveData;

      if (action === 'save') {
        const { name } = await inquirer.prompt([{
          type: 'input', name: 'name',
          message: t('relic.loadoutName'),
          default: '',
        }]);
        const result = saveLoadout(pet, saveData.inventory, loadouts, name.trim() || undefined);
        console.log(chalk.green(result.message));
        saveData = { ...saveData, equipmentLoadouts: result.newLoadouts };
        continue;
      }

      if (action === 'apply') {
        const { loadoutId } = await inquirer.prompt([{
          type: 'list', name: 'loadoutId', message: t('relic.loadoutChooseApply'),
          choices: [
            ...petLoadouts.map(l => {
              const relicCount = Object.values(l.relics).filter(Boolean).length;
              const lcStr = l.lightConeId ? t('relic.loadoutPlusLc') : '';
              const dateStr = new Date(l.savedAt).toLocaleDateString();
              return { name: `${l.name}  ${chalk.gray(`${t('relic.loadoutRelicCount', { count: relicCount })}${lcStr}  ${dateStr}`)}`, value: l.id };
            }),
            { name: t('common.cancel'), value: 'cancel' },
            mainMenuChoice(),
          ],
        }]);
        if (isMainMenuSignal(loadoutId)) return MAIN_MENU_SIGNAL;
        if (loadoutId === 'cancel') continue;

        const result = applyLoadout(loadoutId, pet, saveData.inventory, saveData.pets, loadouts);
        if (result.success === false) { console.log(chalk.red(result.message)); continue; }

        console.log(chalk.green(result.message));
        if (result.skipped.length > 0) {
          for (const s of result.skipped) {
            console.log(chalk.yellow(t('relic.loadoutSkip', { slot: s.slot === 'lightCone' ? t('equip.lcManage') : t(`slot.${s.slot}`), reason: s.reason })));
          }
        }
        saveData = { ...saveData, pets: saveData.pets.map(p => p.id === pet.id ? result.updatedPet : p) };
        Object.assign(pet, result.updatedPet);
        continue;
      }

      if (action === 'delete') {
        const { loadoutId } = await inquirer.prompt([{
          type: 'list', name: 'loadoutId', message: t('relic.loadoutChooseDelete'),
          choices: [
            ...petLoadouts.map(l => ({ name: l.name, value: l.id })),
            { name: t('common.cancel'), value: 'cancel' },
            mainMenuChoice(),
          ],
        }]);
        if (isMainMenuSignal(loadoutId)) return MAIN_MENU_SIGNAL;
        if (loadoutId === 'cancel') continue;

        const result = deleteLoadout(loadoutId, loadouts);
        if (result.success) {
          console.log(chalk.green(result.message));
          saveData = { ...saveData, equipmentLoadouts: result.newLoadouts };
        }
      }
    }
  });
}
