import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { WarpService } from '../src/services/warpService.js';

test('限定跃迁保底只更新对应卡池且按票和星琼准确扣款', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.player.resources.starRailSpecialPass = 1;
  save.player.resources.crystals = 160;
  save.warpState.limitedChar.pity5 = 89;
  save.warpState.standard.pity5 = 12;

  const first = WarpService.pull(save, 'limited_char', { bannerCharId: 'jingyuan', rng: () => 0.99 });
  assert.equal(first.ok, true);
  assert.equal(first.results[0].isOffBanner, true);
  assert.equal(first.saveData.warpState.limitedChar.guaranteeNext, true);
  assert.equal(first.saveData.warpState.limitedChar.pity5, 0);
  assert.equal(first.saveData.warpState.standard.pity5, 12);
  assert.equal(first.saveData.player.resources.starRailSpecialPass, 0);
  assert.equal(first.saveData.player.resources.crystals, 160);
  assert.equal(save.warpState.limitedChar.pity5, 89);

  first.saveData.warpState.limitedChar.pity5 = 89;
  const second = WarpService.pull(first.saveData, 'limited_char', { bannerCharId: 'jingyuan', rng: () => 0.99 });
  assert.equal(second.ok, true);
  assert.equal(second.results[0].speciesId, 'warp_jingyuan');
  assert.equal(second.saveData.warpState.limitedChar.guaranteeNext, false);
  assert.equal(second.saveData.player.resources.crystals, 0);
  assert.equal(second.saveData.warpHistory.length, 2);
});
