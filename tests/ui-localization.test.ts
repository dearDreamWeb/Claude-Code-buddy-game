import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { setLang, t } from '../src/i18n/index.js';
import { CHANGELOG_EN } from '../src/i18n/changelog.en.js';
import { loadChangelogJson } from '../src/utils/package.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { renderStock } from '../src/services/UtilityService.js';
import { renderNewsList } from '../src/services/NewsService.js';
import { renderWeatherInfo } from '../src/services/LocationService.js';
import type { WeatherInfo } from '../src/services/LocationService.js';
import { CatchupService } from '../src/services/CatchupService.js';
import { OfflineRewardService } from '../src/services/OfflineRewardService.js';
import { printPetCard } from '../src/cli/display.js';
import { printStatusPanel } from '../src/cli/menus/mainMenuUtils.js';
import { calcLevelFromExpForPet, expToLevel } from '../src/core/experience.js';
import { handleFeed } from '../src/cli/menus/petMenuActions.js';
import { showGrowthBoostMenu } from '../src/cli/menus/growthBoostMenu.js';
import { showPetListMenu } from '../src/cli/menus/petListMenu.js';
import { showVersionMenu } from '../src/cli/menus/versionMenu.js';
import { handleStocks } from '../src/cli/menus/stockMenu.js';
import { DEFAULT_STOCKS } from '../src/config/stocks.config.js';
import { getHelpTopics } from '../src/i18n/getHelpTopics.js';
import { getElementLabel } from '../src/config/elements.config.js';
import { mockPrompt, assertPresent } from './testHelpers.js';
import { showEquipmentMenu } from '../src/ui/EquipmentMenu.js';
import { createRelic } from '../src/logic/Equipment.js';

const chinese = /\p{Script=Han}/u;

test('晋阶上限显示储存经验，满级显示 MAX，两个界面均无零分母', () => {
  const oldLog = console.log;
  const output: string[] = [];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      for (const level of [19, 20, 80]) {
        const pet = { ...createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm'), breakthroughStage: level === 80 ? 6 : 0, totalExp: expToLevel(level) + 10 };
        const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
        const progress = calcLevelFromExpForPet(pet);
        output.length = 0;
        printPetCard(pet, { showAscii: false });
        printStatusPanel(save, pet, progress.level, progress.currentExp, progress.neededExp, progress.progress, { consecutiveDays: 1 });
        const expected = level === 80 ? /MAX/ : level === 20 ? (lang === 'zh' ? /晋阶上限（储存 10）/ : /Ascension cap \(10 banked\)/) : /10\/\d+/;
        for (const card of output) {
          assert.match(card, expected);
          assert.doesNotMatch(card, /\b10\/0\b/);
        }
      }
    }
  } finally {
    console.log = oldLog;
    setLang('zh');
  }
});

test('新手引导与帮助同步七属性、光锥等级及实际每日刷新规则', () => {
  try {
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      const elements = t('onboarding.guide.stage2.line8');
      const enhancement = t('onboarding.guide.stage4.enhanceDesc');
      assert.match(elements, lang === 'zh' ? /物理.*冰.*量子.*虚数/ : /Physical.*Ice.*Quantum.*Imaginary/);
      assert.match(enhancement, /Lv\.1.*80/);
      assert.doesNotMatch(enhancement, /\+10/);
      assert.doesNotMatch(enhancement, /晋阶|ascension/i);
      const lightConeHelp = getHelpTopics().equipment.sections.find(section => section.subtitle === (lang === 'zh' ? '光锥' : 'Light cones'));
      assert.match(assertPresent(lightConeHelp).lines.join('\n'), /Lv\.1.*80/);
      assert.doesNotMatch(assertPresent(lightConeHelp).lines.join('\n'), /晋阶|ascend/i);
      assert.match(t('onboarding.guide.stage6.line7'), lang === 'zh' ? /0:00.*4:00/ : /midnight.*04:00/);
      assert.equal(getElementLabel('water'), lang === 'zh' ? '冰' : 'Ice');
      assert.match(JSON.stringify(getHelpTopics().reset), lang === 'zh' ? /0:00.*4:00/ : /midnight.*04:00/);
    }
  } finally {
    setLang('zh');
  }
});

