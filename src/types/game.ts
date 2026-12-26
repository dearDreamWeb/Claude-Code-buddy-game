/** 共享游戏领域模型。存档中可扩展的字段仍按原始 JSON 格式保存。 */
import type { SuRun } from './simUniverse.js';

export type ResourceAmounts = Record<string, number>;

export interface Resources extends ResourceAmounts {
  gold: number;
  food: number;
  trainingTickets: number;
  stamina: number;
  crystals: number;
  evolutionStones: number;
  skillBooks: number;
  mythicFragments: number;
  bossTokens: number;
  chests: number;
  potions: number;
  lightConeCores: number;
  breakthroughMats: number;
  awakeningCores: number;
  relicDust: number;
  divineSigils: number;
  starRailPass: number;
  starRailSpecialPass: number;
  travelerGuides: number;
  characterMaterials: number;
}

export type Rarity = 'common' | 'rare' | 'sr' | 'epic' | 'legendary' | 'mythic';
export type CanonicalElement = 'physical' | 'fire' | 'ice' | 'thunder' | 'wind' | 'quantum' | 'imaginary';
export type ElementId = CanonicalElement | 'water' | 'light' | 'dark';
export type PathId = 'destruction' | 'hunt' | 'erudition' | 'harmony' | 'nihility' | 'preservation' | 'abundance' | 'remembrance';
export type PetSeries = 'zodiac' | 'cute' | 'divine' | 'warp_lane';
export type Language = 'zh' | 'en';
export type RelicSlot = 'head' | 'hand' | 'body' | 'feet' | 'orb' | 'rope';
export type EquipmentSlots<T> = Record<RelicSlot, T | null>;

export interface LevelProgress {
  level: number;
  currentExp: number;
  neededExp: number;
  progress: number;
}

export interface ExperienceGain {
  newTotalExp: number;
  leveledUp: boolean;
  oldLevel: number;
  newLevel: number;
}

export interface StatValue {
  key: string;
  value: number;
}

export interface Relic extends Record<string, unknown> {
  id: string;
  slot: RelicSlot;
  setId: string;
  stars: number;
  level: number;
  mainStat: StatValue;
  subStats: (StatValue & { rolls: number })[];
  locked: boolean;
  createdAt: number;
  isPlanar?: boolean;
  planarSetName?: string;
}

export interface LightCone extends Record<string, unknown> {
  id: string;
  templateId: string;
  name: string;
  stars: number;
  superimposition: number;
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  level: number;
  ascensionStage?: number;
  locked: boolean;
  createdAt: number;
  enhanceLevel?: number;
}

export interface LightConeEffect {
  type?: string;
  value?: number;
  crit_rate?: number;
  crit_dmg?: number;
  atk_pct?: number;
  hp_pct?: number;
  def_pct?: number;
  elem_dmg?: number;
  effect_hit?: number;
  effect_res?: number;
  break_dmg?: number;
  ailment_ext?: number;
  low_hp_def?: number;
  skillUltPct?: number;
  lordFollowPct?: number;
  dreamStack?: boolean;
  teamCritRatePct?: number;
  teamCritDmgFlat?: number;
  energyRegenPct?: number;
  shieldCritDmgPct?: number;
  vulnOnFollowUp?: number;
}

export interface RelicRef {
  id?: string | null;
  slot?: RelicSlot | null;
  setId?: string | null;
  stars?: number | null;
  level?: number | null;
  mainStatKey?: string | null;
  createdAt?: number | null;
}

export interface LightConeRef {
  id?: string | null;
  templateId?: string | null;
  stars?: number | null;
  superimposition?: number | null;
  level?: number | null;
  createdAt?: number | null;
}

export interface Inventory {
  relics: Relic[];
  lightCones: LightCone[];
}

export interface InventoryRewards extends Inventory {
  resources: ResourceAmounts;
  expMultiplier?: number;
}

export interface PetTemplate {
  id: string;
  element: string;
  skills: string[];
  ultimateSkill?: string | null;
  characterTemplateId?: string | null;
}

export interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  critDmg: number;
  elementAffinity?: number;
  growth?: number;
}

export interface PetSpeciesTemplate extends PetTemplate {
  name: string;
  series: PetSeries;
  element: ElementId;
  baseStats: BaseStats;
  description: string;
  evolutionName: string;
  rarityBias: Rarity;
  battlePath?: PathId;
  maxEnergy?: number;
  teaser?: boolean;
}

export interface Talent {
  id: string;
  name: string;
  description: string;
  value: number;
}

export interface Pet extends Record<string, unknown> {
  id: string;
  name: string;
  speciesId: string;
  rarity: string;
  personality: string;
  element: string;
  totalExp: number;
  level: number;
  intimacy: number;
  loyalty: number;
  mood: string;
  trainingCount: number;
  battleCount: number;
  chatCount: number;
  companionDays: number;
  evolutionStage: number;
  skills: string[];
  ultimateSkill: string | null;
  skillLevels: Record<string, number>;
  eidolon: number;
  characterTemplateId: string | null;
  traceMajorUnlocks: Record<string, boolean>;
  extraTalentUnlocks: Record<string, boolean>;
  specialization: string;
  talents: Talent[];
  equippedRelics: EquipmentSlots<string>;
  equippedRelicRefs: EquipmentSlots<RelicRef>;
  equippedLightCone: string | null;
  equippedLightConeRef: LightConeRef | null;
  breakthroughStage: number;
  awakeningPassive: string | null;
  levelBossWins: number;
  chainWins: number;
  lastInteractAt: number;
  createdAt: number;
  battlePath?: string;
}

