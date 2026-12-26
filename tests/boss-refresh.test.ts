import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { BossService } from '../src/services/BossService.js';
import { handleDailyBoss, handleWeeklyBoss } from '../src/cli/menus/bossMenu.js';
import { mockPrompt } from './testHelpers.js';

test('每日及周本 Boss 在确认挑战前刷新时，单人和编队均需重新确认新对手', async () => {
  const oldNow = Date.now;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    for (const weekly of [false, true]) {
      for (const team of [false, true]) {
        const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
        const pets = team ? [pet, createPet(PET_TEMPLATES.rabbit, 'Second', 'common', 'calm')] : [pet];
        const save = createSaveDataFromPets(createPlayer('Test'), pets);
        const pickBoss = weekly ? BossService.getWeeklyBoss : BossService.getDailyBoss;
        let reset = new Date(2026, 11, weekly ? 28 : 27, 4).getTime();
        for (let attempt = 0; attempt < 20 && pickBoss(save.bossRecord, reset - 1).id === pickBoss(save.bossRecord, reset).id; attempt++) {
          const next = new Date(reset);
          next.setDate(next.getDate() + (weekly ? 7 : 1));
          reset = next.getTime();
        }
        assert.notEqual(pickBoss(save.bossRecord, reset - 1).id, pickBoss(save.bossRecord, reset).id);
        Date.now = () => reset - 1;
        inquirer.prompt = mockPrompt(([question]) => {
          if (question.name === 'confirm') {
            Date.now = () => reset;
            return { confirm: true };
          }
          return { _: '' };
        });
        const handler = weekly ? handleWeeklyBoss : handleDailyBoss;
        const result = await handler(save, pet, 1, save.bossRecord, () => async () => {
          assert.fail('过期确认不应开始战斗');
        });
        assert.deepEqual(result, save);
      }
    }
  } finally {
    Date.now = oldNow;
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
