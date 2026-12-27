import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { showDungeonMenu } from '../src/cli/menus/dungeonMenu.js';
import { DUNGEON_CONFIGS, getDungeonDisplayText } from '../src/services/dungeonConfig.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { setLang, t } from '../src/i18n/index.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { mockPrompt } from './testHelpers.js';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { printTeamArchetypeBossHint } from '../src/cli/menus/printTeamArchetype.js';

test('材料副本的难度选择在中英文界面正常显示', async () => {
  const previousPrompt = inquirer.prompt;
  const previousLog = console.log;
  const pet = createPet(PET_TEMPLATES.rabbit, 'Test Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);

  try {
    console.log = () => {};
    for (const language of ['zh', 'en']) {
      setLang(language);
      let step = 0;
      inquirer.prompt = mockPrompt(async ([question]) => {
        step++;
        if (step === 1) return { action: 'material' };
        if (step === 2) {
          const expDungeon = question.choices.find(choice => choice.value === 'exp_ruins');
          assert.ok(expDungeon);
          assert.match(expDungeon.name, language === 'zh' ? /经验秘境/ : /EXP Realm/);
          return { dungeonId: 'exp_ruins' };
        }
        if (step === 3) {
          assert.equal(question.name, 'tier');
          const tiers = question.choices.filter(choice => typeof choice.value === 'number' && choice.value >= 1 && choice.value <= 10);
          assert.equal(tiers.length, 10);
          assert.ok(tiers[0].name.includes(t('dungeon.recommended')));
          assert.ok(tiers[9].disabled);
          return { tier: 0 };
        }
        return { action: 'back' };
      });
      assert.equal(await showDungeonMenu(save, pet, () => async () => {}), save);
      assert.equal(step, 4);
    }
  } finally {
    inquirer.prompt = previousPrompt;
    console.log = previousLog;
    setLang('zh');
  }
});

test('英文副本和 Boss 编队建议显示角色的英文名称', async () => {
  const previousPrompt = inquirer.prompt;
  const previousLog = console.log;
  const output: string[] = [];
  try {
    setLang('en');
    for (const dungeon of Object.values(DUNGEON_CONFIGS)) {
      assert.doesNotMatch(getDungeonDisplayText(dungeon, 'name'), /\p{Script=Han}/u);
      assert.doesNotMatch(getDungeonDisplayText(dungeon, 'description'), /\p{Script=Han}/u);
    }
    const save = createWarpLaneDevSave();
    const pet = save.pets[0];
    console.log = (...args) => output.push(args.map(String).join(' '));
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: 'back' }));
    await showDungeonMenu(save, pet, () => async () => {});
    printTeamArchetypeBossHint(save);
    assert.match(output.join('\n'), /Jing Yuan Lv\.45/);
    assert.match(output.join('\n'), /Main DPS (?:Jing Yuan|Sparkle|Robin|Aventurine)/);
    assert.doesNotMatch(output.join('\n'), /景元|花火|知更鸟|砂金/);
  } finally {
    inquirer.prompt = previousPrompt;
    console.log = previousLog;
    setLang('zh');
  }
});
