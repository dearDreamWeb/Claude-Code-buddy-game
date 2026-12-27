/**
 * 副本菜单工具：结算展示 / 存档合并 / 输入工具 / 推荐路径
 */

import type { Resources, Inventory, InventoryRewards, SaveData, Pet, ResourceAmounts } from '../../types/game.js';
import type { DungeonConfig } from '../../services/dungeonConfig.js';
import type { PetBattleSettlement, TeamBattleSettlement } from '../../types/battle.js';
type BattleSettlement = PetBattleSettlement | TeamBattleSettlement;
type ChallengeResult = { settlement: BattleSettlement & { extraRewards?: Partial<InventoryRewards> }; enemy: import('../../types/battle.js').BattleEnemy; battleResult: import('../../types/battle.js').BattleResult; newInventory?: Inventory; updatedChallengeRecords: SaveData['challengeRecords'] };

import inquirer from 'inquirer';
import chalk from 'chalk';
import { printLevelUp } from '../display.js';
import { recordMonsterEncounter } from '../../services/CollectionService.js';
import { RELIC_SETS, SLOT_NAMES, STAT_NAMES, getLCPassiveDesc } from '../../logic/Equipment.js';
import { colorStars } from '../../ui/EquipmentMenu.js';
import { t } from '../../i18n/index.js';
import { getDungeonDisplayText } from '../../services/dungeonConfig.js';
import { getDisplayUnitName } from '../../i18n/displayUnits.js';

export async function pressEnterToContinue() {
  await inquirer.prompt([{ type: 'input', name: '_', message: chalk.gray(t('common.pressEnter')) }]);
}

export async function promptFloorNumber(message: string, min: number, max: number, initial: number) {
  const { value } = await inquirer.prompt([{
    type: 'input', name: 'value', message,
    default: String(initial),
    validate(input) {
      const num = Number(input);
      if (!Number.isInteger(num)) return t('dungeon.errInt');
      if (num < min || num > max) return t('dungeon.errFloor', { min, max });
      return true;
    },
  }]);
  const num = Number(value);
  return Number.isInteger(num) ? num : null;
}

export function mergeResourceDrops(resources: Record<string, unknown> | null | undefined): ResourceAmounts {
  return Object.fromEntries(
    Object.entries(resources || {}).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0)
  );
}

export function mergeInventoryWithRewards(inventory: Inventory | null | undefined, rewards: Partial<InventoryRewards> = {}, resultInventory: Inventory | null = null) {
  const baseInventory = resultInventory || inventory || { relics: [], lightCones: [] };
  const relicMap = new Map((baseInventory.relics || []).map(item => [item.id, item]));
  const lightConeMap = new Map((baseInventory.lightCones || []).map(item => [item.id, item]));
  for (const relic of rewards.relics || []) { if (relic?.id) relicMap.set(relic.id, relic); }
  for (const lc of rewards.lightCones || []) { if (lc?.id) lightConeMap.set(lc.id, lc); }
  return { relics: [...relicMap.values()], lightCones: [...lightConeMap.values()] };
}

export function applyChallengeResult(saveData: SaveData, pet: Pet, result: ChallengeResult) {
  const petMap = result.settlement.updatedPets?.length
    ? new Map(result.settlement.updatedPets.map(p => [p.id, p]))
    : null;
  return {
    ...saveData,
    pets: petMap
      ? saveData.pets.map(item => petMap.get(item.id) || item)
      : saveData.pets.map(item => item.id === pet.id ? (result.settlement.updatedPet ?? item) : item),
    player: { ...saveData.player, resources: result.settlement.newResources },
    inventory: mergeInventoryWithRewards(saveData.inventory, result.settlement?.extraRewards, result.newInventory),
    challengeRecords: result.updatedChallengeRecords,
    monsterDex: recordMonsterEncounter(saveData.monsterDex || {}, result.enemy, result.battleResult.winner === 'player'),
  };
}

export function printExtraInventoryPreview(rewards: Partial<InventoryRewards>) {
  const relics = rewards?.relics || [];
  const lightCones = rewards?.lightCones || [];
  if (relics.length > 0) {
    console.log(chalk.bold(`\n${t('dungeon.extraRelics')}`));
    for (const relic of relics) {
      console.log(`  · ${colorStars(relic.stars)} ${RELIC_SETS[relic.setId]?.name || relic.setId} · ${SLOT_NAMES[relic.slot]} · ${STAT_NAMES[relic.mainStat.key] || relic.mainStat.key}`);
    }
  }
  if (lightCones.length > 0) {
    console.log(chalk.bold(`\n${t('dungeon.extraLC')}`));
    for (const lc of lightCones) {
      console.log(`  · ${colorStars(lc.stars)} ${lc.name}  ${chalk.gray(getLCPassiveDesc(lc))}`);
    }
  }
}