test('股票行情缺少数值或盘口字段时显示占位符并保留有效数据', () => {
  const fields = ['1', '测试股票', '600519', '100.25'];
  fields[10] = '10';
  fields[12] = '-100';
  fields[14] = 'Infinity';
  fields[31] = '0';
  fields[32] = '0';
  const result = renderStock(fields);
  assert.match(result, /测试股票/);
  assert.match(result, /100\.25/);
  assert.match(result, /0%/);
  assert.match(result, /—/);
  assert.doesNotMatch(result, /undefined|NaN|Infinity/);
  assert.doesNotThrow(() => renderStock([]));
});

test('外部新闻和天气接口返回空白或损坏行时仍显示有效行', () => {
  const news = renderNewsList([{ title: 'Valid topic', index: 1 }, null, 7, { link: 'https://example.com/?q=Second' }], 'Test');
  assert.match(news, /Valid topic/);
  assert.match(news, /Second/);
  assert.doesNotMatch(news, /undefined|NaN/);
  assert.doesNotThrow(() => renderNewsList({ items: [] }, 'Malformed response'));
  const weather = { status: 'ok', now: { tmp: 20 }, daily_forecast: [null, 'invalid', { date: '2026-12-27', tmp_max: 22 }] } as unknown as WeatherInfo;
  const forecast = renderWeatherInfo(weather);
  assert.match(forecast, /20°C/);
  assert.match(forecast, /2026-12-27/);
  assert.match(forecast, /22°C/);
  assert.doesNotMatch(forecast, /undefined|NaN/);
});

