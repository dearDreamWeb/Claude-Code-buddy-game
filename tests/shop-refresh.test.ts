import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { getMysteryMerchant, purchaseMysteryItem } from '../src/services/ShopService.js';
import { showShopMenu } from '../src/cli/menus/shopMenu.js';
import { isMainMenuSignal } from '../src/cli/menuUtils.js';
import { assertPresent, mockPrompt } from './testHelpers.js';

test('神秘商人跨刷新时间购买时先刷新并重新确认，避免按未展示的价格扣款', async () => {
  const oldNow = Date.now;
  const oldRandom = Math.random;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    Date.now = () => new Date(2026, 11, 27, 3, 59).getTime();
    Math.random = () => 0;
    const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    save.player.resources.gold = 1000;
    const displayed = getMysteryMerchant({}, 1);
    const original = assertPresent(displayed.items.find(item => item.id === 'mys_food_30'));
    assert.equal(original.cost.gold, 165);
    save.shopStatus = displayed.shopStatus;

    let purchases = 0;
    let sections = 0;
    inquirer.prompt = mockPrompt(([question]) => {
      if (question.name === 'action') return { action: sections++ ? 'back' : 'mystery' };
      if (purchases === 2) return { itemId: 'back' };
      assert.ok(question.choices.some(choice => choice.value === original.id));
      if (purchases++ === 0) {
        Date.now = () => new Date(2026, 11, 27, 4, 1).getTime();
        Math.random = () => 0.99;
        const stale = purchaseMysteryItem(save.player.resources, displayed.shopStatus, original.id, 1);
        assert.equal(stale.success, false);
        assert.notEqual(stale.shopStatus?.mysteryPeriod, displayed.shopStatus.mysteryPeriod);
      }
      return { itemId: original.id };
    });

    const next = await showShopMenu(save);
    assert.ok(!isMainMenuSignal(next));
    const refreshed = getMysteryMerchant(next.shopStatus, 1);
    const purchased = assertPresent(refreshed.items.find(item => item.id === original.id));
    assert.equal(purchased.purchased, true);
    assert.equal(purchased.cost.gold, 230);
    assert.equal(next.player.resources.gold, 1000 - purchased.cost.gold);
    assert.equal(next.player.resources.food, save.player.resources.food + 30);
  } finally {
    Date.now = oldNow;
    Math.random = oldRandom;
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
