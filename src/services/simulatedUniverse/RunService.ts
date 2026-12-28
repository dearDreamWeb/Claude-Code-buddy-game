/**
 * 模拟宇宙 — Run 生命周期管理
 * 负责创建/推进/结束一次宇宙探索
 */
import { generateNodeMap, getCurrentNode, markNodeCompleted, getProgress } from '../../config/simulatedUniverse/nodeMap.js';
import { aggregateBlessingEffects, countBlessingsByPath, getRandomBlessing } from './BlessingService.js';
import { aggregateCurioEffects } from './CurioService.js';
import { isResonanceUnlocked, isResonanceEnhanced } from '../../config/simulatedUniverse/resonance.js';
import { DEFAULT_DIFFICULTY_ID, getDifficulty } from '../../config/simulatedUniverse/difficulty.js';
import { chance } from '../../utils/random.js';
import { getBlessingById } from '../../config/simulatedUniverse/blessings.js';
import { getCurioById } from '../../config/simulatedUniverse/curios.js';

import type { SuBlessing, SuCurio, SuEffects, SuNodeReward, SuRun, SuRunOptions } from '../../types/simUniverse.js';
import type { TeamCarryState } from '../../types/battle.js';

/**
 * 创建一次新的 run
 * @param {string} chosenPath - 选择的命途
 * @param {Object} curioEffects - 已有奇物效果（用于 extraNode）
 * @param {Object} [opts] - 额外参数
 * @param {string} [opts.difficultyId] - 难度 ID（默认 I）
 */
export function createRun(chosenPath: string, curioEffects: SuEffects = {}, opts: SuRunOptions = {}): SuRun {
  const extraNode = curioEffects.extraNode || 0;
  const nodeMap = generateNodeMap({ extraNodePerWorld: extraNode });
  const difficultyId = opts.difficultyId || DEFAULT_DIFFICULTY_ID;
  return {
    chosenPath,
    difficultyId,
    blessings: [],
    curios: [],
    nodeMap,
    gold: 300,  // run 内金币（用于交易节点）
    totalSuPoints: 0,
    rewardExp: 0,
    rewardItems: [],
    carryState: null,
    eventsSeen: [],
    tempBuffs: {},
    resonanceUsedThisBattle: false,
    mapFragmentApplied: extraNode > 0,
    startedAt: Date.now(),
  };
}

/** 获取 run 的难度配置（兼容旧存档：无 difficultyId 视为 I） */
export function getRunDifficulty(run: Pick<SuRun, 'difficultyId'> | null | undefined) {
  return getDifficulty(run?.difficultyId || DEFAULT_DIFFICULTY_ID);
}

/** 获取 run 当前状态摘要 */
export function getRunSummary(run: SuRun) {
  const progress = getProgress(run.nodeMap);
  const pathCounts = countBlessingsByPath(run.blessings);
  const chosenPathCount = pathCounts[run.chosenPath] || 0;
  const difficulty = getRunDifficulty(run);
  return {
    chosenPath: run.chosenPath,
    difficultyId: difficulty.id,
    difficultyLabel: difficulty.label,
    blessingCount: run.blessings.length,
    curioCount: run.curios.length,
    progress,
    currentNode: getCurrentNode(run.nodeMap),
    gold: run.gold,
    totalSuPoints: run.totalSuPoints,
    resonanceUnlocked: isResonanceUnlocked(chosenPathCount),
    resonanceEnhanced: isResonanceEnhanced(chosenPathCount),
    chosenPathBlessingCount: chosenPathCount,
  };
}

/** 聚合 run 内所有 buff（祝福 + 奇物 + 临时 buff） */
export function aggregateRunBuffs(run: SuRun) {
  const curioEff = aggregateCurioEffects(run.curios);
  const blessingEff = aggregateBlessingEffects(run.blessings, curioEff.blessingAmp || 0);
  // 合并临时 buff
  const temp = run.tempBuffs || {};
  const merged = { ...blessingEff };
  for (const [k, v] of Object.entries(temp)) {
    const previous = merged[k];
    if (typeof v === 'number') merged[k] = (typeof previous === 'number' ? previous : 0) + v;
  }
  return { blessingEffects: merged, curioEffects: curioEff };
}

