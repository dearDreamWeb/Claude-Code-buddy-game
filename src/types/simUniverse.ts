import type { TeamCarryState } from './battle.js';
import type { Relic } from './game.js';

export interface SuEffects {
  [key: string]: number | boolean | undefined;
  atkPct?: number;
  teamAtkPct?: number;
  defPct?: number;
  spdPct?: number;
  teamDefPct?: number;
  teamSpdPct?: number;
  teamHpPct?: number;
  critRate?: number;
  critDmg?: number;
  teamCritRate?: number;
  teamCritDmg?: number;
  regenPct?: number;
  allDmg?: number;
  fireDmg?: number;
  lowHpReduce?: number;
  lowHpDmg?: number;
  ultDmgBonus?: number;
  teamUltDmgBonus?: number;
  breakDmgBonus?: number;
  effectHit?: number;
  startShieldPct?: number;
  teamStartEnergy?: number;
  spDiscount?: number;
  skillEnergy?: number;
  spPerTurn?: number;
  teamUltEnergy?: number;
  ultKillEnergy?: number;
  ultLifesteal?: number;
  weakDmg?: number;
  killAdvance?: number;
  dotDmgBonus?: number;
  burnDmgBonus?: number;
  shieldBonus?: number;
  presReduceDmg?: number;
  followUpDmg?: number;
  followUpCritRate?: number;
  followUpCritDmg?: number;
  singleTargetDmg?: number;
  aoeDmg?: number;
  summonAtkPct?: number;
  summonHpPct?: number;
  summonEnergy?: number;
  freezeExtend?: number;
  shieldToAtk?: number;
  dotVuln?: number;
  dotVulnCap?: number;
  healBonus?: number;
  healToShield?: number;
  cleanseChance?: number;
  overhealShield?: number;
  reviveOnce?: boolean;
  reviveHpPct?: number;
  reviveEnergy?: number;
  counterPct?: number;
  extraAtkChance?: number;
  splashOnKill?: number;
  followUpExtraCount?: number;
  ultAoe?: boolean;
  harmonyAdvance?: number;
  bleedOnHit?: number;
  dotDetonate?: number;
  dotStackCap?: number;
  shieldReflect?: number;
  shatterDmg?: number;
  summonFollowUpChance?: number;
  startFreezeChance?: number;
  extraEventChoice?: number;
  goldBonus?: number;
  expBonus?: number;
  staminaPerNode?: number;
  dropQualityUp?: number;
  doubleBlessingChance?: number;
  startEnergy?: number;
  shopDiscount?: number;
  extraNode?: number;
  blessingAmp?: number;
  pathBlessingRate?: number;
  blessingTierUp?: number;
}

export type BlessingTier = 'normal' | 'rare' | 'core';
export interface SuBlessing {
  id: string;
  name: string;
  tier: BlessingTier;
  desc: string;
  effects: SuEffects;
  // Older path-specific event rewards may lack this field.
  path?: string;
}

export interface SuCurio {
  id: string;
  name: string;
  category: string;
  desc: string;
  effects: SuEffects;
}

export type SuNodeType = 'battle' | 'elite' | 'event' | 'rest' | 'trade' | 'boss';
export interface SuNode {
  type: SuNodeType;
  index: number;
  worldIndex: number;
  completed: boolean;
}
export interface SuWorld { name: string; worldIndex: number; nodes: SuNode[] }
export interface SuNodeMap { worlds: SuWorld[] }

export interface SuTradeOffer {
  slots: { kind: 'curio'; item: SuCurio; price: number; sold: boolean }[];
  blessingPrice: number;
  blessingChoices: SuBlessing[];
  blessingSold: boolean;
  healPrice: number;
  healSold: boolean;
}

export interface SuRun extends Record<string, unknown> {
  chosenPath: string;
  difficultyId?: string;
  blessings: SuBlessing[];
  curios: SuCurio[];
  nodeMap: SuNodeMap;
  gold: number;
  totalSuPoints: number;
  rewardExp?: number;
  rewardItems?: Relic[];
  carryState: TeamCarryState | null;
  pendingCarryEffects?: { hpPct?: number; energy?: number }[];
  eventsSeen: string[];
  tempBuffs: Record<string, number>;
  resonanceUsedThisBattle: boolean;
  startedAt: number;
  tradeOffer?: SuTradeOffer;
  mapFragmentApplied?: boolean;
}

export interface SuNodeReward { gold: number; exp: number; suPoints: number; items: Relic[] }
export interface SuRunOptions { difficultyId?: string }
