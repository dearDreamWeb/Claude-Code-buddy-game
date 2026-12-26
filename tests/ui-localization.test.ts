import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { setLang, t } from '../src/i18n/index.js';
import { CHANGELOG_EN } from '../src/i18n/changelog.en.js';
import { loadChangelogJson } from '../src/utils/package.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPlayer, createPet, createSaveDataFromPets } from '../src/models/SaveData.js';
import { renderStock } from '../src/services/UtilityService.js';
import { CatchupService } from '../src/services/CatchupService.js';
import { OfflineRewardService } from '../src/services/OfflineRewardService.js';
import { printPetCard } from '../src/cli/display.js';
import { handleFeed } from '../src/cli/menus/petMenuActions.js';
import { showGrowthBoostMenu } from '../src/cli/menus/growthBoostMenu.js';
import { showPetListMenu } from '../src/cli/menus/petListMenu.js';
import { showVersionMenu } from '../src/cli/menus/versionMenu.js';
import { getHelpTopics } from '../src/i18n/getHelpTopics.js';
import { getElementLabel } from '../src/config/elements.config.js';
import { mockPrompt } from './testHelpers.js';

const chinese = /\p{Script=Han}/u;

test('新手引导与帮助同步七属性、光锥等级及实际每日刷新规则', () => {
  try {
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      const elements = t('onboarding.guide.stage2.line8');
      const enhancement = t('onboarding.guide.stage4.enhanceDesc');
      assert.match(elements, lang === 'zh' ? /物理.*冰.*量子.*虚数/ : /Physical.*Ice.*Quantum.*Imaginary/);
      assert.match(enhancement, /Lv\.1.*80/);
      assert.doesNotMatch(enhancement, /\+10/);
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
