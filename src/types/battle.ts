import type { BaseStats, Inventory, LightConeEffect, Pet, PetTemplate, ResourceAmounts, Resources } from './game.js';
import type { SpecializationBonuses } from '../services/skillGrowthData.js';
import type { SuEffects } from './simUniverse.js';

export interface BattleEnvironment {
  playerAtkPct?: number;
  playerSpdPct?: number;
  enemyDamageTakenPct?: number;
  enemyAtkPct?: number;
  playerDamageTakenPct?: number;
  weaknessBonusElement?: string;
  weaknessBonusPct?: number;
  turbulenceEvery?: number;
  turbulenceMessage?: string;
  turbulenceEnergyBump?: number;
}

export interface BossPhase {
  threshold: number;
  name: string;
  announcement: string;
  rotation: string[];
  onEnter?: { atkBuff?: number; spdBuff?: number; critBuff?: number; shieldPct?: number };
}

export interface DotStack {
  key: string;
  type: 'burn' | 'poison' | 'shock' | 'bleed';
  sourceId?: string;
  sourceName?: string;
  maxHpRatio: number;
  duration: number;
  stacks: number;
  damageMult?: number;
  detonateBonus?: number;
}

export interface BattleEntity extends Partial<Pick<Pet,
  'id' | 'speciesId' | 'element' | 'rarity' | 'mood' | 'loyalty' | 'skills' | 'ultimateSkill' | 'skillLevels' |
  'specialization' | 'talents' | 'equippedRelics' | 'equippedLightCone' | 'breakthroughStage' | 'awakeningPassive' |
  'battlePath' | 'eidolon' | 'characterTemplateId' | 'traceMajorUnlocks' | 'extraTalentUnlocks'>> {
  name: string;
  level: number;
  baseStats?: BaseStats;
  template?: PetTemplate & { baseStats: BaseStats; battlePath?: string; maxEnergy?: number };
  inventory?: Inventory | null;
  isBoss?: boolean;
  tier?: string;
  maxEnergy?: number;
  maxToughness?: number;
  toughness?: number;
  weaknesses?: string[];
  entityId?: string;
  _warpElemDmgPct?: number;
  _warpEffectResFlat?: number;
  summonAllyTemplate?: string;
}

export interface CombatantOptions {
  allPets?: readonly Pet[] | null;
  teamBondPets?: readonly Pet[] | null;
  chainRound?: number;
  summonSkipBond?: boolean;
}

export type DropTable = Partial<Record<string, readonly number[]>>;

export interface BattleRewardSource {
  expReward: readonly number[];
  goldReward: readonly number[];
  dropTable?: DropTable;
}

export interface EnemyTemplate extends BattleRewardSource {
  id: string;
  name: string;
  element: string;
  baseStats: BaseStats;
  skills: string[];
  tier?: string;
  description?: string;
  battlePath?: string;
  maxToughness?: number;
  weaknesses?: string[];
  summonAllyTemplate?: string;
  isTraining?: boolean;
  isDivine?: boolean;
  _dynamic?: boolean;
}

export interface EnemyEncounterTemplate extends EnemyTemplate {
  levelRange: number[];
}

export interface BossTemplate extends EnemyTemplate {
  levelScale?: number;
  requiredLevel?: number;
  tokenCost?: number;
}

export interface LevelBossTemplate extends BossTemplate {
  requiredLevel: number;
}

export interface BattleEnemy extends EnemyTemplate {
  level: number;
  rarity?: string;
  isBoss?: boolean;
  levelRange?: number[];
  _suDifficultyId?: string;
}

export type CarryState = Partial<Pick<Combatant, 'currentHp' | 'currentMp'>>;
export type TeamCarryState = Record<string, CarryState>;
export type BattleParticipation = Record<string, 'alive' | 'fainted'>;

export interface BattleStartOptions extends CombatantOptions {
  inventory?: Inventory | null;
  battleContextOverrides?: Partial<BattleContext>;
  techniqueId?: string | null;
  carryState?: CarryState | null;
}

export interface ChallengeOptions extends BattleStartOptions {
  onTurn?: BattleRenderer | null;
}

