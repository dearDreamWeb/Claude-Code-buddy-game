import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlayer, createPet, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { getEliteEnemiesForLevel, getEnemiesForLevel } from '../src/config/enemies.config.js';
import { DIVINE_ENEMIES } from '../src/config/enemies/divine.js';
import { LEVEL_BOSSES } from '../src/config/boss.config.js';
import { getMaxDungeonTierForPlayerLevel } from '../src/config/playerUnlocks.js';
import { PET_LC_MAX_LEVEL } from '../src/config/starRailLeveling.js';
import { DUNGEON_TIERS, getRecommendedDungeonTier } from '../src/services/dungeonConfig.js';
import { recordMonsterEncounter, calcCollectionProgress } from '../src/services/CollectionService.js';
import { getDivineContractStatus, recruitDivinePet } from '../src/services/DivinePetService.js';
import { startTeamBattle, runTeamBattle } from '../src/services/TeamBattleService.js';
import { BossService } from '../src/services/BossService.js';
import { ChatService } from '../src/services/ChatService.js';
import { DIALOGUES } from '../src/services/chatDialogues.js';
import { challengeLevelBossTeam } from '../src/services/bossTeamChallenges.js';
import { expToLevel } from '../src/core/experience.js';
import { assertPresent } from './testHelpers.js';
import type { SaveData } from '../src/types/game.js';

function saveWithPets(level = 1): SaveData {
  const pets = ['dragon', 'tiger'].map(id => ({
    ...createPet(PET_TEMPLATES[id], id, 'mythic', 'brave'), level,
    totalExp: expToLevel(level), breakthroughStage: 6,
  }));
  return createSaveDataFromPets(createPlayer('Test'), pets);
}

test('实际编队战斗中的实例 ID 归并为怪物图鉴物种，重复击败和失败遇敌准确累计', async () => {
  const save = saveWithPets();
  const start = startTeamBattle(save.pets, save.player.resources, 'wild', { allPets: save.pets });
  assert.ok(start.success);
  const result = await runTeamBattle(start.playerCombatants, start.enemyFrontline, start.enemyReserve, null, { battleCtx: start.battleCtx, teamPets: save.pets });
  let dex = save.monsterDex;
  for (const enemy of start.enemies) dex = recordMonsterEncounter(dex, enemy, result.winner === 'player');
  const first = start.enemies[0];
  const id = first.id.replace(/_team_\d+_\d+$/u, '');
  const count = start.enemies.filter(enemy => enemy.id.replace(/_team_\d+_\d+$/u, '') === id).length;
  assert.equal(dex[id].seenCount, count);
  assert.equal(dex[id].defeatedCount, result.winner === 'player' ? count : 0);
  assert.ok(!dex[first.id]);
  assert.ok(calcCollectionProgress(save.pets, dex).monsterSeen > 0);
  const seen = dex[id].seenAt;
  dex = recordMonsterEncounter(dex, { ...first, id: `${id}_team_1_999`, level: 5 }, true, seen + 10);
  dex = recordMonsterEncounter(dex, { ...first, id: `${id}_team_2_1000` }, false, seen + 20);
  assert.equal(dex[id].seenAt, seen);
  assert.equal(dex[id].seenCount, count + 2);
  assert.equal(dex[id].defeatedCount, (result.winner === 'player' ? count : 0) + 1);
  assert.equal(dex[id].lastDefeatedAt, seen + 10);
  assert.ok(dex[id].bestLevel >= 5);
  assert.deepEqual(recordMonsterEncounter(dex, { id: 'unknown_team_0_1000', name: 'Unknown', element: 'fire' }, true), dex);
  assert.deepEqual(assertPresent(normalizeSaveData({ ...save, monsterDex: dex })).monsterDex, dex);
});

