/**
 * 存档数据规范化 - 仅接受 SAVE_VERSION 匹配的存档（v1.0.47 起不迁移旧档）
 */

import { v4 as uuidv4 } from 'uuid';
import { INITIAL_RESOURCES, MOOD } from '../config/game.config.js';
import { todayStr, now } from '../utils/time.js';
import {
  SAVE_VERSION,
  createBossRecord,
  createDailyData,
  createEmptyEquipmentSlots,
  createEndgameState,
  createWarpState,
} from './SaveData.js';
import { mergeWarpState } from '../services/warpService.js';
import { calcPetLevelFromExp } from '../config/starRailLeveling.js';
import { syncPlayerLevelFromTotalExpField } from '../services/PlayerProgressionService.js';
import { migrateSave, migrateInventory } from '../utils/Migrator.js';
import {
  isPlainObject as isLegacyPlainObject,
  normalizeNumber,
  normalizeNumberRecord,
  normalizeFortune,
  normalizeChallengeRecords,
  normalizeMailbox,
  normalizeMonsterDex,
  normalizeCollectionViewState,
  normalizeTeam,
} from './normalizeHelpers.js';
import { migrateElement } from '../core/elementRegistry.js';
import { PET_TEMPLATES } from '../config/pets.config.js';
import { getPathForSpecies, PATH_META } from '../config/paths.config.js';
import type { DailyData, EndgameState, GameSettings, LightConeRef, Pet, Player, RelicRef, RelicSlot, Resources, SaveData, SimUniverseState, Talent } from '../types/game.js';
import { normalizeBattlePresentation } from '../config/battlePresentation.config.js';
import { DEFAULT_STOCKS } from '../config/stocks.config.js';
import type { SuRun } from '../types/simUniverse.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(isLegacyPlainObject(value));
}

function isFiniteStat(value: unknown): boolean {
  return isPlainObject(value) && typeof value.key === 'string' && typeof value.value === 'number' && Number.isFinite(value.value);
}

const petTemplates: Record<string, { id: string; characterTemplateId?: string | null }> = PET_TEMPLATES;
const pathMeta: Record<string, unknown> = PATH_META;

function normalizeEndgameState(eg: unknown): EndgameState {
  const d = createEndgameState();
  if (!isPlainObject(eg)) return d;
  return {
    periodKey: typeof eg.periodKey === 'string' ? eg.periodKey : d.periodKey,
    chaos: { ...d.chaos, ...(isPlainObject(eg.chaos) ? eg.chaos : {}) },
    fiction: { ...d.fiction, ...(isPlainObject(eg.fiction) ? eg.fiction : {}) },
    apocalypse: { ...d.apocalypse, ...(isPlainObject(eg.apocalypse) ? eg.apocalypse : {}) },
  };
}

function normalizePlayer(player: unknown, fallbackName = '开拓者'): Player | null {
  if (!isPlainObject(player)) return null;

  const newFields = new Set(['evolutionStones', 'skillBooks', 'mythicFragments', 'bossTokens', 'chests', 'potions', 'lightConeCores', 'breakthroughMats', 'awakeningCores', 'relicDust', 'divineSigils', 'starRailPass', 'starRailSpecialPass', 'travelerGuides', 'characterMaterials']);
  const resources: Resources = { ...INITIAL_RESOURCES };
  if (isPlainObject(player.resources)) {
    for (const [key, value] of Object.entries(player.resources)) {
      // 兼容旧版本误写入的奖励提示，以及尚未初始化的新增材料。
      if (key === 'message' || (newFields.has(key) && value == null)) continue;
      // 数字资源不可拼接文本。损坏的字段由存档恢复流程处理。
      if (typeof value !== 'number' || !Number.isFinite(value)) return null;
      resources[key] = value;
    }
  }

  const normalized: Player = {
    id: typeof player.id === 'string' && player.id ? player.id : uuidv4(),
    name: typeof player.name === 'string' && player.name.trim() ? player.name.trim() : fallbackName,
    resources,
    playerExpCurveVersion: 1,
    playerLevel: normalizeNumber(player.playerLevel, 1),
    playerTotalExp: normalizeNumber(player.playerTotalExp, 0),
    consecutiveLoginDays: normalizeNumber(player.consecutiveLoginDays, 1),
    lastLoginDate: typeof player.lastLoginDate === 'string' && player.lastLoginDate
      ? player.lastLoginDate
      : todayStr(),
    totalLoginDays: normalizeNumber(player.totalLoginDays, 1),
    createdAt: normalizeNumber(player.createdAt, now()),
  };

  if (normalized.totalLoginDays < normalized.consecutiveLoginDays) {
    normalized.totalLoginDays = normalized.consecutiveLoginDays;
  }

  return normalized;
}

