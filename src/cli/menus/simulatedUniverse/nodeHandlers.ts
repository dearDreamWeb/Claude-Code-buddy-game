/**
 * 模拟宇宙 — 节点处理器
 * 每种节点类型的具体逻辑
 */
import type { SuRun } from '../../../types/simUniverse.js';
import type { EventReward } from '../../../config/simulatedUniverse/events.js';

import chalk from 'chalk';
import { promptActionMenu, isMainMenuSignal, MAIN_MENU_SIGNAL } from '../../menuUtils.js';
import { pickRandomEvent } from '../../../config/simulatedUniverse/events.js';
import { generateBlessingChoices, getRandomBlessing } from '../../../services/simulatedUniverse/BlessingService.js';
import { rollCurio } from '../../../services/simulatedUniverse/CurioService.js';
import { addBlessing, addCurio, adjustRunGold, addTempBuff, addCarryEffect, aggregateRunBuffs } from '../../../services/simulatedUniverse/RunService.js';
import { promptBlessingPick } from './blessingPicker.js';
import { formatBlessing } from './displayHelpers.js';
import { handleTradeNodeLoop } from './tradeNodeHandler.js';
import { chance } from '../../../utils/random.js';
import { t } from '../../../i18n/index.js';

/**
 * 处理事件节点
 */
export async function handleEventNode(run: SuRun) {
  const evt = pickRandomEvent(run.eventsSeen);

  console.log(chalk.bold.hex('#FFD700')(`\n── 事件：${evt.name} ──`));
  console.log(chalk.white(evt.desc));

  const choices = evt.choices.map((c, i) => {
    const costStr = c.cost ? chalk.red(` [${formatCost(c.cost)}]`) : '';
    const disabled = (c.cost?.gold || 0) > run.gold ? t('su.event.goldShort') : false;
    return { name: `${c.label}${costStr}`, value: i, disabled };
  });
  if (aggregateRunBuffs(run).curioEffects.extraEventChoice) choices.push({ name: t('su.effect.compassReward'), value: -2, disabled: false });
  if (choices.every(choice => choice.disabled)) choices.push({ name: t('su.event.skip'), value: -1, disabled: false });

  const pick = await promptActionMenu('做出选择', choices, { includeBack: false });
  if (isMainMenuSignal(pick) || pick === 'back') return { run, signal: MAIN_MENU_SIGNAL };
  if (pick === -1) return { run: { ...run, eventsSeen: [...run.eventsSeen, evt.id] } };
  if (pick === -2 && aggregateRunBuffs(run).curioEffects.extraEventChoice) {
    console.log(chalk.green(t('su.effect.compassReward')));
    return { run: adjustRunGold({ ...run, eventsSeen: [...run.eventsSeen, evt.id] }, 50) };
  }

  const choice = evt.choices[pick];
  if (!choice || (choice.cost?.gold || 0) > run.gold) return { run, signal: MAIN_MENU_SIGNAL };
  run = { ...run, eventsSeen: [...run.eventsSeen, evt.id] };
  console.log(chalk.cyan(`\n${choice.text}`));

  // 扣除代价
  if (choice.cost) {
    if (choice.cost.gold) run = adjustRunGold(run, -choice.cost.gold);
    if (choice.cost.hpPct) run = addCarryEffect(run, { hpPct: -choice.cost.hpPct });
  }

  // 发放奖励
  run = applyEventReward(run, choice.reward);
  return { run };
}

/**
 * 处理休整节点
 */
export async function handleRestNode(run: SuRun) {
  console.log(chalk.bold.greenBright('\n── 休整站 ──'));
  console.log(chalk.gray('在这里恢复体力、强化祝福或调整策略。'));

  const choices = [
    { name: '恢复（全队 HP 恢复 50%）', value: 'heal' },
    { name: '获取祝福', value: 'blessing' },
    { name: '查看当前祝福', value: 'view_blessings' },
    { name: '查看当前奇物', value: 'view_curios' },
  ];

  while (true) {
    const pick = await promptActionMenu('选择操作', choices, { includeBack: false });
    if (isMainMenuSignal(pick) || pick === 'back') return { run, signal: MAIN_MENU_SIGNAL };

    if (pick === 'heal') {
      console.log(chalk.green('全队 HP 已恢复 50%！'));
      return { run: addCarryEffect(run, { hpPct: 0.5 }) };
    }
    if (pick === 'blessing') {
      const ownedIds = run.blessings.map(b => b.id);
      const bChoices = generateBlessingChoices(run.chosenPath, ownedIds, aggregateRunBuffs(run).curioEffects, { difficultyId: run.difficultyId });
      const { blessing, signal } = await promptBlessingPick(bChoices);
      if (signal) return { run, signal };
      if (blessing) {
        run = addBlessing(run, blessing);
        console.log(chalk.green(`获得祝福：${blessing.name}`));
      }
      return { run };
    }
    if (pick === 'view_blessings') {
      const { printBlessingList } = await import('./displayHelpers.js');
      printBlessingList(run.blessings);
    } else if (pick === 'view_curios') {
      const { printCurioList } = await import('./displayHelpers.js');
      printCurioList(run.curios);
    }
  }
}

/**
 * 处理交易节点（连续购买直至离开）
 */
export async function handleTradeNode(run: SuRun, checkpoint: (run: SuRun) => Promise<void>) {
  return handleTradeNodeLoop(run, checkpoint);
}

function formatCost(cost: { gold?: number; hpPct?: number }) {
  const parts = [];
  if (cost.gold) parts.push(`${cost.gold}金`);
  if (cost.hpPct) parts.push(`${Math.round(cost.hpPct * 100)}% HP`);
  return parts.join(', ');
}

function applyEventReward(run: SuRun, reward: EventReward | null) {
  if (!reward) return run;
  if (reward.gold) run = adjustRunGold(run, reward.gold);
  if (reward.energy) run = addCarryEffect(run, { energy: reward.energy });
  if (reward.blessing) {
    const ownedIds = run.blessings.map(b => b.id);
    const b = getRandomBlessing(reward.blessing, run.chosenPath, ownedIds);
    if (b) { run = addBlessing(run, b); console.log(chalk.green(`获得祝福：${b.name}`)); }
  }
  if (reward.curio === 'random') {
    const c = rollCurio(run.curios.map(x => x.id));
    if (c) { run = addCurio(run, c); console.log(chalk.green(`获得奇物：${c.name}`)); }
  }
  if (reward.tempBuff) {
    for (const [k, v] of Object.entries(reward.tempBuff)) {
      if (k !== 'duration' && typeof v === 'number') run = addTempBuff(run, k, v);
    }
    console.log(chalk.green('获得临时强化！'));
  }
  if (reward.gamble) {
    const won = chance(reward.gamble.winRate);
    if (won) {
      console.log(chalk.hex('#FFD700')('赢了！'));
      run = applyEventReward(run, reward.gamble.win);
    } else {
      console.log(chalk.red('输了。'));
    }
  }
  return run;
}
