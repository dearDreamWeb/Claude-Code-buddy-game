import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { createRun, recordNodeReward } from '../src/services/simulatedUniverse/RunService.js';
import { createSimUniverseState, currentSuPeriodKey } from '../src/services/simulatedUniverse/StateService.js';
import { getProgress } from '../src/config/simulatedUniverse/nodeMap.js';
import { runLoop } from '../src/cli/menus/simulatedUniverse/runLoop.js';
import { showSimUniverseMenu } from '../src/cli/menus/simulatedUniverse/mainEntry.js';
import { handleEventNode, handleRestNode } from '../src/cli/menus/simulatedUniverse/nodeHandlers.js';
import { promptBlessingPick } from '../src/cli/menus/simulatedUniverse/blessingPicker.js';
import { generatePlanarOrnament } from '../src/services/simulatedUniverse/RewardService.js';
import { countBlessingsByPath, getRandomBlessing } from '../src/services/simulatedUniverse/BlessingService.js';
import { isMainMenuSignal, MAIN_MENU_SIGNAL, persistPromptSaveContext, setPromptSaveStorage, consumeLastPromptSavedData } from '../src/cli/menuUtils.js';
import { mockPrompt, immediateTimeout, assertPresent } from './testHelpers.js';
import type { SaveData } from '../src/types/game.js';
import type { SuNodeType, SuRun } from '../src/types/simUniverse.js';
import { expToLevel } from '../src/core/experience.js';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { enhanceRelic, enhanceLightCone } from '../src/logic/Equipment.js';

test('模拟宇宙命途专属祝福保留命途并计入回响进度', () => {
  const blessing = getRandomBlessing('path_normal', 'hunt');
  assert.ok(blessing);
  assert.equal(blessing.path, 'hunt');
  assert.equal(countBlessingsByPath([blessing]).hunt, 1);
});

function makeSave() {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.simUniverseState = { ...createSimUniverseState(), periodKey: currentSuPeriodKey() };
  return save;
}

function runWithOnlyNode(type: SuNodeType) {
  const run = createRun('hunt');
  let pending = true;
  for (const world of run.nodeMap.worlds) {
    for (const node of world.nodes) {
      node.completed = !(pending && node.type === type);
      if (!node.completed) pending = false;
    }
  }
  assert.equal(pending, false);
  return run;
}