export function printDungeonSettlement(dungeon: DungeonConfig, tier: number, settlement: BattleSettlement & { extraRewards: InventoryRewards }, printDropsSummary: (drops: ResourceAmounts) => void) {
  console.log(chalk.bold(`\n${t('dungeon.settle', { dname: getDungeonDisplayText(dungeon, 'name'), tier })}`));
  if (
    settlement.expGained <= 0 &&
    Object.keys(settlement.drops || {}).length === 0 &&
    Object.keys(settlement.extraRewards.resources || {}).length === 0 &&
    (settlement.extraRewards.relics || []).length === 0 &&
    (settlement.extraRewards.lightCones || []).length === 0
  ) { console.log(chalk.gray(t('bossUi.noLoot'))); return; }

  if (settlement.petResults?.length) {
    console.log(t('bossUi.squadExpPre') + chalk.yellow('+' + settlement.expGained));
    for (const pr of settlement.petResults) {
      console.log(t('bossUi.petExpPre', { name: getDisplayUnitName(pr.updatedPet) }) + chalk.yellow('+' + pr.expGained));
    }
  } else {
    console.log(t('bossUi.expSoloPre') + chalk.yellow('+' + settlement.expGained));
  }
  if (settlement.extraRewards.expMultiplier != null && settlement.extraRewards.expMultiplier > 1) {
    console.log(`  ${chalk.cyan(t('dungeon.expMult'))} ×${chalk.cyan(settlement.extraRewards.expMultiplier.toFixed(2))}`);
  }
  printDropsSummary({ ...settlement.drops, ...mergeResourceDrops(settlement.extraRewards.resources) });

  if ((settlement.extraRewards.relics || []).length > 0) {
    console.log(chalk.bold(`\n${t('dungeon.newRelicDrops')}`));
    for (const relic of settlement.extraRewards.relics) {
      console.log(`  · ${colorStars(relic.stars)} ${RELIC_SETS[relic.setId]?.name || relic.setId} · ${SLOT_NAMES[relic.slot]} · ${STAT_NAMES[relic.mainStat.key] || relic.mainStat.key}`);
    }
  }
  if ((settlement.extraRewards.lightCones || []).length > 0) {
    console.log(chalk.bold(`\n${t('dungeon.newLCDrops')}`));
    for (const lc of settlement.extraRewards.lightCones) {
      console.log(`  · ${colorStars(lc.stars)} ${lc.name}  ${chalk.gray(getLCPassiveDesc(lc))}`);
    }
  }
}

export function printChallengeSettlement({ title, settlement, extraResources = {}, extraNote = '' }: { title: string; settlement: BattleSettlement; extraResources?: Partial<InventoryRewards>; extraNote?: string }, printDropsSummary: (drops: ResourceAmounts) => void) {
  console.log(chalk.bold(`\n${t('dungeon.challengeSettle', { title })}`));
  if (
    settlement.expGained <= 0 &&
    Object.keys(settlement.drops || {}).length === 0 &&
    Object.keys(extraResources?.resources || extraResources || {}).length === 0 &&
    (extraResources?.relics || []).length === 0 &&
    (extraResources?.lightCones || []).length === 0
  ) { console.log(chalk.gray(t('bossUi.noLoot'))); return; }

  if (settlement.petResults?.length) {
    console.log(t('bossUi.squadExpPre') + chalk.yellow('+' + settlement.expGained));
    for (const pr of settlement.petResults) {
      console.log(t('bossUi.petExpPre', { name: getDisplayUnitName(pr.updatedPet) }) + chalk.yellow('+' + pr.expGained));
    }
  } else {
    console.log(t('bossUi.expSoloPre') + chalk.yellow('+' + settlement.expGained));
  }
  printDropsSummary({ ...settlement.drops, ...mergeResourceDrops(extraResources?.resources || extraResources) });
  printExtraInventoryPreview(extraResources);
  if (extraNote) console.log(`\n${extraNote}`);
}

const GUIDE_TIP_KEYS = {
  early: ['dungeon.tip.early.0', 'dungeon.tip.early.1', 'dungeon.tip.early.2', 'dungeon.tip.early.3'],
  mid: ['dungeon.tip.mid.0', 'dungeon.tip.mid.1', 'dungeon.tip.mid.2', 'dungeon.tip.mid.3'],
  late: ['dungeon.tip.late.0', 'dungeon.tip.late.1', 'dungeon.tip.late.2', 'dungeon.tip.late.3'],
  end: ['dungeon.tip.end.0', 'dungeon.tip.end.1', 'dungeon.tip.end.2', 'dungeon.tip.end.3', 'dungeon.tip.end.4'],
};

export function printProgressGuide(petLevel: number) {
  console.log(chalk.bold.cyan(`\n${t('dungeon.guideTitle')}`));
  let stageKey;
  let tipKeys;
  if (petLevel < 15) {
    stageKey = 'dungeon.stage.early';
    tipKeys = GUIDE_TIP_KEYS.early;
  } else if (petLevel < 30) {
    stageKey = 'dungeon.stage.mid';
    tipKeys = GUIDE_TIP_KEYS.mid;
  } else if (petLevel < 70) {
    stageKey = 'dungeon.stage.late';
    tipKeys = GUIDE_TIP_KEYS.late;
  } else {
    stageKey = 'dungeon.stage.end';
    tipKeys = GUIDE_TIP_KEYS.end;
  }
  console.log(chalk.yellow(t('dungeon.currentStage', { stage: t(stageKey) })));
  for (const k of tipKeys) console.log(chalk.gray(`  · ${t(k)}`));
  console.log();
}

export function handleSettlementLevelUp(pet: Pet, settlement: BattleSettlement, printLevelUpFn: (name: string, oldLevel: number, newLevel: number) => void) {
  if (settlement.leveledUp) {
    printLevelUpFn(pet.name, settlement.oldLevel, settlement.newLevel);
  }
}
