import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { expToLevel } from '../src/core/experience.js';
import { enhanceRelic, enhanceLightCone } from '../src/logic/Equipment.js';
import { challengeEndlessTower } from '../src/services/ChallengeService.js';
import { challengeEndlessTowerTeam } from '../src/services/challengeTeamChallenges.js';
import { calcTowerExtraRewards } from '../src/services/challengeEnemies.js';
import { settleTowerProgress } from '../src/services/challengeUtils.js';
import type { ResourceAmounts } from '../src/types/game.js';

test('无限塔编队跳层首通补发未领取层数，回打低层不会重复领取', async () => {
  const save = createWarpLaneDevSave();
  save.pets = save.pets.map(pet => ({ ...pet, level: 80, totalExp: expToLevel(80), breakthroughStage: 6 }));
  save.inventory.relics = save.inventory.relics.map(relic => enhanceRelic(relic, 15));
  save.inventory.lightCones = save.inventory.lightCones.map(cone => enhanceLightCone({ ...cone, breakthroughStage: 6 }, 80));
  const options = { inventory: save.inventory, allPets: save.pets };
  const initial = structuredClone(save.challengeRecords);
  const expected: ResourceAmounts = {};
  for (let floor = 1; floor <= 5; floor++) {
    for (const [key, amount] of Object.entries(calcTowerExtraRewards(floor, true))) {
      expected[key] = (expected[key] || 0) + amount;
    }
  }

  const jump = await challengeEndlessTowerTeam(save.pets, save.player.resources, save.challengeRecords, 5, options);
  assert.equal(jump.success, true);
  assert.equal(jump.battleResult.winner, 'player');
  assert.equal(jump.firstClear, true);
  assert.deepEqual(jump.settlement.extraRewards, expected);
  assert.deepEqual(jump.updatedChallengeRecords.tower.clearedFloors, [1, 2, 3, 4, 5]);
  assert.equal(jump.updatedChallengeRecords.allTime.towerClears, initial.allTime.towerClears + 1);
  assert.deepEqual(save.challengeRecords, initial);

  const replay = await challengeEndlessTowerTeam(jump.settlement.updatedPets, jump.settlement.newResources, jump.updatedChallengeRecords, 3, options);
  assert.equal(replay.success, true);
  assert.equal(replay.battleResult.winner, 'player');
  assert.equal(replay.firstClear, false);
  assert.deepEqual(replay.settlement.extraRewards, calcTowerExtraRewards(3, false));
  assert.deepEqual(replay.updatedChallengeRecords.tower.clearedFloors, [1, 2, 3, 4, 5]);

  const legacy = { ...initial, tower: { ...initial.tower, highestFloor: 5, clearedFloors: [5] } };
  const catchup = settleTowerProgress(legacy, 3, true);
  assert.equal(catchup.firstClear, true);
  assert.deepEqual(catchup.updatedRecords.tower.clearedFloors, [1, 2, 3, 5]);
  assert.deepEqual(legacy.tower.clearedFloors, [5]);
  const loss = settleTowerProgress(legacy, 6, false);
  assert.equal(loss.firstClear, false);
  assert.deepEqual(loss.extraRewards, {});
  assert.deepEqual(loss.updatedRecords, legacy);

  const solo = await challengeEndlessTower(save.pets[0], save.player.resources, initial, 1, options);
  assert.equal(solo.success, true);
  assert.equal(solo.battleResult.winner, 'player');
  assert.equal(solo.firstClear, true);
  assert.deepEqual(solo.settlement.extraRewards, calcTowerExtraRewards(1, true));
  assert.deepEqual(solo.updatedChallengeRecords.tower.clearedFloors, [1]);
});
