/**
 * 跃迁抽卡核心：保底、星级、UP/歪池（纯函数 + RNG 注入）
 */

import { createLightCone } from '../logic/Equipment.js';
import { LC_TEMPLATES } from '../logic/Equipment.js';
import {
  LIMITED_CHAR_BANNERS,
  LIMITED_LC_BANNERS,
  POOLABLE_PETS,
  THREE_STAR_LC_IDS,
  FOUR_STAR_LC_IDS,
  FIVE_STAR_STANDARD_LC_IDS,
  pickRandom,
} from '../config/warp/warpCatalog.js';

import type { WarpPoolType, WarpPitySnapshot, WarpReward, WarpSimulation, WarpTier } from '../types/game.js';

type RandomSource = () => number;
type RewardChoice = { kind: 'pet'; speciesId: string } | { kind: 'lc'; templateId: string };
interface PullContext {
  poolType: WarpPoolType;
  bannerCharId?: string;
  bannerLcId?: string;
  warpState?: WarpPitySnapshot | null;
  rng?: RandomSource;
}

function pickRequired<T>(rng: RandomSource, pool: readonly T[]): T {
  const item = pickRandom(rng, pool);
  if (item == null) throw new Error('Empty warp reward pool');
  return item;
}

const BASE_P5 = 0.006;
const BASE_P4 = 0.051;

function rollTier(pity5: number, pity4: number, limit5: number, rng: RandomSource): WarpTier {
  if (pity5 >= limit5) return 5;
  if (pity4 >= 10) {
    const p5 = BASE_P5 / (BASE_P4 + BASE_P5);
    return rng() < p5 ? 5 : 4;
  }
  const r = rng();
  if (r < BASE_P5) return 5;
  if (r < BASE_P5 + BASE_P4) return 4;
  return 3;
}

function randomPersonality(rng: RandomSource): string {
  const list = ['clingy', 'lively', 'calm', 'brave'];
  return list[Math.floor(rng() * list.length)];
}

function pickOff5CharSpecies(upSpeciesId: string, rng: RandomSource): string {
  const others = LIMITED_CHAR_BANNERS.filter(b => b.speciesId !== upSpeciesId).map(b => b.speciesId);
  const mythicPets = POOLABLE_PETS.filter(p => p.tier >= 5).map(p => p.speciesId);
  const pool = [...others, ...mythicPets];
  return pickRandom(rng, pool) || others[0];
}

function pickOff5Lc(upTemplateId: string, rng: RandomSource): string {
  const others = FIVE_STAR_STANDARD_LC_IDS.filter(id => id !== upTemplateId);
  const pool = others.length ? others : FIVE_STAR_STANDARD_LC_IDS;
  return pickRequired(rng, pool);
}

function standardRoll5(rng: RandomSource): RewardChoice {
  const r = rng();
  if (r < 0.35) {
    const pet = pickRandom(rng, POOLABLE_PETS.filter(p => p.tier >= 5));
    return pet ? { kind: 'pet', speciesId: pet.speciesId } : { kind: 'lc', templateId: pickRequired(rng, FIVE_STAR_STANDARD_LC_IDS) };
  }
  if (r < 0.65) {
    return { kind: 'lc', templateId: pickRequired(rng, FIVE_STAR_STANDARD_LC_IDS) };
  }
  const b = pickRequired(rng, LIMITED_CHAR_BANNERS);
  return { kind: 'pet', speciesId: b.speciesId };
}

function standardRoll4(rng: RandomSource): RewardChoice {
  if (rng() < 0.55) {
    const pet = pickRandom(rng, POOLABLE_PETS.filter(p => p.tier === 4));
    return pet ? { kind: 'pet', speciesId: pet.speciesId } : { kind: 'lc', templateId: pickRequired(rng, FOUR_STAR_LC_IDS) };
  }
  return { kind: 'lc', templateId: pickRequired(rng, FOUR_STAR_LC_IDS) };
}

function beginnerRoll5(rng: RandomSource): RewardChoice {
  return standardRoll5(rng);
}

/**
 * @returns {{ tier: number, reward: object, nextPity5: number, nextPity4: number, guaranteeNext: boolean }}
 */
