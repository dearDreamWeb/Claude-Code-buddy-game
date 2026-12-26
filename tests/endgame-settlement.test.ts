import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { ENDGAME_MODES } from '../src/config/endgame/modesCatalog.js';
import { runEndgameMode } from '../src/services/endgameBattleService.js';

test('虚构叙事返回与其他终局模式一致的结算资源', async () => {
  const pets = ['rabbit', 'rat'].map(id => createPet(PET_TEMPLATES[id], id, 'common', 'calm'));
  const save = createSaveDataFromPets(createPlayer('Test'), pets);
  const result = await runEndgameMode('fiction', save, pets, async () => {});
  assert.ok(result.ok);
  assert.deepEqual(result.newResources, result.resources);
  assert.equal(result.newResources.stamina, save.player.resources.stamina - ENDGAME_MODES.fiction.staminaCost);
});
