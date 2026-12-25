/**
 * 模拟宇宙 — 奇物管理
 */
import { pickRandomCurios, getCurioById } from '../../config/simulatedUniverse/curios.js';

import type { SuCurio, SuEffects } from '../../types/simUniverse.js';

/**
 * 聚合所有奇物效果
 * @param {Array} curios - 当前 run 拥有的奇物列表
 */
export function aggregateCurioEffects(curios: readonly SuCurio[]): SuEffects {
  const agg: SuEffects = {};
  for (const c of curios) {
    if (!c.effects) continue;
    for (const [key, val] of Object.entries(c.effects)) {
      if (typeof val === 'number') {
        const previous = agg[key];
        agg[key] = (typeof previous === 'number' ? previous : 0) + val;
      } else if (typeof val === 'boolean') {
        agg[key] = val;
      }
    }
  }
  return agg;
}

/**
 * 随机获取一个奇物（不与已有重复）
 */
export function rollCurio(ownedIds: readonly string[] = []) {
  const picks = pickRandomCurios(1, ownedIds);
  return picks.length > 0 ? picks[0] : null;
}

/**
 * 为商店生成奇物列表
 */
export function generateShopCurios(count = 3, ownedIds: readonly string[] = []) {
  return pickRandomCurios(count, ownedIds);
}