export function simulatePull(ctx: PullContext): WarpSimulation {
  const {
    poolType,
    bannerCharId,
    bannerLcId,
    warpState,
    rng = Math.random,
  } = ctx;

  const st = warpState || {};
  let pity5 = st.pity5 || 0;
  let pity4 = st.pity4 || 0;
  let guaranteeNextFlag = Boolean(st.guaranteeNext);

  pity5 += 1;
  pity4 += 1;

  let limit5 = 90;
  if (poolType === 'limited_lc') limit5 = 80;
  if (poolType === 'beginner') limit5 = 50;

  const tier = rollTier(pity5, pity4, limit5, rng);

  let nextPity5 = pity5;
  let nextPity4 = pity4;
  if (tier === 5) {
    nextPity5 = 0;
    nextPity4 = 0;
  } else if (tier >= 4) {
    nextPity4 = 0;
  }

  let reward: WarpReward;

  if (tier === 3) {
    const tid = pickRequired(rng, THREE_STAR_LC_IDS);
    reward = { kind: 'lc', templateId: tid, lc: createLightCone(tid, 1) };
  } else if (poolType === 'standard' || poolType === 'beginner') {
    if (tier === 5) {
      const sub = poolType === 'beginner' ? beginnerRoll5(rng) : standardRoll5(rng);
      reward = sub.kind === 'lc'
        ? { kind: 'lc', templateId: sub.templateId, lc: createLightCone(sub.templateId, 1) }
        : { kind: 'pet', speciesId: sub.speciesId, personality: randomPersonality(rng) };
    } else {
      const sub = standardRoll4(rng);
      reward = sub.kind === 'lc'
        ? { kind: 'lc', templateId: sub.templateId, lc: createLightCone(sub.templateId, 1) }
        : { kind: 'pet', speciesId: sub.speciesId, personality: randomPersonality(rng) };
    }
  } else if (poolType === 'limited_char') {
    const banner = LIMITED_CHAR_BANNERS.find(b => b.id === bannerCharId) || LIMITED_CHAR_BANNERS[0];
    if (tier === 5) {
      let speciesId = banner.speciesId;
      if (guaranteeNextFlag) {
        speciesId = banner.speciesId;
        guaranteeNextFlag = false;
      } else if (rng() < 0.5) {
        speciesId = banner.speciesId;
      } else {
        speciesId = pickOff5CharSpecies(banner.speciesId, rng);
        guaranteeNextFlag = speciesId !== banner.speciesId;
      }
      reward = { kind: 'pet', speciesId, personality: randomPersonality(rng) };
    } else {
      const sub = standardRoll4(rng);
      reward = sub.kind === 'lc'
        ? { kind: 'lc', templateId: sub.templateId, lc: createLightCone(sub.templateId, 1) }
        : { kind: 'pet', speciesId: sub.speciesId, personality: randomPersonality(rng) };
    }
  } else if (poolType === 'limited_lc') {
    const banner = LIMITED_LC_BANNERS.find(b => b.id === bannerLcId) || LIMITED_LC_BANNERS[0];
    if (tier === 5) {
      let templateId = banner.templateId;
      if (guaranteeNextFlag) {
        templateId = banner.templateId;
        guaranteeNextFlag = false;
      } else if (rng() < 0.75) {
        templateId = banner.templateId;
      } else {
        templateId = pickOff5Lc(banner.templateId, rng);
        guaranteeNextFlag = templateId !== banner.templateId;
      }
      reward = { kind: 'lc', templateId, lc: createLightCone(templateId, 1) };
    } else {
      const sub = standardRoll4(rng);
      reward = sub.kind === 'lc'
        ? { kind: 'lc', templateId: sub.templateId, lc: createLightCone(sub.templateId, 1) }
        : { kind: 'pet', speciesId: sub.speciesId, personality: randomPersonality(rng) };
    }
  } else {
    reward = { kind: 'lc', templateId: THREE_STAR_LC_IDS[0], lc: createLightCone(THREE_STAR_LC_IDS[0], 1) };
  }

  return {
    tier,
    reward,
    nextPity5,
    nextPity4,
    guaranteeNext: guaranteeNextFlag,
  };
}

export function describeLcName(templateId: string): string {
  return LC_TEMPLATES[templateId]?.name || templateId;
}
