/**
 * 遗器操作处理器：换装 / 强化 / 锁定 / 分解 / 推荐穿戴
 */

import inquirer from 'inquirer';
import chalk from 'chalk';
import { t } from '../i18n/index.js';
import { getDisplayUnitName } from '../i18n/displayUnits.js';
import { RELIC_SLOTS, getRelicSetName } from '../logic/Equipment.js';
import { enhanceRelic } from '../logic/Equipment.js';
import { getRelicMaxLevel } from '../config/starRailLeveling.js';
import { equipRelic, unequipRelic } from '../logic/EquipManager.js';
import { decomposeRelic, calcEnhanceCost, checkEnhanceCost, recommendEquipment, detectPetRole } from '../services/RelicService.js';
import { MAIN_MENU_SIGNAL, isMainMenuSignal, mainMenuChoice } from '../cli/menuUtils.js';
import { colorStars, fmtRelic, sortRelicChoices, printRelicDetail, printRelicCompare } from './equipUtils.js';
import {
  buildEquipRelicChoices,
  findRelicOccupant,
  getEnhanceableEquippedRelics,
  previewDecomposeReward,
} from './relicHandlersHelpers.js';

import type { SaveData, Pet, RelicSlot } from '../types/game.js';
import type { MenuResult } from '../cli/menuUtils.js';

export async function handleEquipRelic(saveData: SaveData, pet: Pet): Promise<MenuResult> {
  const { slot } = await inquirer.prompt<{ slot: RelicSlot | 'back' | typeof MAIN_MENU_SIGNAL }>([{
    type: 'list', name: 'slot', message: t('relicHandler.chooseSlot'),
    choices: [
      ...RELIC_SLOTS.map(s => {
        const curId = pet.equippedRelics?.[s];
        const cur = curId ? saveData.inventory.relics.find(r => r.id === curId) : null;
        const curStr = cur ? chalk.gray(t('relicHandler.currentSlot', { set: getRelicSetName(cur.setId), level: cur.level })) : chalk.gray(t('relicHandler.emptySlot'));
        return { name: `${t(`slot.${s}`)}${curStr}`, value: s };
      }),
      { name: t('common.back'), value: 'back' },
      mainMenuChoice(),
    ],
  }]);
  if (isMainMenuSignal(slot)) return MAIN_MENU_SIGNAL;
  if (slot === 'back') return saveData;

  const curId = pet.equippedRelics?.[slot];
  const current = curId ? saveData.inventory.relics.find(r => r.id === curId) : null;
  const candidates = sortRelicChoices(
    (saveData.inventory?.relics || []).filter(r => r.slot === slot), curId
  );
  if (!candidates.length) { console.log(chalk.yellow(t('relicHandler.noSlotRelic'))); return saveData; }

  const { relicId } = await inquirer.prompt([{
    type: 'list', name: 'relicId', message: t('relicHandler.chooseRelic'),
    choices: [
      ...buildEquipRelicChoices(candidates, curId, saveData.pets, pet.id),
      { name: t('common.cancel'), value: 'cancel' },
      mainMenuChoice(),
    ],
  }]);
  if (isMainMenuSignal(relicId)) return MAIN_MENU_SIGNAL;
  if (relicId === 'cancel') return saveData;

  const candidate = candidates.find(r => r.id === relicId);
  if (!candidate) return saveData;
  printRelicCompare(current, candidate);

  const occupant = findRelicOccupant(saveData.pets, relicId, pet.id);
  if (occupant) {
    console.log(chalk.yellow(`\n⚠️  ${t('relicHandler.occupiedWarn', { name: getDisplayUnitName(occupant) })}`));
    const { forceEquip } = await inquirer.prompt([{
      type: 'confirm', name: 'forceEquip',
      message: t('relicHandler.forceEquip', { name: getDisplayUnitName(occupant) }),
      default: false,
    }]);
    if (!forceEquip) return saveData;
    const updatedOther = unequipRelic(occupant, candidate.slot).updatedPet ?? occupant;
    const result = equipRelic(pet, relicId, saveData.inventory);
    if (result.success === false) { console.log(chalk.red(result.message)); return saveData; }
    return {
      ...saveData,
      pets: saveData.pets.map(p => {
        if (p.id === pet.id) return result.updatedPet;
        if (p.id === occupant.id) return updatedOther;
        return p;
      }),
    };
  }

  const { confirm } = await inquirer.prompt([{ type:'confirm', name:'confirm', message:t('relicHandler.confirmEquip'), default:true }]);
  if (!confirm) return saveData;

  const result = equipRelic(pet, relicId, saveData.inventory);
  if (result.success === false) { console.log(chalk.red(result.message)); return saveData; }
  return { ...saveData, pets: saveData.pets.map(p => p.id === pet.id ? result.updatedPet : p) };
}