test('模拟宇宙事件、祝福和休整选择不会显示导致自动购买的返回选项', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldRandom = Math.random;
  const run = createRun('hunt');
  const initial = structuredClone(run);
  try {
    console.log = () => {};
    Math.random = () => 0;
    inquirer.prompt = mockPrompt(([question]) => {
      const options = question.choices.map(choice => choice.value);
      assert.ok(!options.includes('back'));
      assert.ok(options.includes(MAIN_MENU_SIGNAL));
      return { action: MAIN_MENU_SIGNAL };
    });
    const event = await handleEventNode(run);
    assert.equal(event.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(event.run, initial);

    const rest = await handleRestNode(run);
    assert.equal(rest.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(rest.run, initial);

    const blessing = assertPresent(getRandomBlessing('path_normal', 'hunt'));
    assert.equal((await promptBlessingPick([blessing])).signal, MAIN_MENU_SIGNAL);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    Math.random = oldRandom;
  }
});

test('模拟宇宙完成战斗和休整后等待回车时退出，保存已结算的节点', async () => {
  const save = createWarpLaneDevSave();
  save.simUniverseState = { ...createSimUniverseState(), periodKey: currentSuPeriodKey() };
  save.pets = save.pets.map(pet => ({ ...pet, level: 80, totalExp: expToLevel(80), breakthroughStage: 6 }));
  save.inventory.relics = save.inventory.relics.map(relic => enhanceRelic(relic, 15));
  save.inventory.lightCones = save.inventory.lightCones.map(cone => enhanceLightCone({ ...cone, breakthroughStage: 6 }, 80));
  const pet = save.pets[0];
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    for (const type of ['battle', 'rest'] as const) {
      const run = runWithOnlyNode(type);
      if (type === 'rest') run.carryState = { [pet.id]: { currentHp: 1, currentMp: 0 } };
      inquirer.prompt = mockPrompt(async ([question]) => {
        if (question.name === '_') {
          assert.equal(await persistPromptSaveContext(), true);
          throw interrupted;
        }
        const choices = question.choices.map(choice => choice.value);
        const pick = choices.includes('enter') ? 'enter' : choices.includes('heal') ? 'heal' : 0;
        return { [question.name]: pick };
      });
      await assert.rejects(runLoop(run, save.pets, save), error => error === interrupted);
      const storedRun: SuRun = assertPresent(assertPresent(saved as SaveData | null).simUniverseState?.activeRun);
      assert.equal(getProgress(storedRun.nodeMap).done, getProgress(storedRun.nodeMap).total);
      if (type === 'battle') {
        assert.ok(storedRun.totalSuPoints > 0);
        assert.ok(storedRun.blessings.length > 0);
      } else {
        assert.equal(storedRun.carryState, null);
      }
    }
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙交易站购买后退出和重新进入，保留扣款、奇物与商品售罄状态', async () => {
  const save = makeSave();
  const run = runWithOnlyNode('trade');
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : { type: 'curio', index: 0 } };
    });
    await assert.rejects(runLoop(run, save.pets, save), error => error === interrupted);
    const storedRun = assertPresent(assertPresent(saved as SaveData | null).simUniverseState?.activeRun);
    const offer = assertPresent(storedRun.tradeOffer);
    assert.equal(storedRun.gold, run.gold - offer.slots[0].price);
    assert.equal(storedRun.curios.length, 1);
    assert.equal(offer.slots[0].sold, true);
    assert.notEqual(getProgress(storedRun.nodeMap).done, getProgress(storedRun.nodeMap).total);

    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : MAIN_MENU_SIGNAL }));
    const returned = await runLoop(storedRun, save.pets, save);
    assert.equal(returned.signal, MAIN_MENU_SIGNAL);
    assert.deepEqual(returned.run.tradeOffer, offer);
    assert.equal(returned.run.gold, storedRun.gold);

    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: question.choices.some(choice => choice.value === 'enter') ? 'enter' : { type: 'leave' } }));
    const finished = await runLoop(returned.run, save.pets, save);
    assert.equal(finished.completed, true);
    assert.equal(finished.run.tradeOffer, undefined);
    assert.equal(finished.run.curios.length, 1);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙普通节点和首领战失败时停止探索，不把失败节点计为通关', async () => {
  const save = makeSave();
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const oldRandom = Math.random;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    Math.random = () => 0.99;
    inquirer.prompt = mockPrompt(async ([q]) => {
      if (q.name === 'action') {
        assert.ok(q.choices.some(c => c.value === 'enter'), '战败后应立即结束');
        return { action: 'enter' };
      }
      return { [q.name]: '' };
    });
    for (const bossOnly of [false, true]) {
      const run = createRun('abundance', {}, { difficultyId: 'IV' });
      if (bossOnly) {
        for (const world of run.nodeMap.worlds) {
          for (const node of world.nodes) node.completed = node.type !== 'boss';
        }
      }
      const before = getProgress(run.nodeMap).done;
      const result = await runLoop(run, save.pets, save);
      assert.equal(result.failed, true);
      assert.equal(result.completed, false);
      assert.equal(getProgress(result.run.nodeMap).done, before);
    }
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    Math.random = oldRandom;
  }
});

test('模拟宇宙战败结算等待确认时退出，不会重新开始已失败的探索', async () => {
  const save = makeSave();
  assert.ok(save.simUniverseState);
  save.simUniverseState.activeRun = createRun('abundance', {}, { difficultyId: 'IV' });
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const oldRandom = Math.random;
  const interrupted = new Error('QA interrupt');
  let saved: SaveData | null = null;
  try {
    console.log = () => {};
    globalThis.setTimeout = immediateTimeout;
    Math.random = () => 0.99;
    setPromptSaveStorage({ save: data => { saved = structuredClone(data); return true; } });
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { [question.name]: question.choices.some(choice => choice.value === 'continue') ? 'continue' : 'enter' };
    });
    await assert.rejects(showSimUniverseMenu(save), error => error === interrupted);
    const state = assertPresent(assertPresent(saved as SaveData | null).simUniverseState);
    assert.equal(state.activeRun, null);
    assert.equal(state.totalRuns, 1);
    assert.equal(state.bestBossCleared, false);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
    Math.random = oldRandom;
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
  }
});

test('模拟宇宙节点金币、经验、积分和饰品记录并在通关时发放', async () => {
  const save = makeSave();
  const item = generatePlanarOrnament(1);
  const run = recordNodeReward(createRun('hunt'), { gold: 70, exp: 40, suPoints: 50, items: [item] });
  assert.equal(run.gold, 370);
  assert.equal(run.totalSuPoints, 50);
  for (const world of run.nodeMap.worlds) for (const node of world.nodes) node.completed = true;
  assert.ok(save.simUniverseState);
  save.simUniverseState.activeRun = run;
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(async ([q]) => ({ [q.name]: q.name === 'action' ? 'continue' : '' }));
    const result = await showSimUniverseMenu(save);
    assert.ok(!isMainMenuSignal(result));
    assert.ok(result.simUniverseState);
    assert.equal(result.simUniverseState.activeRun, null);
    assert.equal(result.simUniverseState.weeklyScore, 550);
    assert.equal(result.simUniverseState.bestBossCleared, true);
    assert.ok(result.inventory.relics.some(relic => relic.id === item.id));
    assert.ok(result.pets[0].totalExp > save.pets[0].totalExp);
    assert.ok(result.player.playerTotalExp > save.player.playerTotalExp);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
