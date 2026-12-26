/**
 * 战斗菜单工具函数：渲染 / 提示 / 延迟
 */

import type { Pet, ResourceAmounts } from '../../types/game.js';
import type { Combatant, PetBattleSettlement, TeamBattleSettlement } from '../../types/battle.js';
type BattleSettlement = PetBattleSettlement | TeamBattleSettlement;

import inquirer from 'inquirer';
import chalk from 'chalk';
import { TECHNIQUE_LIST } from '../../config/techniques.config.js';
import { isMainMenuSignal, MAIN_MENU_SIGNAL } from '../menuUtils.js';
import {
  printSingleBattleBoard,
  printSettlementBoard,
} from '../battlePresentation/battleBoardPreview.js';
import { t } from '../../i18n/index.js';

export function printBattleHeader(pet: Pet, level: number, enemy: import('../battlePresentation/battleBoardPreview.js').BattlePreviewEnemy) {
  printSingleBattleBoard(pet, level, enemy);
}

export function printSettlement(settlement: BattleSettlement, printDropsSummary: (drops: ResourceAmounts) => void) {
  printSettlementBoard(settlement, printDropsSummary);
}

export { createTurnRenderer } from '../battlePresentation/battleRenderer.js';

export async function pressEnterToContinue() {
  await inquirer.prompt([{ type: 'input', name: '_', message: chalk.gray(t('common.pressEnter')) }]);
}

/**
 * 开战前秘技选择；返回 techniqueId、undefined，或 MAIN_MENU_SIGNAL
 */
export async function promptBattleTechniqueOptional(message?: string) {
  const msg = message ?? t('battle.tech.prompt');
  const techAnswer = await inquirer.prompt([{
    name: 'techniqueId',
    type: 'list',
    message: msg,
    choices: [
      { name: t('battle.tech.none'), value: null },
      ...TECHNIQUE_LIST.map((tech) => ({
        name: `${t(`technique.${tech.id}.name`)} — ${t(`technique.${tech.id}.desc`)}`,
        value: tech.id,
      })),
    ],
    pageSize: 10,
  }]);
  if (isMainMenuSignal(techAnswer.techniqueId)) return MAIN_MENU_SIGNAL;
  return techAnswer.techniqueId || undefined;
}