test('全部神兽领域野怪在当前等级上限可遭遇，六种精英契约能够通过编队击败记录解锁', () => {
  const save = saveWithPets(PET_LC_MAX_LEVEL);
  Object.assign(save.player.resources, { divineSigils: 100, bossTokens: 100, mythicFragments: 100, crystals: 100, breakthroughMats: 100, trainingTickets: 100 });
  const elite = getEliteEnemiesForLevel(PET_LC_MAX_LEVEL);
  const normal = getEnemiesForLevel(PET_LC_MAX_LEVEL);
  for (const template of DIVINE_ENEMIES) {
    const pool = template.tier === 'elite' ? elite : normal;
    assert.ok(pool.some(enemy => enemy.id === template.id), `Unreachable: ${template.id}`);
    assert.ok(template.levelRange[1] <= PET_LC_MAX_LEVEL);
  }
  const contracts = getDivineContractStatus(save).filter(contract => elite.some(enemy => enemy.id === contract.monsterId));
  assert.equal(contracts.length, 6);
  for (const contract of contracts) {
    const template = assertPresent(elite.find(enemy => enemy.id === contract.monsterId));
    assert.equal(contract.unlocked, false);
    const next = { ...save, monsterDex: recordMonsterEncounter(save.monsterDex, { ...template, id: `${template.id}_team_0_1234`, level: 80 }, true) };
    const unlocked = assertPresent(getDivineContractStatus(next).find(item => item.speciesId === contract.speciesId));
    assert.equal(unlocked.currentKills, 1);
    assert.equal(unlocked.canRecruit, true);
    const recruited = recruitDivinePet(next, contract.speciesId);
    assert.ok(recruited.success);
    assert.equal(recruited.recruitedPet.speciesId, contract.speciesId);
  }
});

test('等级 Boss Lv.50/60/70/80 逐步解锁，满级单人和编队均可实际挑战', async () => {
  const save = saveWithPets(PET_LC_MAX_LEVEL);
  save.player.resources.bossTokens = 100;
  const levels = [50, 60, 70, 80];
  assert.deepEqual(LEVEL_BOSSES.map(boss => boss.requiredLevel), levels);
  for (const [index, level] of levels.entries()) {
    assert.equal(BossService.getLevelBossStatus(level - 1, save.bossRecord).filter(boss => boss.unlocked).length, index);
    assert.equal(BossService.getLevelBossStatus(level, save.bossRecord).filter(boss => boss.unlocked).length, index + 1);
    const id = LEVEL_BOSSES[index].id;
    const solo = await BossService.challengeLevelBoss(save.pets[0], save.player.resources, save.bossRecord, id);
    const team = await challengeLevelBossTeam(save.pets, save.player.resources, save.bossRecord, id);
    assert.ok(solo.success);
    assert.ok(team.success);
    assert.ok(solo.battleResult.turns > 0);
    assert.ok(team.battleResult.turns > 0);
  }
});

test('副本 T9/T10 在 Lv.75/80 解锁，推荐难度始终可达且不超过账户已解锁层级', () => {
  assert.equal(getMaxDungeonTierForPlayerLevel(74), 8);
  assert.equal(getMaxDungeonTierForPlayerLevel(75), 9);
  assert.equal(getMaxDungeonTierForPlayerLevel(PET_LC_MAX_LEVEL), 10);
  assert.equal(getRecommendedDungeonTier(80, 80), 10);
  assert.equal(getRecommendedDungeonTier(80, 15), 3);
  for (const [tier, config] of Object.entries(DUNGEON_TIERS)) {
    assert.ok(config.minLevel <= PET_LC_MAX_LEVEL);
    assert.equal(getRecommendedDungeonTier(config.minLevel, 80), Number(tier));
    assert.equal(getMaxDungeonTierForPlayerLevel(config.minLevel), Number(tier));
  }
});

test('宠物中后期和满级对话在 Lv.60 与 Lv.80 进入对应语料池', () => {
  const pet = saveWithPets().pets[0];
  const veteran = ChatService.buildContextualPool(pet, 60, false);
  const peak = ChatService.buildContextualPool(pet, PET_LC_MAX_LEVEL, false);
  assert.ok(DIALOGUES.growth.veteran.every(line => veteran.includes(line)));
  assert.ok(DIALOGUES.growth.peak.every(line => peak.includes(line)));
  assert.ok(DIALOGUES.growth.peak.every(line => !veteran.includes(line)));
});
