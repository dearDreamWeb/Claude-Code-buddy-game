/**
 * 模拟宇宙 — 显示辅助
 */
import type { SuBlessing, SuCurio, SuNodeType, SuNodeMap } from '../../../types/simUniverse.js';
import type { getRunSummary } from '../../../services/simulatedUniverse/RunService.js';
import type { getCurrentNode } from '../../../config/simulatedUniverse/nodeMap.js';

import chalk from 'chalk';
import { PATH_META, PATH_IDS } from '../../../config/paths.config.js';
import { BLESSING_TIERS } from '../../../config/simulatedUniverse/blessings.js';
import { NODE_META } from '../../../config/simulatedUniverse/nodeMap.js';
import { CURIO_CATEGORY } from '../../../config/simulatedUniverse/curios.js';
import { isResonanceUnlocked, isResonanceEnhanced, getResonance } from '../../../config/simulatedUniverse/resonance.js';

const PATH_COLORS: Record<string, typeof chalk.white> = {
  [PATH_IDS.destruction]: chalk.red,
  [PATH_IDS.hunt]: chalk.cyan,
  [PATH_IDS.erudition]: chalk.yellow,
  [PATH_IDS.harmony]: chalk.green,
  [PATH_IDS.nihility]: chalk.magenta,
  [PATH_IDS.preservation]: chalk.blue,
  [PATH_IDS.abundance]: chalk.greenBright,
  [PATH_IDS.remembrance]: chalk.cyanBright,
};

export function colorPath(pathId = '', text?: string) {
  const fn = PATH_COLORS[pathId] || chalk.white;
  return fn(text || PATH_META[pathId]?.labelZh || pathId);
}

export function colorBlessingTier(tier: string) {
  if (tier === BLESSING_TIERS.CORE) return chalk.hex('#FFD700');
  if (tier === BLESSING_TIERS.RARE) return chalk.hex('#9B59B6');
  return chalk.white;
}

export function formatBlessing(b: SuBlessing) {
  const tierLabel = b.tier === BLESSING_TIERS.CORE ? '核心' : b.tier === BLESSING_TIERS.RARE ? '稀有' : '普通';
  const tierColor = colorBlessingTier(b.tier);
  return `${colorPath(b.path, PATH_META[b.path ?? '']?.labelZh)} ${tierColor(`[${tierLabel}]`)} ${chalk.bold(b.name)} — ${chalk.gray(b.desc)}`;
}

export function formatCurio(c: SuCurio) {
  const labels: Record<string, string> = { resource: '资源', damage: '伤害', survival: '生存', event: '事件', blessing: '祝福' };
  const catLabel = labels[c.category] || '其他';
  return `${chalk.hex('#FFA500')(`[${catLabel}]`)} ${chalk.bold(c.name)} — ${chalk.gray(c.desc)}`;
}

export function formatNodeType(type: SuNodeType) {
  const meta = NODE_META[type];
  return meta ? `${meta.label}` : type;
}

export function printRunStatus(summary: ReturnType<typeof getRunSummary>) {
  const pathLabel = colorPath(summary.chosenPath, PATH_META[summary.chosenPath]?.labelZh);
  const diffLabel = summary.difficultyLabel ? chalk.hex('#FF7F50')(summary.difficultyLabel) : '';
  console.log(chalk.bold.cyan('\n── 模拟宇宙 · 探索中 ──'));
  if (diffLabel) console.log(`难度：${diffLabel}  命途：${pathLabel}`);
  console.log(`命途：${pathLabel}  祝福：${summary.blessingCount}  奇物：${summary.curioCount}  金币：${chalk.yellow(summary.gold)}`);
  console.log(`进度：${summary.progress.done}/${summary.progress.total}  积分：${chalk.hex('#00CED1')(summary.totalSuPoints)}`);
  if (summary.resonanceUnlocked) {
    const reso = getResonance(summary.chosenPath);
    const enhanced = summary.resonanceEnhanced;
    const name = enhanced ? reso.enhanced.name : reso.name;
    console.log(chalk.hex('#FFD700')(`回响已${enhanced ? '构音升级' : '解锁'}：${name}`));
  }
}

export function printNodeMap(nodeMap: SuNodeMap, currentNode: ReturnType<typeof getCurrentNode>) {
  for (const world of nodeMap.worlds) {
    console.log(chalk.bold(`\n${world.name}：`));
    const parts = world.nodes.map((n, i) => {
      const isCurrent = currentNode && currentNode.node.worldIndex === n.worldIndex && currentNode.node.index === n.index;
      const label = formatNodeType(n.type);
      if (n.completed) return chalk.gray(`✓ ${label}`);
      if (isCurrent) return chalk.yellowBright(`▶ ${label}`);
      return chalk.dim(`  ${label}`);
    });
    console.log(parts.join('  →  '));
  }
}

export function printBlessingList(blessings: SuBlessing[]) {
  if (blessings.length === 0) { console.log(chalk.gray('  暂无祝福')); return; }
  for (const b of blessings) console.log(`  ${formatBlessing(b)}`);
}

export function printCurioList(curios: SuCurio[]) {
  if (curios.length === 0) { console.log(chalk.gray('  暂无奇物')); return; }
  for (const c of curios) console.log(`  ${formatCurio(c)}`);
}