export interface TeamBattleStartOptions extends Omit<BattleStartOptions, 'carryState'> {
  carryState?: TeamCarryState | null;
  enemies?: BattleEnemy[];
  staminaCostOverride?: number;
  skipStaminaCheck?: boolean;
  environment?: BattleEnvironment;
  trackFictionDamage?: boolean;
}

export interface BattleSettlementOptions {
  inventory?: Inventory | null;
  allPets?: readonly Pet[] | null;
  teamBondPets?: readonly Pet[] | null;
  isRareEncounter?: boolean;
  isChain?: boolean;
  isLevelBoss?: boolean;
  chainBonus?: number;
  expMultiplier?: number;
  staminaCostOverride?: number;
  participation?: Record<string, string>;
  benchIds?: ReadonlySet<string> | null;
  expLeaderId?: string;
  substituteMult?: number;
  rollDropTable?: (table: DropTable) => ResourceAmounts;
}

export type ChainCount = number | 'stamina' | 'death';

type RoundEnd<E, S> = (round: number, enemy: E, logs: string[], winner: BattleWinner, isRareEncounter: boolean, settlement: S, streak: number) => void | Promise<void>;
export type ChainHooks<E, S> = RoundEnd<E, S> | {
  onRoundStart?: ((round: number, enemy: E, isRareEncounter: boolean) => void | Promise<void>) | null;
  onTurn?: ((round: number, enemy: E, logs: string[], isRareEncounter: boolean, frame?: BattleRenderFrame) => void | Promise<void>) | null;
  onRoundEnd?: RoundEnd<E, S> | null;
};

interface SettlementBase {
  expGained: number;
  drops: ResourceAmounts;
  newResources: Resources;
}

export interface PetBattleSettlement extends SettlementBase {
  leveledUp: boolean;
  oldLevel: number;
  newLevel: number;
  updatedPet: Pet;
  petResults?: never;
  updatedPets?: never;
  baseExpShare?: never;
}

export interface TeamBattleSettlement extends SettlementBase {
  petResults: { petId: string; expGained: number; leveledUp: boolean; oldLevel: number; newLevel: number; updatedPet: Pet }[];
  updatedPets: Pet[];
  baseExpShare?: number;
  leveledUp?: never;
  oldLevel?: never;
  newLevel?: never;
  updatedPet?: never;
}

export interface ChainSummary {
  total: number;
  wins: number;
  losses: number;
  totalExp: number;
  totalDrops: ResourceAmounts;
}

type ChainRoundResult<E, S> = { stopped: string; round?: never; winner?: never; settlement?: never; isRareEncounter?: never } | {
  round: number;
  winner: BattleWinner;
  settlement: S;
  isRareEncounter: boolean;
  stopped?: never;
} & E;

export interface ChainBattleResult {
  results: ChainRoundResult<{ enemy: BattleEnemy }, PetBattleSettlement>[];
  summary: ChainSummary;
  finalPet: Pet;
  finalTeamPets?: never;
  finalResources: Resources;
}

export interface ChainTeamBattleResult {
  results: ChainRoundResult<{ enemies: BattleEnemy[] }, TeamBattleSettlement>[];
  summary: ChainSummary;
  finalTeamPets: Pet[];
  finalPet?: never;
  finalResources: Resources;
}

export interface SkillScriptContext {
  attacker: Combatant;
  defender: Combatant;
  skill: SkillDefinition;
  skillId?: string;
  battleCtx?: BattleContext | null;
  execOpts?: { skipEnergyGain?: boolean; followUp?: boolean } | null;
  totalDamage?: number;
  hadCrit?: boolean;
  logs?: string[];
  playerCombatants?: Combatant[];
  playerSummons?: Combatant[] | null;
}