/** 添加祝福到 run */
export function addBlessing(run: SuRun, blessing: SuBlessing): SuRun {
  blessing = getBlessingById(blessing.id) || blessing;
  if (run.blessings.some(item => item.id === blessing.id)) return run;
  const blessings = [...run.blessings, blessing];
  const doubleChance = aggregateCurioEffects(run.curios).doubleBlessingChance || 0;
  if (doubleChance > 0 && chance(doubleChance)) {
    const extra = getRandomBlessing('path_normal', blessing.path || run.chosenPath, blessings.map(item => item.id));
    if (extra) blessings.push(extra);
  }
  return { ...run, blessings };
}

/** 添加奇物到 run */
export function addCurio(run: SuRun, curio: SuCurio): SuRun {
  curio = getCurioById(curio.id) || curio;
  if (run.curios.some(item => item.id === curio.id)) return run;
  return applyMapFragment({ ...run, curios: [...run.curios, curio] });
}

/** 旧档按当前目录恢复已拥有条目的命途及效果，保留未知条目。 */
export function normalizeRunCatalog(run: SuRun): SuRun {
  const blessings = [...new Map(run.blessings.map(item => [item.id, getBlessingById(item.id) || item])).values()];
  const curios = [...new Map(run.curios.map(item => [item.id, getCurioById(item.id) || item])).values()];
  return applyMapFragment({ ...run, blessings, curios });
}

/** 星图碎片只扩展尚未完成的世界，首领节点保持在最后。 */
export function applyMapFragment(run: SuRun): SuRun {
  if (run.mapFragmentApplied || !aggregateCurioEffects(run.curios).extraNode) return run;
  const worlds = run.nodeMap.worlds.map(world => {
    if (world.nodes.every(node => node.completed)) return world;
    const nodes = [...world.nodes];
    const boss = nodes.findIndex(node => node.type === 'boss' && !node.completed);
    const position = boss >= 0 ? boss : nodes.length;
    nodes.splice(position, 0, { type: 'battle', index: position, worldIndex: world.worldIndex, completed: false });
    return { ...world, nodes: nodes.map((node, index) => ({ ...node, index })) };
  });
  return { ...run, mapFragmentApplied: true, nodeMap: { worlds } };
}

/** 添加临时 buff */
export function addTempBuff(run: SuRun, key: string, value: number): SuRun {
  return { ...run, tempBuffs: { ...run.tempBuffs, [key]: (run.tempBuffs[key] || 0) + value } };
}

/** 增减 run 内金币 */
export function adjustRunGold(run: SuRun, delta: number): SuRun {
  return { ...run, gold: Math.max(0, run.gold + delta) };
}

/** 增加积分 */
export function addSuPoints(run: SuRun, points: number): SuRun {
  return { ...run, totalSuPoints: (run.totalSuPoints || 0) + points };
}

/** 节点奖励暂存在探索记录，完成或结束探索时发放永久奖励。 */
export function recordNodeReward(run: SuRun, reward: SuNodeReward): SuRun {
  return {
    ...adjustRunGold(addSuPoints(run, reward.suPoints), reward.gold),
    rewardExp: (run.rewardExp || 0) + reward.exp,
    rewardItems: [...(run.rewardItems || []), ...reward.items],
  };
}

/** 标记节点完成 */
export function completeNode(run: SuRun, worldIndex: number, nodeIndex: number): SuRun {
  return { ...run, nodeMap: markNodeCompleted(run.nodeMap, worldIndex, nodeIndex) };
}

/** 更新 carry state */
export function updateCarry(run: SuRun, carry: TeamCarryState | null): SuRun {
  return { ...run, carryState: carry, pendingCarryEffects: [] };
}

/** 休整、交易与事件效果在下一场战斗按真实最大生命与能量上限结算。 */
export function addCarryEffect(run: SuRun, effect: NonNullable<SuRun['pendingCarryEffects']>[number]): SuRun {
  return { ...run, pendingCarryEffects: [...(run.pendingCarryEffects || []), effect] };
}