function syncPetLevelFromExp(pet: Pet): Pet {
  const synced = calcPetLevelFromExp(pet.totalExp || 0, pet.breakthroughStage ?? 0);
  return { ...pet, level: synced.level };
}

function isTalent(value: unknown): value is Talent {
  return isPlainObject(value) && typeof value.id === 'string' &&
    typeof value.name === 'string' && typeof value.description === 'string' &&
    typeof value.value === 'number' && Number.isFinite(value.value);
}

function normalizeUnlocks(value: unknown): Record<string, boolean> {
  return isPlainObject(value)
    ? Object.fromEntries(Object.entries(value).map(([key, unlocked]) => [key, Boolean(unlocked)]))
    : {};
}

function normalizeAchievements(value: unknown): SaveData['achievements'] {
  const result: SaveData['achievements'] = {};
  if (!isPlainObject(value)) return result;
  for (const [id, state] of Object.entries(value)) {
    if (!isPlainObject(state)) continue;
    result[id] = { unlockedAt: normalizeNumber(state.unlockedAt, 0), claimed: Boolean(state.claimed) };
  }
  return result;
}

function normalizeSimUniverseState(value: unknown): SimUniverseState | null {
  if (!isPlainObject(value)) return null;
  const run = value.activeRun;
  // Persisted run snapshots predate the TypeScript contract. Keep their existing data
  // when the essential exploration structure is present.
  const activeRun = isPlainObject(run) && typeof run.chosenPath === 'string'
    && Array.isArray(run.blessings) && Array.isArray(run.curios)
    && isPlainObject(run.nodeMap) && Array.isArray(run.nodeMap.worlds)
    ? run as unknown as SuRun
    : null;
  return {
    ...value,
    periodKey: typeof value.periodKey === 'string' ? value.periodKey : '',
    weeklyScore: normalizeNumber(value.weeklyScore, 0),
    claimedMilestones: Array.isArray(value.claimedMilestones) ? value.claimedMilestones.filter((index): index is number => Number.isInteger(index)) : [],
    totalRuns: normalizeNumber(value.totalRuns, 0),
    bestWorldReached: normalizeNumber(value.bestWorldReached, 0),
    bestBossCleared: Boolean(value.bestBossCleared),
    activeRun,
  };
}

function normalizeItemRef(value: unknown): RelicRef & LightConeRef | null {
  if (!isPlainObject(value)) return null;
  return {
    id: typeof value.id === 'string' ? value.id : null,
    setId: typeof value.setId === 'string' ? value.setId : null,
    templateId: typeof value.templateId === 'string' ? value.templateId : null,
    stars: typeof value.stars === 'number' ? value.stars : null,
    level: typeof value.level === 'number' ? value.level : null,
    mainStatKey: typeof value.mainStatKey === 'string' ? value.mainStatKey : null,
    superimposition: typeof value.superimposition === 'number' ? value.superimposition : null,
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : null,
  };
}