export async function handleEnhanceRelic(saveData: SaveData, pet: Pet): Promise<MenuResult> {
  const equippedRelics = getEnhanceableEquippedRelics(pet, saveData.inventory);
  if (!equippedRelics.length) {
    console.log(chalk.yellow(t('relicHandler.noEnhanceable')));
    return saveData;
  }

  const { relicId } = await inquirer.prompt([{
    type: 'list', name: 'relicId', message: t('relicHandler.chooseEnhance'),
    choices: [
      ...equippedRelics.map(r => ({ name: fmtRelic(r, true), value: r.id })),
      { name: t('common.cancel'), value: 'cancel' },
      mainMenuChoice(),
    ],
  }]);
  if (isMainMenuSignal(relicId)) return MAIN_MENU_SIGNAL;
  if (relicId === 'cancel') return saveData;

  const relic = equippedRelics.find(r => r.id === relicId);
  if (!relic) return saveData;
  const petRole = detectPetRole(pet);
  printRelicDetail(relic, petRole);
  const targets = [];
  for (let lv = Math.floor(relic.level / 3) * 3 + 3; lv <= getRelicMaxLevel(relic.stars); lv += 3) targets.push(lv);
  if (!targets.length) { console.log(chalk.yellow(t('relicHandler.maxLevel'))); return saveData; }

  const resources = saveData.player.resources;
  const dust = resources.relicDust || 0;
  const gold = resources.gold || 0;

  const { targetLevel } = await inquirer.prompt([{
    type: 'list', name: 'targetLevel', message: t('relicHandler.chooseTargetLevel', { level: relic.level }),
    choices: [
      ...targets.map(lv => {
        const cost = calcEnhanceCost(relic, lv);
        const canAfford = dust >= cost.relicDust && gold >= cost.gold;
        const costStr = canAfford
          ? chalk.gray(t('relicHandler.costOk', { dust: cost.relicDust, gold: cost.gold }))
          : chalk.red(t('relicHandler.costNeed', { dust: cost.relicDust, haveDust: dust, gold: cost.gold, haveGold: gold }));
        return { name: `+${lv}  ${costStr}`, value: lv };
      }),
      { name: t('common.cancel'), value: 0 },
      mainMenuChoice(),
    ],
  }]);
  if (isMainMenuSignal(targetLevel)) return MAIN_MENU_SIGNAL;
  if (!targets.includes(targetLevel)) return saveData;

  const { cost, hasEnough } = checkEnhanceCost(relic, targetLevel, resources);
  if (!hasEnough) {
    console.log(chalk.red(t('relicHandler.insufficient', { dust: cost.relicDust, gold: cost.gold })));
    console.log(chalk.gray(t('relicHandler.insufficientHint')));
    return saveData;
  }

  const enhanced = enhanceRelic(relic, targetLevel);
  if (enhanced === relic) return saveData;
  const newResources = { ...resources, relicDust: dust - cost.relicDust, gold: gold - cost.gold };
  console.log(chalk.green(`\n${t('relicHandler.enhanceDone', { from: relic.level, to: enhanced.level })}`));
  console.log(chalk.gray(t('relicHandler.costSpent', { dust: cost.relicDust, gold: cost.gold })));
  printRelicDetail(enhanced);

  return {
    ...saveData,
    player: { ...saveData.player, resources: newResources },
    inventory: { ...saveData.inventory, relics: saveData.inventory.relics.map(r => r.id === relicId ? enhanced : r) },
  };
}

export async function handleLockRelic(saveData: SaveData): Promise<MenuResult> {
  const relics = saveData.inventory?.relics || [];
  if (!relics.length) { console.log(chalk.yellow(t('relicHandler.noRelic'))); return saveData; }

  const { relicId } = await inquirer.prompt([{
    type: 'list', name: 'relicId', message: t('relicHandler.chooseGeneric'),
    choices: [
      ...relics.map(r => ({ name: fmtRelic(r), value: r.id })),
      { name: t('common.cancel'), value: 'cancel' },
      mainMenuChoice(),
    ],
  }]);
  if (isMainMenuSignal(relicId)) return MAIN_MENU_SIGNAL;
  if (relicId === 'cancel') return saveData;

  return {
    ...saveData,
    inventory: {
      ...saveData.inventory,
      relics: saveData.inventory.relics.map(r => r.id === relicId ? { ...r, locked: !r.locked } : r),
    },
  };
}