export interface SkillScriptHook {
  beforeExecute?: (ctx: SkillScriptContext) => string[];
  afterExecute?: (ctx: SkillScriptContext) => string[];
}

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
  lightConeEffects?: LightConeEffect[];
  equipmentStats?: Record<string, number> | null;
  warpShieldCritDmgPct?: number;
  warpVulnOnFollowUp?: number;
  chainMomentumBonus?: number;
  specializationBonuses?: SpecializationBonuses;
  isBurning?: boolean;
  burnDuration?: number;
  burnDamageRate?: number;
  burnLabel?: string;
  elementalStatuses?: Record<string, number>;
  dotStacks?: DotStack[];
  bossPhases?: BossPhase[] | null;
  bossPhaseIndex?: number;
  bossPhaseRotationIndex?: number;
  lastStandUsed?: boolean;
  lastStandRate?: number;
  chainHealRate?: number;
  rewardExpBonus?: number;
  rewardGoldBonus?: number;
  effectHit?: number;
  effectRes?: number;
  actionDelay?: number;
  level?: number;
  sparkleCritDmgBonus?: number;
  aventurineFortuneMark?: { turns: number; vulnPct: number };
  acheronStacks?: number;
  _acheronUltBaseMult?: number;
  jingliuMoon?: number;
  _jingliuUltBaseMult?: number;
  summonerEntityId?: string;
  summonerName?: string;
  summonAllyTemplate?: string;
  _summonLordSpawned?: boolean;
  _summonEchoSpawned?: boolean;
  _summonDroneSpawned?: boolean;
  _envOutgoingMult?: number;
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
  suRegenPct?: number;
  suFireDmg?: number;
  suLowHpReduce?: number;
  suLowHpDmg?: number;
  suUltDmgBonus?: number;
  suSpDiscount?: number;
  suSkillEnergy?: number;
  suSpPerTurn?: number;
  suUltEnergy?: number;
  suUltKillEnergy?: number;
  suUltLifesteal?: number;
  suWeakDmg?: number;
  suKillAdvance?: number;
  suDotDmgBonus?: number;
  suBurnDmgBonus?: number;
  suShieldBonus?: number;
  suDamageReduce?: number;
  suShieldToAtk?: number;
  suDotVuln?: number;
  suDotVulnCap?: number;
  suHealBonus?: number;
  suHealToShield?: number;
  suCleanseChance?: number;
  suOverhealShield?: number;
  suOverhealShieldCurrent?: number;
  suReviveOnce?: boolean;
  suReviveHpPct?: number;
  suReviveEnergy?: number;
  suReviveUsed?: boolean;
  suDotDetonate?: number;
  suDotStackCap?: number;
  suAllDmg?: number;
  suFrozenSourceAtk?: number;
  suShatterDmg?: number;
  suShockDamageMult?: number;
  suShockDetonate?: number;
  suResonanceShieldCurrent?: number;
  suResonanceShieldTurns?: number;
  suResonanceShieldReduce?: number;
  pendingBattleLogs?: string[];
  _skipFollowUpChain?: boolean;
  [key: string]: unknown;
}

export interface SkillResult {
  logs: string[];
  damage: number;
  hadCrit: boolean;
  didAttack?: boolean;
}

export interface SkillEffect {
  stat?: string;
  target?: string;
  burnType?: 'burn' | 'poison';
  damageReduction?: number;
  normalDmgBonus?: number;
  critBonus?: number;
  actionForward?: number;
  actionDelay?: number;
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
  targetShape?: 'all';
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
export type BattleRenderUnit = Pick<Combatant, 'name' | 'currentHp' | 'maxHp' | 'shield' | 'toughness' | 'maxToughness' | 'isBroken'>;

/** Optional presentation snapshot; the full text logs and battle result remain intact. */
export interface BattleRenderFrame {
  phase: 'start' | 'end' | 'final';
  action: number;
  allies: BattleRenderUnit[];
  enemies: BattleRenderUnit[];
  reserveCount: number;
  playerSp: number;
  maxPlayerSp: number;
  enemySp: number;
  maxEnemySp: number;
}

export type BattleRenderer = (logs: string[], frame?: BattleRenderFrame) => void | Promise<void>;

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
  environment?: BattleEnvironment;
  suAtkPct?: number;
  suDefPct?: number;
  suSpdPct?: number;
  suCritRate?: number;
  suCritDmg?: number;
  suHpPct?: number;
  suRegenPct?: number;
  suDmgBonus?: number;
  suBlessingEffects?: SuEffects;
  suCurioEffects?: SuEffects;
  isSimUniverse?: boolean;
  suResonance?: { path: string; enhanced: boolean; used: boolean };
  suOpeningEffectsUsed?: boolean;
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