function normalizePet(pet: unknown): Pet | null {
  if (!isPlainObject(pet)) return null;
  if (typeof pet.id !== 'string' || !pet.id) return null;
  if (typeof pet.name !== 'string' || !pet.name) return null;
  if (typeof pet.speciesId !== 'string' || !Object.hasOwn(petTemplates, pet.speciesId)) return null;
  if (typeof pet.rarity !== 'string' || !pet.rarity) return null;
  if (typeof pet.personality !== 'string' || !pet.personality) return null;
  if (typeof pet.element !== 'string' || !pet.element) return null;

  const equippedRelics = createEmptyEquipmentSlots<string>();
  const equippedRelicRefs = createEmptyEquipmentSlots<RelicRef>();
  for (const slot of Object.keys(equippedRelics) as RelicSlot[]) {
    const id = isPlainObject(pet.equippedRelics) ? pet.equippedRelics[slot] : null;
    const ref = isPlainObject(pet.equippedRelicRefs) ? pet.equippedRelicRefs[slot] : null;
    equippedRelics[slot] = typeof id === 'string' ? id : null;
    equippedRelicRefs[slot] = normalizeItemRef(ref);
  }
  const skills: unknown[] = Array.isArray(pet.skills) ? pet.skills : [];
  const talents: unknown[] = Array.isArray(pet.talents) ? pet.talents : [];
  if (!skills.every((skill): skill is string => typeof skill === 'string') || !talents.every(isTalent)) return null;

  const skillLevels = isPlainObject(pet.skillLevels)
    ? Object.fromEntries(
        Object.entries(pet.skillLevels)
          .filter(([, value]) => Number.isFinite(value))
          .map(([key, value]) => [key, Math.max(0, Math.min(5, Number(value)))])
      )
    : {};

  const raw: Pet = {
    ...pet,
    id: pet.id,
    name: pet.name,
    speciesId: pet.speciesId,
    rarity: pet.rarity,
    personality: pet.personality,
    element: migrateElement(pet.element),
    totalExp: normalizeNumber(pet.totalExp, 0),
    level: normalizeNumber(pet.level, 1),
    intimacy: normalizeNumber(pet.intimacy, 0),
    loyalty: normalizeNumber(pet.loyalty, 100),
    mood: typeof pet.mood === 'string' && pet.mood ? pet.mood : MOOD.CALM,
    trainingCount: normalizeNumber(pet.trainingCount, 0),
    battleCount: normalizeNumber(pet.battleCount, 0),
    chatCount: normalizeNumber(pet.chatCount, 0),
    companionDays: normalizeNumber(pet.companionDays, 0),
    evolutionStage: normalizeNumber(pet.evolutionStage, 0),
    skills,
    ultimateSkill: typeof pet.ultimateSkill === 'string' ? pet.ultimateSkill : null,
    skillLevels,
    specialization: typeof pet.specialization === 'string' && pet.specialization
      ? pet.specialization
      : 'balanced',
    talents,
    equippedRelics,
    equippedRelicRefs,
    equippedLightCone: typeof pet.equippedLightCone === 'string' && pet.equippedLightCone ? pet.equippedLightCone : null,
    equippedLightConeRef: normalizeItemRef(pet.equippedLightConeRef),
    breakthroughStage: normalizeNumber(pet.breakthroughStage, 0),
    awakeningPassive: typeof pet.awakeningPassive === 'string' ? pet.awakeningPassive : null,
    levelBossWins: normalizeNumber(pet.levelBossWins, 0),
    chainWins: normalizeNumber(pet.chainWins, 0),
    lastInteractAt: normalizeNumber(pet.lastInteractAt, now()),
    createdAt: normalizeNumber(pet.createdAt, now()),
    battlePath: typeof pet.battlePath === 'string' && pathMeta[pet.battlePath]
      ? pet.battlePath
      : getPathForSpecies(pet.speciesId),
    eidolon: normalizeNumber(pet.eidolon, 0),
    characterTemplateId: typeof pet.characterTemplateId === 'string' && pet.characterTemplateId
      ? pet.characterTemplateId
      : (petTemplates[pet.speciesId]?.characterTemplateId ?? null),
    traceMajorUnlocks: normalizeUnlocks(pet.traceMajorUnlocks),
    extraTalentUnlocks: normalizeUnlocks(pet.extraTalentUnlocks),
  };

  return syncPetLevelFromExp(raw);
}

function normalizeDaily(value: unknown): DailyData {
  const daily = isPlainObject(value) ? value : {};
  const base = createDailyData(
    typeof daily?.date === 'string' && daily.date ? daily.date : todayStr()
  );

  return {
    ...base,
    ...daily,
    date: base.date,
    battleCount: normalizeNumber(daily.battleCount, base.battleCount),
    battleTarget: normalizeNumber(daily.battleTarget, base.battleTarget),
    checkedIn: Boolean(daily.checkedIn),
    firstChat: Boolean(daily.firstChat),
    firstFeed: Boolean(daily.firstFeed),
    firstTrain: Boolean(daily.firstTrain),
    battleRewardClaimed: Boolean(daily.battleRewardClaimed),
  };
}

function normalizeSettings(value: unknown): GameSettings {
  const settings = isPlainObject(value) ? value : {};
  return {
    debug: Boolean(settings?.debug),
    ...normalizeBattlePresentation(settings),
    language: settings.language === 'zh' || settings.language === 'en'
      ? settings.language
      : 'zh',
    todayEatChoices: Array.isArray(settings?.todayEatChoices)
      ? settings.todayEatChoices
          .map(item => String(item ?? '').trim().slice(0, 24))
          .filter(Boolean)
      : ['肯德基', '大食堂', '泡面'],
  };
}

function extractRawPets(data: Record<string, unknown>): unknown[] {
  if (Array.isArray(data.pets) && data.pets.length > 0) {
    return data.pets;
  }
  return [];
}

