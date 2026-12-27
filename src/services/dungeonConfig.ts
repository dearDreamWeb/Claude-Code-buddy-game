/**
 * 副本静态配置：分层参数 + 副本定义
 */

import { ELITE_STAMINA_COST, BOSS_STAMINA_COST } from '../config/game.config.js';
import { getMaxDungeonTierForPlayerLevel } from '../config/playerUnlocks.js';
import { t } from '../i18n/index.js';

export interface DungeonTier { enemyMult: number; staminaExtra: number; minLevel: number; desc: string }
export interface DungeonConfig { id: string; name: string; icon: string; description: string; enemyName: string; staminaCost: number; isBoss: boolean; enemySkills: string[]; hasTiers: boolean }

export function getDungeonDisplayText(dungeon: DungeonConfig, field: 'name' | 'description'): string {
  const key = `dungeon.${dungeon.id}.${field}`;
  const translated = t(key);
  return translated === key ? dungeon[field] : translated;
}

export const DUNGEON_TIERS: Record<number, DungeonTier> = {
  1:  { enemyMult: 0.6,  staminaExtra: 0,  minLevel: 1,  desc: '入门  适合 Lv.1-7，掉落以3星为主' },
  2:  { enemyMult: 0.75, staminaExtra: 0,  minLevel: 8,  desc: '初级  适合 Lv.8-14，开始出现4星' },
  3:  { enemyMult: 0.9,  staminaExtra: 2,  minLevel: 15, desc: '普通  适合 Lv.15-21，4星概率提升' },
  4:  { enemyMult: 1.05, staminaExtra: 2,  minLevel: 22, desc: '进阶  适合 Lv.22-29，5星开始出现' },
  5:  { enemyMult: 1.2,  staminaExtra: 4,  minLevel: 30, desc: '中级  适合 Lv.30-41，5星概率明显' },
  6:  { enemyMult: 1.4,  staminaExtra: 4,  minLevel: 42, desc: '困难  适合 Lv.42-54，高质量掉落' },
  7:  { enemyMult: 1.6,  staminaExtra: 6,  minLevel: 55, desc: '精英  适合 Lv.55-69，双倍掉落概率' },
  8:  { enemyMult: 1.85, staminaExtra: 6,  minLevel: 70, desc: '大师  适合 Lv.70-74，顶级掉落' },
  9:  { enemyMult: 2.15, staminaExtra: 8,  minLevel: 75, desc: '宗师  适合 Lv.75-79，极品掉落' },
  10: { enemyMult: 2.5,  staminaExtra: 10, minLevel: 80, desc: '传说  适合 Lv.80，最高掉落上限' },
};

export function getRecommendedDungeonTier(petLevel: number, playerLevel: number): number {
  const suitable = Object.entries(DUNGEON_TIERS).filter(([, tier]) => petLevel >= tier.minLevel);
  return Math.min(Number(suitable.at(-1)?.[0] || 1), getMaxDungeonTierForPlayerLevel(playerLevel));
}

export const DUNGEON_CONFIGS: Record<string, DungeonConfig> = {
  relic_realm: {
    id: 'relic_realm', name: '遗器秘境', icon: '💠',
    staminaCost: ELITE_STAMINA_COST, description: '掉落各星级遗器，适合持续刷词条和套装。',
    enemyName: '遗器守卫', isBoss: false,
    enemySkills: ['basic_attack', 'battle_cry', 'power_strike', 'quick_step'], hasTiers: true,
  },
  lightcone_tower: {
    id: 'lightcone_tower', name: '光锥塔', icon: '🌟',
    staminaCost: BOSS_STAMINA_COST, description: '掉落光锥核心，并有概率直接掉落光锥。',
    enemyName: '共鸣塔主', isBoss: true,
    enemySkills: ['basic_attack', 'light_beam', 'weaken', 'divine_judgment'], hasTiers: true,
  },
  gold_ruins: {
    id: 'gold_ruins', name: '金币矿场', icon: '💰',
    staminaCost: ELITE_STAMINA_COST, description: '专注产出金币，适合日常刷金。',
    enemyName: '金库守卫', isBoss: false,
    enemySkills: ['basic_attack', 'iron_defense', 'battle_cry'], hasTiers: true,
  },
  exp_ruins: {
    id: 'exp_ruins', name: '经验秘境', icon: '📖',
    staminaCost: ELITE_STAMINA_COST, description: '专注产出经验，快速提升宠物等级。',
    enemyName: '知识守护者', isBoss: false,
    enemySkills: ['basic_attack', 'quick_step', 'double_strike'], hasTiers: true,
  },
  skill_ruins: {
    id: 'skill_ruins', name: '技能书副本', icon: '📚',
    staminaCost: ELITE_STAMINA_COST, description: '专注产出技能书，用于技能升级。',
    enemyName: '技能结晶体', isBoss: false,
    enemySkills: ['basic_attack', 'battle_cry', 'weaken'], hasTiers: true,
  },
  material_ruins: {
    id: 'material_ruins', name: '综合材料副本', icon: '🧱',
    staminaCost: ELITE_STAMINA_COST, description: '产出进化材料、突破材料等综合养成资源。',
    enemyName: '资源守备体', isBoss: false,
    enemySkills: ['basic_attack', 'iron_defense', 'battle_cry', 'double_strike'], hasTiers: true,
  },
};