export async function handleDecomposeRelic(saveData: SaveData, pet: Pet): Promise<MenuResult> {
  const relics = (saveData.inventory?.relics || []).filter(r => {
    if (r.locked) return false;
    return !saveData.pets.some(p => Object.values(p.equippedRelics || {}).includes(r.id));
  });
  if (!relics.length) {
    console.log(chalk.yellow(t('relicHandler.noDecomposeable')));
    return saveData;
  }

  const { relicId } = await inquirer.prompt([{
    type: 'list', name: 'relicId', message: t('relicHandler.chooseDecompose'),
    choices: [
      ...relics.map(r => {
        const { relicDust, gold } = previewDecomposeReward(r);
        return { name: `${fmtRelic(r)}  ${chalk.gray(t('relicHandler.decomposeYield', { dust: relicDust, gold }))}`, value: r.id };
      }),
      { name: t('common.cancel'), value: 'cancel' },
      mainMenuChoice(),
    ],
    pageSize: 12,
  }]);
  if (isMainMenuSignal(relicId)) return MAIN_MENU_SIGNAL;
  if (relicId === 'cancel') return saveData;

  const relic = relics.find(r => r.id === relicId);
  if (!relic) return saveData;
  printRelicDetail(relic);

  const { confirm } = await inquirer.prompt([{
    type: 'confirm', name: 'confirm',
    message: chalk.yellow(t('relicHandler.confirmDecompose')),
    default: false,
  }]);
  if (!confirm) return saveData;

  const result = decomposeRelic(relicId, saveData.inventory, saveData.player.resources, saveData.pets);
  if (result.success === false) { console.log(chalk.red(result.message)); return saveData; }

  console.log(chalk.green(result.message));
  return {
    ...saveData,
    player: { ...saveData.player, resources: result.newResources },
    inventory: { ...saveData.inventory, relics: result.newRelics },
  };
}

export async function handleRecommendEquip(saveData: SaveData, pet: Pet): Promise<MenuResult> {
  const { recommendations, role } = recommendEquipment(pet, saveData.inventory);
  const roleLabel = t(`relicHandler.role.${role}`);
  const otherPetsEquipped = new Set(
    saveData.pets
      .filter(p => p.id !== pet.id)
      .flatMap(p => Object.values(p.equippedRelics || {}).filter(Boolean))
  );

  console.log(chalk.bold.cyan(`\n${t('relicHandler.recommendTitle', { role: roleLabel })}`));
  if (!recommendations.length) { console.log(chalk.gray(t('relicHandler.noRecommend'))); return saveData; }

  const upgrades = recommendations.filter(r => r.isUpgrade);
  if (upgrades.length > 0) {
    console.log(chalk.green(`\n${t('relicHandler.upgradeCount', { count: upgrades.length })}`));
    for (const rec of upgrades) {
      const curId = pet.equippedRelics?.[rec.slot];
      const curRelic = curId ? saveData.inventory.relics.find(r => r.id === curId) : null;
      let note = '';
      if (curRelic?.locked) note = chalk.red(t('relicHandler.noteCurrentLocked'));
      else if (rec.isLocked) note = chalk.red(t('relicHandler.noteCandidateLocked'));
      else if (otherPetsEquipped.has(rec.relic.id)) note = chalk.yellow(t('relicHandler.noteOtherEquipped'));
      console.log(`  ${chalk.cyan(t(`slot.${rec.slot}`))}  ${fmtRelic(rec.relic)}${note}`);
      console.log(chalk.gray(`    ${rec.reason}`));
    }
  } else {
    console.log(chalk.gray(`\n${t('relicHandler.alreadyBest')}`));
    return saveData;
  }

  const applyable = upgrades.filter(rec => {
    const curId = pet.equippedRelics?.[rec.slot];
    const curRelic = curId ? saveData.inventory.relics.find(r => r.id === curId) : null;
    if (curRelic?.locked) return false;
    if (rec.isLocked) return false;
    if (otherPetsEquipped.has(rec.relic.id)) return false;
    return true;
  });

  if (!applyable.length) {
    console.log(chalk.gray(t('relicHandler.allSkipped')));
    return saveData;
  }

  const { confirm } = await inquirer.prompt([{
    type: 'confirm', name: 'confirm',
    message: t('relicHandler.applyRecommend', { count: applyable.length }),
    default: true,
  }]);
  if (!confirm) return saveData;

  let updatedPet = pet;
  for (const rec of applyable) {
    const result = equipRelic(updatedPet, rec.relic.id, saveData.inventory);
    if (result.success) updatedPet = result.updatedPet;
  }

  console.log(chalk.green(t('relicHandler.applyRecommendDone')));
  return { ...saveData, pets: saveData.pets.map(p => p.id === pet.id ? updatedPet : p) };
}