test('自选股允许删除最后一只并持久化空列表，取消删除没有成功提示', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const output: string[] = [];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    assert.deepEqual(save.stocks, DEFAULT_STOCKS);
    assert.deepEqual(assertPresent(normalizeSaveData({ ...save, stocks: undefined })).stocks, DEFAULT_STOCKS);
    save.stocks = [DEFAULT_STOCKS[0]];
    const answers = ['__remove__', '__cancel__', '__remove__', DEFAULT_STOCKS[0].code, 'back'];
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: answers.shift() }));
    const result = await handleStocks(save, pet);
    const normalized = assertPresent(normalizeSaveData(result));
    assert.deepEqual(normalized.stocks, []);
    assert.doesNotMatch(output.join('\n'), /已从自选列表移除：__cancel__/);
    inquirer.prompt = mockPrompt(([question]) => {
      assert.equal(question.choices.some(choice => choice.value === DEFAULT_STOCKS[0].code), false);
      return { [question.name]: 'back' };
    });
    assert.deepEqual(assertPresent(normalizeSaveData(await handleStocks(normalized, pet))).stocks, []);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('中文喂食反馈显示开心，存档心情仍为 happy', async () => {
  const oldLog = console.log;
  const oldRandom = Math.random;
  const output: string[] = [];
  try {
    setLang('zh');
    console.log = (...args) => output.push(args.map(String).join(' '));
    Math.random = () => 0;
    const pet = createPet(PET_TEMPLATES.rabbit, '兔子', 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    const updated = await handleFeed(save, pet);
    assert.equal(updated.pets[0].mood, 'happy');
    assert.match(output.join('\n'), /开心/);
    assert.doesNotMatch(output.join('\n'), /happy/);
  } finally {
    console.log = oldLog;
    Math.random = oldRandom;
  }
});

test('英文模式下宠物选择、天赋、养成加速和回流挂机奖励均使用英文', async () => {
  const oldLog = console.log;
  const oldPrompt = inquirer.prompt;
  const output: string[] = [];
  try {
    setLang('en');
    console.log = (...args) => output.push(args.map(String).join(' '));
    const pet = createPet(PET_TEMPLATES.warp_jingyuan, '景元', 'mythic', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    save.player.resources.travelerGuides = 5;
    save.player.resources.characterMaterials = 5;
    printPetCard(pet, { showAscii: false });
    const catchup = CatchupService.formatRewards(CatchupService.calculateRewards(10, 20));
    const offline = OfflineRewardService.calculate(pet, 0, 12 * 3600000).rewards;
    output.push(catchup, OfflineRewardService.formatRewards(offline));

    const answers = ['all', 'name', pet.id, 'cancel', 'back', 'player', 'plus1', '', 'pet', pet.id, 'plus1', '', 'back'];
    inquirer.prompt = mockPrompt((questions) => {
      const [question] = questions;
      output.push(JSON.stringify(questions));
      assert.ok(answers.length, 'Unexpected prompt');
      return { [question.name]: answers.shift() };
    });
    await showPetListMenu(save);
    await showGrowthBoostMenu(save);
    assert.equal(answers.length, 0);
    const rendered = output.join('\n');
    assert.match(rendered, /Jing Yuan/);
    assert.match(rendered, /EXP Bonus/);
    assert.match(rendered, /Condensed Aether/);
    assert.match(rendered, /Offline time/);
    assert.doesNotMatch(rendered, chinese);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    setLang('zh');
  }
});

test('英文装备菜单使用本地化目标名、遗器操作和部位标签', async () => {
  const oldLog = console.log;
  const oldPrompt = inquirer.prompt;
  const output: string[] = [];
  try {
    setLang('en');
    console.log = (...args) => output.push(args.map(String).join(' '));
    const pet = createPet(PET_TEMPLATES.rabbit, PET_TEMPLATES.rabbit.name, 'common', 'calm');
    const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
    const relic = createRelic('head', 'crit_set', 3);
    save.inventory.relics.push(relic);
    const answers = [pet.id, 'relic', 'equip', 'head', relic.id, true, 'enhance', relic.id, 0, 'back', 'back'];
    inquirer.prompt = mockPrompt(questions => {
      output.push(JSON.stringify(questions));
      assert.ok(answers.length, 'Unexpected prompt');
      return { [questions[0].name]: answers.shift() };
    });
    await showEquipmentMenu(save);
    assert.equal(answers.length, 0);
    const rendered = output.join('\n');
    assert.match(rendered, /Target: Rabbit/);
    assert.match(rendered, /Change Relics/);
    assert.match(rendered, /Choose slot/);
    assert.match(rendered, /Heart of CRIT/);
    assert.match(rendered, /Main Stat/);
    assert.doesNotMatch(rendered, chinese);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    setLang('zh');
  }
});

test('全部历史版本拥有完整英文条目，英文版版本菜单可查看最新及历史记录', async () => {
  const versions = loadChangelogJson().versions;
  assert.ok(versions.length > 0);
  for (const version of versions) {
    const english = CHANGELOG_EN[version.version];
    assert.ok(english, `Missing translation for ${version.version}`);
    assert.equal(english.features?.length || 0, version.features?.length || 0);
    assert.equal(english.bugfixes?.length || 0, version.bugfixes?.length || 0);
    assert.doesNotMatch(JSON.stringify(english), chinese);
  }
  const oldLog = console.log;
  const oldClear = console.clear;
  const oldPrompt = inquirer.prompt;
  const output: string[] = [];
  try {
    setLang('en');
    console.log = (...args) => output.push(args.map(String).join(' '));
    console.clear = () => {};
    const answers = ['history', 'next', 'full', 'back'];
    inquirer.prompt = mockPrompt(questions => {
      output.push(JSON.stringify(questions));
      assert.ok(answers.length, 'Unexpected prompt');
      return { [questions[0].name]: answers.shift() };
    });
    await showVersionMenu();
    assert.equal(answers.length, 0);
    assert.match(output.join('\n'), /Version history/);
    assert.match(output.join('\n'), /New features/);
    assert.doesNotMatch(output.join('\n'), chinese);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    console.clear = oldClear;
    setLang('zh');
  }
});
