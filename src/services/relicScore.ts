/**
 * 遗器评分系统：按宠物定位对主副词条加权打分
 */

import { getRelicSetName } from '../logic/Equipment.js';
import { t } from '../i18n/index.js';
import type { Relic } from '../types/game.js';

export type PetRole = 'atk' | 'tank' | 'spd' | 'support';

function getMainStatWeights(role: string): Record<string, number> {
  switch (role) {
    case 'atk':     return { atk_flat: 5, atk_pct: 8, crit_rate: 9, crit_dmg: 9, elem_dmg: 7, hp_pct: 2, def_pct: 1, spd: 3 };
    case 'tank':    return { hp_flat: 5, hp_pct: 9, def_flat: 5, def_pct: 9, effect_res: 6, spd: 3, atk_pct: 1 };
    case 'spd':     return { spd: 10, atk_pct: 5, crit_rate: 5, crit_dmg: 5, hp_pct: 2, def_pct: 2 };
    case 'support': return { hp_pct: 6, effect_hit: 9, spd: 7, hp_flat: 3, def_pct: 3, exp_bonus: 6, gold_bonus: 6 };
    default:        return { atk_pct: 6, crit_rate: 6, crit_dmg: 6, hp_pct: 3, def_pct: 2, spd: 3 };
  }
}

function getSubStatWeights(role: string): Record<string, number> {
  switch (role) {
    case 'atk':     return { atk_pct: 6, atk_flat: 3, crit_rate: 8, crit_dmg: 8, elem_dmg: 5, spd: 3, hp_pct: 1, def_pct: 1 };
    case 'tank':    return { hp_pct: 7, hp_flat: 4, def_pct: 7, def_flat: 4, effect_res: 5, spd: 3, atk_pct: 1 };
    case 'spd':     return { spd: 10, atk_pct: 4, crit_rate: 4, crit_dmg: 4, hp_pct: 2, def_pct: 2 };
    case 'support': return { hp_pct: 4, effect_hit: 7, spd: 5, hp_flat: 2, def_pct: 2, exp_bonus: 5, gold_bonus: 5 };
    default:        return { atk_pct: 4, crit_rate: 5, crit_dmg: 5, hp_pct: 2, def_pct: 2, spd: 3 };
  }
}

const TIER_THRESHOLDS = [
  { tier: 'S', min: 80 }, { tier: 'A', min: 55 },
  { tier: 'B', min: 35 }, { tier: 'C', min: 18 }, { tier: 'D', min: 0 },
];

function calcTier(score: number): string {
  return TIER_THRESHOLDS.find(threshold => score >= threshold.min)?.tier || 'D';
}

export function scoreRelicDetailed(relic: Relic, petRole: string) {
  const mainWeights = getMainStatWeights(petRole);
  const subWeights  = getSubStatWeights(petRole);
  const mainScore   = (mainWeights[relic.mainStat.key] || 0) * 4;
  let subScore = 0;
  for (const sub of relic.subStats) {
    subScore += (subWeights[sub.key] || 0) * (sub.rolls || 1) * 1.5;
  }
  subScore = Math.min(40, subScore);
  const levelScore = Math.min(10, (relic.level / 15) * 10);
  const starScore  = (relic.stars - 3) * 5;
  const total = Math.round(mainScore + subScore + levelScore + starScore);
  return {
    score: total,
    tier: calcTier(total),
    breakdown: { main: Math.round(mainScore), sub: Math.round(subScore), level: Math.round(levelScore), star: Math.round(starScore) },
  };
}

export function scoreRelic(relic: Relic, petRole: string): number {
  return scoreRelicDetailed(relic, petRole).score;
}

export function buildRecommendReason(relic: Relic, role: string, improvement: number): string {
  const { tier } = scoreRelicDetailed(relic, role);
  const value = improvement > 0 ? `+${improvement}` : String(improvement);
  const improvementText = improvement === 0 ? t('relicHandler.scoreSame') : t('relicHandler.scoreChange', { value });
  return t('relicHandler.reason', {
    role: t(`relicHandler.role.${role}`),
    set: getRelicSetName(relic.setId),
    stat: t(`stat.${relic.mainStat.key}`),
    tier,
    improvement: improvementText,
  });
}
