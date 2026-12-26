import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { WarpService } from '../src/services/warpService.js';
import { FIVE_STAR_STANDARD_LC_IDS } from '../src/config/warp/warpCatalog.js';
import { createLightCone } from '../src/logic/Equipment.js';
import { runWarpExchangeFlow } from '../src/cli/menus/warpMenuExchange.js';
import { mockPrompt } from './testHelpers.js';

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

test('跃迁和换票拒绝非整数，自定义兑换输入不会先截断无效文本', async () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.player.resources.starRailPass = 10;
  save.player.resources.crystals = 1000;
  const snapshot = structuredClone(save);
  for (const count of [0, -1, 2.5, Infinity, NaN]) {
    assert.equal(WarpService.pull(save, 'standard', { count }).ok, false);
    assert.equal(WarpService.exchangeTicketsBatch(save, 'pass', count).ok, false);
  }
  assert.deepEqual(save, snapshot);

  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const answers = ['pass', 'custom', '2', ''];
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(async ([question]) => {
      const answer = answers.shift();
      if (question.name === 'n') {
        const input = question as typeof question & {
          filter: (value: string) => string;
          validate: (value: string) => boolean | string;
        };
        for (const invalid of ['2.5', '2abc', '2e1', '0', '1000']) {
          assert.notEqual(input.validate(input.filter(invalid)), true);
        }
        const filtered = input.filter(String(answer));
        assert.equal(input.validate(filtered), true);
        return { n: filtered };
      }
      return { [question.name]: answer };
    });
    const result = await runWarpExchangeFlow(save);
    assert.equal(result.saveData.player.resources.starRailPass, 12);
    assert.equal(result.saveData.player.resources.crystals, 680);
    assert.equal(answers.length, 0);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('满叠影光锥转换为遗器尘埃时仍准确标记限定卡池的歪池和 UP', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.inventory.lightCones = [...FIVE_STAR_STANDARD_LC_IDS, 'warp_lc_dawn'].map(id => createLightCone(id, 5));
  save.player.resources.starRailSpecialPass = 2;
  save.warpState.limitedLc.pity5 = 79;
  const dust = save.player.resources.relicDust;

  const off = WarpService.pull(save, 'limited_lc', { bannerLcId: 'lc_dawn', rng: () => 0.99 });
  assert.equal(off.ok, true);
  assert.equal(off.results[0].kind, 'lc_full');
  assert.equal(off.results[0].isUp, false);
  assert.equal(off.results[0].isOffBanner, true);
  assert.equal(off.saveData.warpState.limitedLc.guaranteeNext, true);
  assert.equal(off.saveData.player.resources.relicDust, dust + 50);

  off.saveData.warpState.limitedLc.pity5 = 79;
  const up = WarpService.pull(off.saveData, 'limited_lc', { bannerLcId: 'lc_dawn', rng: () => 0.99 });
  assert.equal(up.ok, true);
  assert.equal(up.results[0].kind, 'lc_full');
  assert.equal(up.results[0].isUp, true);
  assert.equal(up.results[0].isOffBanner, false);
  assert.equal(up.saveData.warpState.limitedLc.guaranteeNext, false);
  assert.equal(up.saveData.player.resources.relicDust, dust + 100);
});
