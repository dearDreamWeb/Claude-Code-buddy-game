import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { POOL_TYPES } from '../src/config/warp/warpCatalog.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { runWarpPoolFlow } from '../src/cli/menus/warpMenuPool.js';
import { runWarpExchangeFlow } from '../src/cli/menus/warpMenuExchange.js';
import { showUtilityMenu } from '../src/cli/menus/utilityMenu.js';
import { showFortuneMenu } from '../src/cli/menus/fortuneMenu.js';
import { handleOfflineReward } from '../src/cli/menus/mainMenuUtils.js';
import { showSettingsMenu } from '../src/cli/menus/settingsMenu.js';
import { setLang } from '../src/i18n/index.js';
import { MAIN_MENU_SIGNAL, consumeLastPromptSavedData, persistPromptSaveContext, setPromptSaveStorage } from '../src/cli/menuUtils.js';
import type { SaveData } from '../src/types/game.js';
import { mockPrompt, assertPresent } from './testHelpers.js';

function makeSave() {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.player.resources.starRailPass = 10;
  save.player.resources.crystals = 1000;
  return save;
}

async function simulateMenu<T>(play: () => Promise<T>, choices: (string | number)[]) {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  let saved: SaveData | undefined;
  setPromptSaveStorage({ save: async data => { saved = data; return true; } });
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (!choices.length) throw new Error('Unexpected prompt');
      const value = choices.shift();
      if (question.name === '_' || value === MAIN_MENU_SIGNAL) {
        assert.equal(await persistPromptSaveContext(), true);
      }
      return { [question.name]: value };
    });
    const result = await play();
    assert.equal(choices.length, 0);
    return { saved: assertPresent(saved), result };
  } finally {
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
}

test('跃迁与兑换完成后，等待回车时退出可保存刚获得的道具和资源', async () => {
  const save = makeSave();
  const pulled = await simulateMenu(() => runWarpPoolFlow(save, POOL_TYPES.standard), [1, '']);
  assert.equal(pulled.saved.player.resources.starRailPass, 9);
  assert.equal(pulled.saved.warpHistory.length, 1);
  assert.deepEqual(pulled.saved.warpHistory, pulled.result.saveData.warpHistory);

  const exchanged = await simulateMenu(() => runWarpExchangeFlow(save), ['pass', 1, '']);
  assert.equal(exchanged.saved.player.resources.crystals, 840);
  assert.equal(exchanged.saved.player.resources.starRailPass, 11);
});

test('在工具菜单添加食物选项后直接返回主菜单会保留修改', async () => {
  const save = makeSave();
  const { saved, result } = await simulateMenu(
    () => showUtilityMenu(save), ['eat', 'add', 'QA Meal', MAIN_MENU_SIGNAL],
  );
  assert.equal(result, MAIN_MENU_SIGNAL);
  assert.ok(saved.settings.todayEatChoices?.includes('QA Meal'));
});

test('祈福、挂机结算与语言切换在结果确认界面退出时保存本次操作', async () => {
  const save = makeSave();
  save.offlineRewardPending = true;
  save.offlineRewardMillis = 3600000;

  const fortune = await simulateMenu(() => showFortuneMenu(save), ['']);
  assert.equal(fortune.saved.fortuneStatus?.drawn, true);
  assert.deepEqual(fortune.saved.fortuneStatus, fortune.result.fortuneStatus);

  const offline = await simulateMenu(() => handleOfflineReward(save), ['']);
  assert.equal(offline.saved.offlineRewardPending, false);
  assert.equal(offline.saved.offlineRewardMillis, 0);
  assert.deepEqual(offline.saved.player.resources, offline.result.player.resources);

  try {
    const settings = await simulateMenu(() => showSettingsMenu(save), ['language', 'en', '', 'back']);
    assert.equal(settings.saved.settings.language, 'en');
  } finally {
    setLang('zh');
  }
});
