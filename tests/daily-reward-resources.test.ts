import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { DAILY_BATTLE_TARGET } from '../src/config/game.config.js';
import { createPlayer, createPet, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { DailyService } from '../src/services/DailyService.js';
import { CatchupService } from '../src/services/CatchupService.js';
import { isConsecutiveDay, todayStr } from '../src/utils/time.js';
import { ResourceService } from '../src/services/ResourceService.js';
import { showDailyMenu } from '../src/cli/menus/dailyMenu.js';
import { isMainMenuSignal, ensureMenuPrompts, setPromptSaveStorage } from '../src/cli/menuUtils.js';
import { runMainMenu } from '../src/cli/menus/mainMenu.js';
import { LocalStorage } from '../src/storage/LocalStorage.js';
import { assertPresent, mockPrompt } from './testHelpers.js';

test('夏令时跨日签到和七日回流按日历天数正确结算', () => {
  const previousTz = process.env.TZ;
  const originalDate = Date;
  try {
    process.env.TZ = 'America/New_York';
    let clock = new originalDate(2026, 2, 9, 12).getTime();
    globalThis.Date = new Proxy(originalDate, {
      construct(target, args, newTarget) { return Reflect.construct(target, args.length ? args : [clock], newTarget); },
      get(target, key, receiver) { return key === 'now' ? () => clock : Reflect.get(target, key, receiver); },
    });
    const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    for (const [month, day, previous, sevenDaysAgo] of [[2, 9, '2026-03-08', '2026-03-02'], [10, 2, '2026-11-01', '2026-10-26']] as const) {
      clock = new originalDate(2026, month, day, 12).getTime();
      assert.equal(isConsecutiveDay(previous, todayStr()), true);
      save.daily.date = previous;
      save.player.lastLoginDate = previous;
      save.player.consecutiveLoginDays = 4;
      assert.equal(DailyService.checkNewDay(save).updatedPlayer.consecutiveLoginDays, 5);
      save.player.lastLoginDate = sevenDaysAgo;
      assert.deepEqual(CatchupService.checkEligibility(save), { eligible: true, absentDays: 7 });
    }
  } finally {
    globalThis.Date = originalDate;
    if (previousTz === undefined) delete process.env.TZ;
    else process.env.TZ = previousTz;
  }
});

test('每日首次互动奖励只将数字资源写入存档', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  const initial = { ...save.player.resources };
  for (const action of ['firstChat', 'firstFeed', 'firstTrain'] as const) {
    const result = DailyService.markFirstAction(save.daily, action);
    assert.equal(typeof result.message, 'string');
    save.daily = result.updatedDaily;
    save.player.resources = ResourceService.add(save.player.resources, assertPresent(result.reward));
    assert.equal(DailyService.markFirstAction(save.daily, action).reward, null);
  }
  assert.deepEqual(save.player.resources, {
    ...initial, gold: initial.gold + 60, food: initial.food + 1,
    trainingTickets: initial.trainingTickets + 1,
  });
  const expected = assertPresent(normalizeSaveData(save)).player.resources;
  const legacy = { ...save.player.resources, message: '0First feed reward' };
  // @ts-expect-error 人为构造历史版本混入提示文字的存档
  save.player.resources = legacy;
  assert.deepEqual(assertPresent(normalizeSaveData(save)).player.resources, expected);
  assert.equal(legacy.message, '0First feed reward');
});

test('超过每日战斗目标后仍可领取奖励，领取后不会再次出现', async () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.daily.checkedIn = true;
  save.daily.battleCount = DAILY_BATTLE_TARGET + 1;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const output: string[] = [];
  try {
    console.log = (...args) => { output.push(args.map(String).join(' ')); };
    inquirer.prompt = mockPrompt(([question]) => {
      assert.ok(question.choices.some(choice => choice.value === 'battle_reward'));
      return { action: 'battle_reward' };
    });
    const next = await showDailyMenu(save);
    assert.ok(!isMainMenuSignal(next));
    assert.equal(next.daily.battleRewardClaimed, true);
    assert.equal(next.player.resources.gold, save.player.resources.gold + 100);
    assert.equal(next.player.resources.trainingTickets, save.player.resources.trainingTickets + 2);
    assert.ok(output.some(line => line.includes(`${DAILY_BATTLE_TARGET + 1}/${DAILY_BATTLE_TARGET}`)));
    assert.ok(output.every(line => !line.includes('{progress}')));

    inquirer.prompt = mockPrompt(([question]) => {
      assert.ok(!question.choices.some(choice => choice.value === 'battle_reward'));
      return { action: 'back' };
    });
    const again = await showDailyMenu(next);
    assert.ok(!isMainMenuSignal(again));
    assert.deepEqual(again.player.resources, next.player.resources);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('主菜单停留至下一天后进入每日任务，可以重新签到并保存新一天进度', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-daily-test-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const storage = new LocalStorage(path.join(dir, 'save.json'));
  const OriginalDate = Date;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldClear = console.clear;
  let clock = new OriginalDate(2026, 11, 26, 23, 59).getTime();
  globalThis.Date = new Proxy(OriginalDate, {
    construct(target, args, newTarget) {
      return Reflect.construct(target, args.length ? args : [clock], newTarget);
    },
    get(target, key, receiver) {
      return key === 'now' ? () => clock : Reflect.get(target, key, receiver);
    },
  });
  const stop = new Error('QA stop');
  try {
    console.log = () => {};
    console.clear = () => {};
    const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    save.daily.checkedIn = true;
    assert.equal(await storage.save(save), true);
    ensureMenuPrompts();
    let rootVisits = 0;
    inquirer.prompt = mockPrompt(([question]) => {
      const options = question.choices.map(choice => choice.value);
      if (options.includes('pet') && options.includes('exit')) {
        if (rootVisits++) throw stop;
        clock = new OriginalDate(2026, 11, 27, 5, 0).getTime();
        return { action: 'daily' };
      }
      assert.ok(options.includes('checkin'));
      return { action: 'checkin' };
    });
    await assert.rejects(runMainMenu(save, storage), error => error === stop);
    const stored = assertPresent(await storage.load({ readOnly: true }));
    assert.equal(stored.daily.date, '2026-12-27');
    assert.equal(stored.daily.checkedIn, true);
    assert.equal(stored.player.consecutiveLoginDays, 2);
    assert.equal(stored.player.totalLoginDays, 2);
    assert.equal(stored.pets[0].companionDays, pet.companionDays + 1);
  } finally {
    globalThis.Date = OriginalDate;
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    console.clear = oldClear;
    setPromptSaveStorage(null);
  }
});
