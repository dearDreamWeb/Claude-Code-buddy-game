/**
 * 战斗开场 / 结算：星铁式信息分区（CLI 卡片感）
 */

import chalk from 'chalk';
import boxen from 'boxen';
import stringWidth from 'string-width';
import { colorElement, colorPetRarity, printDivider } from '../display.js';
import { calcLevelFromExpForPet } from '../../core/experience.js';
import { getPathForSpecies, getPathLabel } from '../../config/paths.config.js';
import { formatEnemyToughnessBrief } from '../../core/battleToughness.js';
import { t } from '../../i18n/index.js';
import { getDisplayUnitName } from '../../i18n/displayUnits.js';
import { getBattleOutputWidth, wrapBattleOutput } from './battleOutput.js';

import type { Pet, ResourceAmounts } from '../../types/game.js';
import type { Combatant, PetBattleSettlement, TeamBattleSettlement } from '../../types/battle.js';

export type BattlePreviewEnemy = Pick<Combatant, 'name' | 'element'> & Partial<Pick<Combatant, 'level' | 'id' | 'entityId' | 'battlePath' | 'isPlayer' | 'maxToughness' | 'weaknesses' | 'toughness' | 'isBroken'>>;

function unitCardPet(pet: Pet) {
  const { level } = calcLevelFromExpForPet(pet);
  const path = getPathLabel(getPathForSpecies(pet.speciesId));
  const el = colorElement(pet.element);
  return `${chalk.bold(getDisplayUnitName(pet))}  Lv.${level}  ${el}  ${chalk.magenta(path)}  ${colorPetRarity(pet)}`;
}

function unitCardEnemy(enemy: BattlePreviewEnemy) {
  const el = colorElement(enemy.element);
  const path = enemy.battlePath ? chalk.magenta(getPathLabel(enemy.battlePath)) : '';
  const tough = !enemy.isPlayer ? chalk.yellow(formatEnemyToughnessBrief(enemy) || '') : '';
  return `${chalk.bold.red(getDisplayUnitName(enemy))}  Lv.${enemy.level}  ${el}  ${path} ${tough}`.trim();
}

function battleCard(text: string, title: string, borderColor: 'cyan' | 'red' | 'yellow') {
  const limit = getBattleOutputWidth();
  if (limit < 8) return wrapBattleOutput(text, limit);
  // Padding and borders consume four columns. An explicit width also prevents
  // boxen from filling the last terminal column when its width estimate differs.
  const wrapped = wrapBattleOutput(text, limit - 4);
  const naturalWidth = Math.max(stringWidth(title), ...wrapped.split('\n').map(line => stringWidth(line))) + 4;
  return boxen(wrapped, {
    width: Math.min(limit, naturalWidth), padding: { top: 1, bottom: 1, left: 1, right: 1 }, borderColor, borderStyle: 'round',
    title, titleAlignment: 'center',
  });
}

export function printSingleBattleBoard(pet: Pet, level: number, enemy: BattlePreviewEnemy) {
  console.log(chalk.bold.cyan(`\n${t('battle.board.start')}`));
  const ally = battleCard(
    `${chalk.bold.cyan(t('battle.board.side.ally'))}\n${unitCardPet(pet)}`,
    t('battle.board.side.ally'), 'cyan',
  );
  const foe = battleCard(
    `${chalk.bold.red(t('battle.board.side.enemy'))}\n${unitCardEnemy(enemy)}`,
    t('battle.board.side.enemy'), 'red',
  );
  console.log(ally);
  console.log(foe);
  printDivider();
}

export function printTeamBattleBoard(teamPets: Pet[], enemies: BattlePreviewEnemy[]) {
  console.log(chalk.bold.cyan(`\n${t('battle.board.start')}`));
  const allyLines = teamPets.map((p, i) => `  #${i + 1} ${unitCardPet(p)}`).join('\n');
  const foeLines = enemies.map((e, i) => `  #${i + 1} ${unitCardEnemy(e)}`).join('\n');
  const ally = battleCard(
    `${chalk.bold.cyan(t('battle.board.allySquad'))}\n${allyLines}`,
    t('battle.board.side.ally'), 'cyan',
  );
  const foe = battleCard(
    `${chalk.bold.red(t('battle.board.enemyFormation'))}\n${foeLines}`,
    t('battle.board.side.enemy'), 'red',
  );
  console.log(ally);
  console.log(foe);
  printDivider();
}

export function printSettlementBoard(settlement: PetBattleSettlement | TeamBattleSettlement, printDropsSummary: (drops: ResourceAmounts) => void) {
  console.log(chalk.bold.cyan(`\n${t('battle.board.settle')}`));
  if (settlement.expGained <= 0 && Object.keys(settlement.drops || {}).length === 0) {
    console.log(chalk.gray(t('battle.board.noReward')));
    return;
  }
  const expBox = battleCard(
    `${chalk.yellow(t('battle.ui.exp'))}  +${settlement.expGained}`,
    t('battle.board.charTitle'), 'yellow',
  );
  console.log(expBox);
  printDropsSummary(settlement.drops);
}

export function printTeamSettlementBoard(settlement: TeamBattleSettlement, printDropsSummary: (drops: ResourceAmounts) => void) {
  console.log(chalk.bold.cyan(`\n${t('battle.board.settle')}`));
  if (settlement.expGained <= 0 && Object.keys(settlement.drops || {}).length === 0) {
    console.log(chalk.gray(t('battle.board.noReward')));
    return;
  }
  const petLines = (settlement.petResults || [])
    .map(pr => {
      const tag = pr.leveledUp ? chalk.green(t('battle.board.levelUpTag')) : '';
      return `  ${getDisplayUnitName(pr.updatedPet)}  ${t('battle.ui.exp')} +${pr.expGained}${tag}`;
    })
    .join('\n');
  const expBox = battleCard(
    `${chalk.yellow(t('battle.board.squadExp'))} +${settlement.expGained}\n${petLines}`,
    t('battle.board.charTitle'), 'yellow',
  );
  console.log(expBox);
  printDropsSummary(settlement.drops);
}
