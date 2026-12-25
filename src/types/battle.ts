import type { Pet } from './game.js';

export interface BattleModifier {
  stat: string;
  value: number;
  duration: number;
  mode?: string;
}

/** 行动值模块只依赖这些字段，也可用于战斗预览中的轻量单位。 */
export interface TimelineUnit {
  name: string;
  isPlayer: boolean;
  currentHp: number;
  spd: number;
  actionGauge?: number;
  buffs?: BattleModifier[];
  debuffs?: BattleModifier[];
}

export interface Combatant extends TimelineUnit {
  entityId?: string;
  id?: string;
  speciesId?: string;
  rawName?: string;
  element: string;
  maxHp: number;
  maxMp: number;
  currentMp: number;
  atk: number;
  def: number;
  crit: number;
  critDmg: number;
  skills: string[];
  ultimateSkill?: string | null;
  skillLevels: Record<string, number>;
  specialization?: string;
  skillCooldowns: Record<string, number>;
  currentEnergy: number;
  maxEnergy: number;
  turnsTaken: number;
  battlePath: string;
  shield: number;
  isStunned: boolean;
  stunDuration: number;
  buffs: BattleModifier[];
  debuffs: BattleModifier[];
  actionGauge: number;
  isBoss: boolean;
  isSummon?: boolean;
  untargetable?: boolean;
  maxToughness?: number;
  toughness?: number;
  weaknesses?: string[];
  isBroken?: boolean;
  breakJustApplied?: boolean;
  warpEnergyRegenMult?: number;
  aventurineResistAura?: number;
  lightConeEffects?: { type?: string; teamCritRatePct?: number; teamCritDmgFlat?: number }[];
  characterTemplateId?: string | null;
  summonTemplateId?: string;
  passiveEffects?: { damageReduction?: number; normalDmgBonus?: number; critBonus?: number };
  elementDamageBonus?: number;
  bossDamageBonus?: number;
  warpSkillUltMult?: number;
  warpLordFollowMult?: number;
  skillMpRegen?: number;
  awakeningPassive?: string | null;
  breakDmg?: number;
  toughnessEff?: number;
  ignoreDamage?: boolean;
  _envIncomingMult?: number;
  _envDamageTakenMult?: number;
  _skipFollowUpChain?: boolean;
  [key: string]: unknown;
}

export interface SkillResult {
  logs: string[];
  damage: number;
  hadCrit: boolean;
}

export interface SkillEffect {
  value?: number;
  atkBuff?: number;
  spdBuff?: number;
  spdDebuff?: number;
  critBuff?: number;
  enemyDefDebuff?: number;
  burnDmgRate?: number;
  stunChance?: number;
  duration?: number;
  buffDuration?: number;
  stunDuration?: number;
  burnDuration?: number;
  defPenetration?: number;
  aoeFromLord?: boolean;
  hits?: number;
  hitsFromLord?: boolean;
  healPercent?: number;
  bleedChance?: number;
  bleedRatio?: number;
  bleedDuration?: number;
  detonateDots?: boolean;
  detonateMult?: number;
  burnChance?: number;
  [key: string]: unknown;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  type: string;
  element: string | null;
  damageMult: number;
  effect: SkillEffect | null;
  mpCost: number;
  spCost?: number;
  cooldown: number;
  unlockRarity?: string;
  targetSide?: string;
  scriptId?: string;
  [key: string]: unknown;
}

export interface AvailableSkill extends SkillDefinition {
  currentCooldown: number;
}

export type BattleWinner = 'player' | 'enemy' | 'draw';
export type BattleRenderer = (logs: string[]) => void | Promise<void>;

export interface BattleResult {
  winner: BattleWinner;
  logs: string[];
  turns: number;
  battleCtx: BattleContext;
}

export interface TeamBattleResult extends BattleResult {
  playerCombatants: Combatant[];
  enemyFrontline: Combatant[];
  enemyReserve: Combatant[];
  playerSummons: Combatant[];
  enemySummons: Combatant[];
}

export interface BattleEventPayloads {
  follow_up: { ally?: string; target?: string };
  counter: { defender?: string; attacker?: string };
  weakness_break: { attacker?: string; defender?: string; dmg?: number };
  super_break: { attacker?: string; extra?: number };
  freeze: { target?: string };
  imprison: { target?: string };
  action_delay: { target?: string; ratio?: number };
  dot_detonate: { dmg?: number };
  summon_synergy: { name?: string; bonus?: number };
}

export type BattleEventType = keyof BattleEventPayloads;
export type BattleEvent = {
  [K in BattleEventType]: { type: K; payload: BattleEventPayloads[K]; line: string; t: number }
}[BattleEventType];

export interface BattleEventBus {
  emit<K extends BattleEventType>(type: K, payload?: BattleEventPayloads[K]): string;
  getHistory(): BattleEvent[];
}

export interface BattleContext {
  playerSp: number;
  maxPlayerSp: number;
  enemySp: number;
  maxEnemySp: number;
  events: BattleEventBus;
  teamPets?: Pet[];
  _playerCombatants?: Combatant[];
  _playerSummons?: Combatant[] | null;
  _enemyFrontline?: Combatant[];
  _enemySummons?: Combatant[] | null;
  _turbulenceTargets?: Combatant[];
  summonState?: { playerSummons: Combatant[]; enemySummons: Combatant[] };
  partyCritFromGame?: { ratePct: number; critDmgFlat: number };
  jingLord?: { ownerCombatant: Combatant; segments: number };
  trackFictionDamage?: boolean;
  fictionDamageTotal?: number;
  environment?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FollowUpContext {
  playerCombatants?: Combatant[];
  playerSummons?: Combatant[];
  enemyFrontline?: Combatant[];
  enemySummons?: Combatant[];
  skipFollowUp?: boolean;
  battleCtx?: BattleContext | null;
}
