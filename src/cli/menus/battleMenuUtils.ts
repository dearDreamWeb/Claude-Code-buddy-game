/**
 * 战斗菜单工具函数：渲染 / 提示 / 延迟
 */

import type { Pet, ResourceAmounts } from '../../types/game.js';
import type { Combatant, PetBattleSettlement, TeamBattleSettlement } from '../../types/battle.js';
type BattleSettlement = PetBattleSettlement | TeamBattleSettlement;

import inquirer from 'inquirer';
import chalk from 'chalk';
import { printBattleLog } from '../display.js';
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

export function createTurnRenderer() {
  const lineDelay = 480;
  const phaseDelay = 1500;
  const actionDelay = 950;
  const dramaticDelay = 2600;
  return async (turnLogs: string[]) => {
    for (const line of turnLogs) {
      printBattleLog([line]);
      const trimmedLine = typeof line === 'string' ? line.trimStart() : '';
      if (trimmedLine.includes('── 第') || /^──\s*Turn\s+\d/i.test(trimmedLine) || line === '【回合结束】' || line === '【Round End】' || trimmedLine.startsWith('【战斗结束】') || trimmedLine.startsWith('【Battle End】')) {
        await sleep(phaseDelay);
      } else if (trimmedLine.startsWith('── 行动 #') || /^──\s*Action\s*#/i.test(trimmedLine)) {
        await sleep(phaseDelay);
      } else if (trimmedLine.startsWith('【蓄力】') || trimmedLine.startsWith('【蓄势】') || trimmedLine.startsWith('【技能宣言】') || trimmedLine.startsWith('【Charge】') || trimmedLine.startsWith('【Build-up】') || trimmedLine.startsWith('【Cast】')) {
        await sleep(dramaticDelay);
      } else if (
        trimmedLine.startsWith('【行动值·插队终结技】')
        || trimmedLine.startsWith('【行动值·追击补位】')
        || trimmedLine.startsWith('【行动值·再动补位】')
        || trimmedLine.startsWith('【行动条·插队终结技】')
        || trimmedLine.startsWith('【行动条·追击补位】')
        || trimmedLine.startsWith('【行动条·再动补位】')
        || (trimmedLine.startsWith('【AV·') && trimmedLine.includes('Queue Ult'))
        || (trimmedLine.startsWith('【AV·') && (trimmedLine.includes('Follow-up') || trimmedLine.includes('Re-act')))
        || trimmedLine.startsWith('【终结技激活】')
        || trimmedLine.startsWith('【终结技施放】')
        || trimmedLine.startsWith('【终结技喊话】')
        || trimmedLine.startsWith('【战技喊话】')
        || trimmedLine.startsWith('【秘技喊话】')
        || trimmedLine.startsWith('【战斗胜利】')
        || trimmedLine.startsWith('【击破】')
        || trimmedLine.startsWith('【Break】')
        || trimmedLine.startsWith('【韧性】')
        || trimmedLine.startsWith('【Tgh】')
      ) {
        await sleep(dramaticDelay);
      } else if (trimmedLine.startsWith('【我方行动】') || trimmedLine.startsWith('【敌方行动】') || trimmedLine.startsWith('【先手判定】') || trimmedLine.startsWith('【Initiative】')) {
        await sleep(actionDelay);
      } else {
        await sleep(lineDelay);
      }
    }
  };
}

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

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
