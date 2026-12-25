/**
 * 属性计算系统
 * 属性增长 = 基础值 × (1 + 等级系数 × 稀有度倍率)
 */

import { RARITY_MULTIPLIER } from '../config/game.config.js';
import type { BattleModifier } from '../types/battle.js';

interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  critDmg: number;
  elementAffinity?: number;
  growth?: number;
}

/** 等级系数（每级增长比例） */
const LEVEL_COEFFICIENT = 0.015;

/**
 * 计算宠物在指定等级下的实际属性值
 * @param {number} baseValue - 基础属性值
 * @param {number} level - 当前等级
 * @param {string} rarity - 稀有度
 * @returns {number}
 */
export function calcStat(baseValue: number, level: number, rarity: string): number {
  const multipliers: Record<string, number> = RARITY_MULTIPLIER;
  const rarityMult = multipliers[rarity] || 1.0;
  return Math.floor(baseValue * (1 + LEVEL_COEFFICIENT * (level - 1) * rarityMult));
}

/**
 * 计算宠物所有属性
 * @param {object} baseStats - 基础属性对象
 * @param {number} level - 当前等级
 * @param {string} rarity - 稀有度
 * @returns {object} 计算后的属性对象
 */
export function calcAllStats(baseStats: BaseStats, level: number, rarity: string) {
  return {
    hp: calcStat(baseStats.hp, level, rarity),
    atk: calcStat(baseStats.atk, level, rarity),
    def: calcStat(baseStats.def, level, rarity),
    spd: calcStat(baseStats.spd, level, rarity),
    crit: Math.min(baseStats.crit + Math.floor(level * 0.05), 75), // 暴击率上限75%
    critDmg: baseStats.critDmg + Math.floor(level * 0.3),          // 暴击伤害随等级微增
    elementAffinity: Math.min((baseStats.elementAffinity ?? 0) + Math.floor(level * 0.1), 100),
    growth: baseStats.growth,
  };
}

/**
 * 应用 buff/debuff 到属性
 * @param {object} stats - 当前属性
 * @param {Array} buffs - buff 列表 [{stat, value, duration}]
 * @returns {object} 应用 buff 后的属性
 */
export function applyBuffs<T extends Record<string, number | undefined>>(stats: T, buffs: BattleModifier[]): T {
  const result: Record<string, number | undefined> = { ...stats };
  for (const buff of buffs) {
    const value = result[buff.stat];
    if (buff.duration > 0 && value !== undefined) {
      result[buff.stat] = Math.floor(value * (1 + buff.value));
    }
  }
  return { ...stats, ...result };
}

/**
 * 计算实际伤害
 * @param {number} atk - 攻击力
 * @param {number} def - 防御力
 * @param {number} damageMult - 技能伤害倍率
 * @param {number} critRate - 暴击率（0-100）
 * @param {number} critDmg - 暴击伤害（100 = 100%）
 * @param {number} elementMult - 元素倍率
 * @param {number} defPenetration - 防御穿透（0-1）
 * @returns {{ damage, isCrit }}
 */
export function calcDamage(atk: number, def: number, damageMult: number, critRate: number, critDmg: number, elementMult = 1.0, defPenetration = 0): { damage: number; isCrit: boolean } {
  const effectiveDef = def * (1 - defPenetration);
  const baseDamage = Math.max(1, atk * damageMult - effectiveDef * 0.5);
  const isCrit = Math.random() * 100 < critRate;
  const critMultiplier = isCrit ? critDmg / 100 : 1.0;
  const damage = Math.floor(baseDamage * critMultiplier * elementMult);
  return { damage: Math.max(1, damage), isCrit };
}