export interface Player {
  id: string;
  name: string;
  resources: Resources;
  playerLevel: number;
  playerTotalExp: number;
  playerExpCurveVersion: number;
  consecutiveLoginDays: number;
  lastLoginDate: string;
  totalLoginDays: number;
  createdAt: number;
}

export interface Team {
  name: string;
  slots: (string | null)[];
}

export interface DailyData {
  date: string;
  checkedIn: boolean;
  firstChat: boolean;
  firstFeed: boolean;
  firstTrain: boolean;
  battleCount: number;
  battleTarget: number;
  battleRewardClaimed: boolean;
}

export interface BossChallenge {
  lastChallengeTime: number;
  currentBossId: string | null;
  periodStart: number;
}

export interface BossRecord {
  dailyBoss: BossChallenge;
  weeklyBoss: BossChallenge;
  levelBossClears: Record<string, number>;
}

export interface ChallengeSummary {
  towerHighestFloor: number;
  towerClears: number;
  eventClears: number;
  eventBestTier: number;
  dungeonRuns: number;
  dungeonBestTiers: Record<string, number>;
}

export interface ChallengeRecords {
  weeklyPeriodKey: string;
  weekly: ChallengeSummary;
  allTime: ChallengeSummary;
  tower: { highestFloor: number; lastAttemptFloor: number; clearedFloors: number[] };
  event: { periodKey: string; currentEventId: string | null; clears: number; bestTier: number; lastClearAt: number };
}

export interface EndgameState {
  periodKey: string;
  chaos: { bestStars: number; bestTurns: number; attempts: number };
  fiction: { bestScore: number; attempts: number };
  apocalypse: { bestStars: number; attempts: number };
}

export interface WarpPity {
  pity4: number;
  pity5: number;
}

export type WarpPoolType = 'beginner' | 'standard' | 'limited_char' | 'limited_lc';
export type WarpTicketKey = 'starRailPass' | 'starRailSpecialPass';
export type WarpTier = 3 | 4 | 5;
export type WarpPitySnapshot = Partial<WarpPity> & { guaranteeNext?: boolean };

export type WarpReward = { kind: 'pet'; speciesId: string; personality: string } | { kind: 'lc'; templateId: string; lc: LightCone };

export interface WarpSimulation {
  tier: WarpTier;
  reward: WarpReward;
  nextPity5: number;
  nextPity4: number;
  guaranteeNext: boolean;
}

export interface WarpPullRecord extends Record<string, unknown> {
  kind: 'pet' | 'pet_dup' | 'lc' | 'lc_dup' | 'lc_full';
  speciesId?: string;
  templateId?: string;
  petId?: string;
  lcId?: string;
  name: string;
  tier: WarpTier;
  eidolon?: number;
  starLabel?: string;
}

export interface WarpState {
  beginner: WarpPity & { pullsUsed: number; completed: boolean };
  standard: WarpPity;
  limitedChar: WarpPity & { guaranteeNext: boolean };
  limitedLc: WarpPity & { guaranteeNext: boolean };
}

export interface WarpHistoryEntry {
  id: string;
  at: number;
  poolType: string;
  bannerCharId?: string;
  bannerLcId?: string;
  count: number;
  results: Record<string, unknown>[];
}

export interface MonsterDexEntry {
  id: string;
  name: string;
  element: string;
  seenAt: number;
  lastSeenAt: number;
  seenCount: number;
  defeatedCount: number;
  lastDefeatedAt: number;
  bestLevel: number;
  source: string;
  tier: string;
}

export interface CollectionViewState {
  lastSection: string;
  petSeries: string;
  monsterTier: string;
}

export interface EquipmentLoadout {
  id: string;
  name: string;
  petId: string;
  petName?: string;
  relics: EquipmentSlots<string>;
  lightConeId: string | null;
  savedAt: number;
}

export type BattleLogMode = 'detailed' | 'compact' | 'minimal';
export type BattlePlaybackSpeed = 1 | 2 | 4 | 0;

export interface GameSettings {
  debug: boolean;
  language: Language;
  todayEatChoices?: string[];
  battleLogMode?: BattleLogMode;
  battlePlaybackSpeed?: BattlePlaybackSpeed;
}

export interface SimUniverseState {
  periodKey: string;
  weeklyScore: number;
  claimedMilestones: number[];
  totalRuns: number;
  bestWorldReached: number;
  bestBossCleared: boolean;
  activeRun: SuRun | null;
}

export interface SaveData extends Record<string, unknown> {
  saveVersion: number;
  player: Player;
  playerName?: string;
  pets: Pet[];
  activePetId: string;
  team: Team;
  daily: DailyData;
  bossRecord: BossRecord;
  inventory: Inventory;
  shopStatus: Record<string, unknown>;
  settings: GameSettings;
  lastExitTime: number;
  lastStaminaRegenTime?: number;
  offlineRewardPending: boolean;
  offlineRewardMillis: number;
  fortuneStatus: { periodKey: string; drawn: boolean; result: Record<string, unknown> | null } | null;
  challengeRecords: ChallengeRecords;
  mailbox: { claimed: Record<string, number> };
  collectionRewards: Record<string, boolean>;
  achievements: Record<string, { unlockedAt: number; claimed: boolean }>;
  monsterDex: Record<string, MonsterDexEntry>;
  collectionViewState: CollectionViewState;
  equipmentLoadouts: EquipmentLoadout[];
  onboardingCompleted: boolean;
  lastCatchupDate: string | null;
  teamPresets: (Team & { id: string })[];
  endgameState: EndgameState;
  simUniverseState: SimUniverseState | null;
  warpState: WarpState;
  warpHistory: WarpHistoryEntry[];
  redeemedCodes?: Record<string, unknown>;
  stocks?: { code: string; name: string }[];
  _lastBattleResult?: 'win' | 'lose' | null;
}