export function normalizeSaveData(data: unknown): SaveData | null {
  if (!isPlainObject(data)) return null;
  if (data.saveVersion !== SAVE_VERSION) return null;

  const legacyPlayerName = typeof data.playerName === 'string' && data.playerName.trim()
    ? data.playerName.trim()
    : typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : '开拓者';
  let player = normalizePlayer(data.player, legacyPlayerName);
  if (!player) return null;
  player = syncPlayerLevelFromTotalExpField(player);
  if (!player) return null;

  const pets = extractRawPets(data).map(normalizePet);
  if (pets.length === 0 || !pets.every((pet): pet is Pet => pet !== null)) {
    return null;
  }

  const activePetId = pets.find(pet => pet.id === data.activePetId)?.id ?? pets[0].id;
  const inventory = migrateInventory(data);
  // 缺少数值词条或光锥基础属性会导致详情、强化和战斗崩溃或产生 NaN。
  // 交给存档恢复机制处理，避免将损坏装备写回存档。
  if (inventory.relics.some(relic => !isFiniteStat(relic.mainStat) || !Array.isArray(relic.subStats) || !relic.subStats.every(isFiniteStat)) ||
      inventory.lightCones.some(cone => ![cone.baseHp, cone.baseAtk, cone.baseDef].every(Number.isFinite))) return null;

  const lastExitTime = normalizeNumber(data.lastExitTime, now());

  const base: SaveData = {
    ...data,
    saveVersion: SAVE_VERSION,
    player,
    playerName: player.name,
    pets,
    activePetId,
    inventory,
    daily: normalizeDaily(data.daily),
    bossRecord: isPlainObject(data.bossRecord) ? {
      dailyBoss: isPlainObject(data.bossRecord.dailyBoss)
        ? { ...createBossRecord().dailyBoss, ...data.bossRecord.dailyBoss }
        : createBossRecord().dailyBoss,
      weeklyBoss: isPlainObject(data.bossRecord.weeklyBoss)
        ? { ...createBossRecord().weeklyBoss, ...data.bossRecord.weeklyBoss }
        : createBossRecord().weeklyBoss,
      levelBossClears: normalizeNumberRecord(data.bossRecord.levelBossClears),
    } : createBossRecord(),
    settings: normalizeSettings(data.settings),
    lastExitTime,
    lastStaminaRegenTime: normalizeNumber(data.lastStaminaRegenTime, lastExitTime),
    offlineRewardPending: Boolean(data.offlineRewardPending),
    offlineRewardMillis: Math.max(0, normalizeNumber(data.offlineRewardMillis, 0)),
    stocks: Array.isArray(data.stocks) ? data.stocks.filter((entry): entry is { code: string; name: string } => isPlainObject(entry) && typeof entry.code === 'string' && typeof entry.name === 'string') : [...DEFAULT_STOCKS],
    redeemedCodes: isPlainObject(data.redeemedCodes) ? data.redeemedCodes : {},
    shopStatus: isPlainObject(data.shopStatus) ? data.shopStatus : {},
    fortuneStatus: normalizeFortune(data.fortuneStatus),
    challengeRecords: normalizeChallengeRecords(data.challengeRecords),
    mailbox: normalizeMailbox(data.mailbox),
    collectionRewards: normalizeUnlocks(data.collectionRewards),
    achievements: normalizeAchievements(data.achievements),
    monsterDex: normalizeMonsterDex(data.monsterDex),
    collectionViewState: normalizeCollectionViewState(data.collectionViewState),
    team: normalizeTeam(data.team, pets, activePetId),
    teamPresets: Array.isArray(data.teamPresets)
      ? data.teamPresets.slice(0, 5).filter(p => p && typeof p === 'object').map(p => ({
        id: typeof p.id === 'string' && p.id ? p.id : uuidv4(),
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 16) : '方案',
        slots: Array.isArray(p.slots) ? p.slots.slice(0, 4) : [null, null, null, null],
      }))
      : [],
    equipmentLoadouts: Array.isArray(data.equipmentLoadouts) ? data.equipmentLoadouts : [],
    onboardingCompleted: Boolean(data.onboardingCompleted ?? true),
    lastCatchupDate: typeof data.lastCatchupDate === 'string' ? data.lastCatchupDate : null,
    endgameState: normalizeEndgameState(data.endgameState),
    simUniverseState: normalizeSimUniverseState(data.simUniverseState),
    warpState: mergeWarpState(isPlainObject(data.warpState) ? data.warpState : createWarpState()),
    warpHistory: Array.isArray(data.warpHistory) ? data.warpHistory : [],
  };

  return migrateSave(base);
}
