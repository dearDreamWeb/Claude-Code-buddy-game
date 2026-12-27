import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPet, createPlayer, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { calcBonds } from '../src/services/BondService.js';
import { createRelic, enhanceRelic, createLightCone, enhanceLightCone, calcLCEnhancedStats } from '../src/logic/Equipment.js';
import { equipRelic } from '../src/logic/EquipManager.js';
import { handleEnhanceRelic } from '../src/ui/relicHandlers.js';
import { fmtStat, printRelicDetail } from '../src/ui/equipUtils.js';
import { formatStat } from '../src/cli/menus/bagUtils.js';
import { calcEnhanceCost } from '../src/services/RelicService.js';
import { showTeamPresetMenu } from '../src/cli/menus/teamMenuExtras.js';
import { showPetListMenu } from '../src/cli/menus/petListMenu.js';
import { showLightConeMenu } from '../src/ui/lightConeMenu.js';
import { showLightConeBag } from '../src/cli/menus/bagLightConeMenu.js';
import { consumeLastPromptSavedData, persistPromptSaveContext, setPromptSaveStorage } from '../src/cli/menuUtils.js';
import { mockPrompt, assertPresent } from './testHelpers.js';
import type { SaveData } from '../src/types/game.js';

function makePet(id: string) {
  return createPet(PET_TEMPLATES[id], id, 'common', 'calm');
}

test('旧属性宠物新建和读档后使用规范属性，三个共鸣及纯系组合正常计算', () => {
  assert.equal(makePet('ox').element, 'ice');
  const pet = makePet('rabbit');
  for (const [legacy, canonical, bondId, stat, amount] of [
    ['water', 'ice', 'water_resonance', 'hp_pct', 0.1],
    ['light', 'quantum', 'light_resonance', 'effect_hit', 0.1],
    ['dark', 'imaginary', 'dark_resonance', 'crit_dmg', 0.15],
  ] as const) {
    const pets = [{ ...pet, element: legacy }, { ...makePet('rat'), element: canonical }, { ...makePet('tiger'), element: canonical }];
    const before = calcBonds(pets);
    const save = assertPresent(normalizeSaveData(createSaveDataFromPets(createPlayer('Test'), pets)));
    const after = calcBonds(save.pets);
    assert.deepEqual(after.totalBonus, before.totalBonus);
    assert.ok(after.activeBonds.some(bond => bond.id === bondId));
    assert.equal(after.activeBonds.find(bond => bond.id === bondId)?.bonus[stat], amount);
    assert.ok(after.activeBonds.some(bond => bond.id === 'mono_element_line'));
  }
});

test('三星与四星遗器强化选项遵循星级上限，非法目标不会扣除材料', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const output: string[] = [];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    for (const [stars, cap] of [[3, 9], [4, 12]]) {
      // 兼容已有非 3 级整倍数的遗器。
      const relic = enhanceRelic(createRelic('head', 'grand_duke', stars), cap - 1);
      const pet = makePet('rabbit');
      const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
      save.inventory.relics = [relic];
      save.player.resources = { ...save.player.resources, gold: 10000, relicDust: 1000 };
      const equipped = equipRelic(pet, relic.id, save.inventory);
      assert.ok(equipped.success);
      save.pets = [equipped.updatedPet];
      const cost = calcEnhanceCost(relic, cap);
      assert.ok(cost.gold > 0 && cost.relicDust > 0);
      for (const target of [cap + 3, cap]) {
        inquirer.prompt = mockPrompt(([question]) => {
          if (question.name === 'relicId') return { relicId: relic.id };
          assert.deepEqual(question.choices.filter(choice => typeof choice.value === 'number' && choice.value > 0).map(choice => choice.value), [cap]);
          return { targetLevel: target };
        });
        const result: SaveData = assertPresent(normalizeSaveData(await handleEnhanceRelic(save, equipped.updatedPet)));
        assert.equal(result.inventory.relics[0].level, target === cap ? cap : cap - 1);
        assert.equal(result.player.resources.gold, 10000 - (target === cap ? cost.gold : 0));
        assert.equal(result.player.resources.relicDust, 1000 - (target === cap ? cost.relicDust : 0));
      }
      printRelicDetail(relic);
      assert.match(output.join('\n'), new RegExp(`${cap - 1}/${cap}`));
    }
    for (const stat of ['break_dmg', 'toughness_eff', 'action_delay']) {
      assert.match(formatStat(stat, 3.2), /3\.2%/);
      assert.match(fmtStat(stat, 3.2), /3\.2%/);
    }
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('编队方案保存与应用后立即中断，已确认的结果会存档', async () => {
  const pets = [makePet('rabbit'), makePet('rat')];
  const save = createSaveDataFromPets(createPlayer('Test'), pets);
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const interrupted = new Error('QA interrupt');
  let snapshot: SaveData | undefined;
  try {
    console.log = () => {};
    setPromptSaveStorage({ save: data => { snapshot = structuredClone(data); return true; } });
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { [question.name]: question.name === 'action' ? 'save' : 'Saved squad' };
    });
    await assert.rejects(showTeamPresetMenu(save), interrupted);
    const saved = assertPresent(snapshot);
    assert.equal(saved.teamPresets[0].name, 'Saved squad');
    const changed = { ...saved, team: { ...saved.team, slots: [pets[1].id, pets[0].id, null, null] }, activePetId: pets[1].id };
    inquirer.prompt = mockPrompt(async ([question]) => {
      if (question.name === '_') {
        assert.equal(await persistPromptSaveContext(), true);
        throw interrupted;
      }
      return { action: 'load:0' };
    });
    await assert.rejects(showTeamPresetMenu(changed), interrupted);
    assert.equal(assertPresent(snapshot).activePetId, pets[0].id);
    assert.deepEqual(assertPresent(snapshot).team.slots, saved.team.slots);
  } finally {
    setPromptSaveStorage(null);
    consumeLastPromptSavedData();
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('列表切换出战宠物立即同步队长，下一次列表已显示新槽位', async () => {
  const pets = [makePet('rabbit'), makePet('rat')];
  const save = createSaveDataFromPets(createPlayer('Test'), pets);
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const answers = ['all', 'name', pets[1].id, 'switch', true, '', 'all', 'name', 'back', 'back'];
  let selectionCount = 0;
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(([question]) => {
      if (question.name === 'petId' && ++selectionCount === 2) {
        assert.match(assertPresent(question.choices.find(choice => choice.value === pets[1].id)).name, /\[#1\]/);
      }
      return { [question.name]: answers.shift() };
    });
    const result = assertPresent(normalizeSaveData(await showPetListMenu(save)));
    assert.equal(result.activePetId, pets[1].id);
    assert.equal(result.team.slots[0], pets[1].id);
    assert.equal(answers.length, 0);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('光锥背包及换装预览显示强化后的等级和实际属性', async () => {
  const pet = makePet('rabbit');
  const cone = enhanceLightCone(createLightCone('star_watch'), 60);
  const stats = calcLCEnhancedStats(cone);
  assert.ok(stats.hp > cone.baseHp && stats.atk > cone.baseAtk);
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.inventory.lightCones = [cone];
  const oldLog = console.log;
  const oldPrompt = inquirer.prompt;
  const output: string[] = [];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    const equipAnswers = ['equip', cone.id, false, 'back'];
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: equipAnswers.shift() }));
    await showLightConeMenu(save, { targetPetId: pet.id });
    assert.equal(equipAnswers.length, 0);
    assert.match(output.join('\n'), new RegExp(`HP \\+${stats.hp}.*ATK \\+${stats.atk}.*DEF \\+${stats.def}`));
    assert.match(output.join('\n'), /Lv\.60/);
    output.length = 0;
    const bagAnswers = ['detail', cone.id, 'back', 'back'];
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: bagAnswers.shift() }));
    await showLightConeBag(save);
    assert.equal(bagAnswers.length, 0);
    assert.match(output.join('\n'), new RegExp(`HP ${stats.hp} / ATK ${stats.atk} / DEF ${stats.def}`));
    assert.match(output.join('\n'), /Lv\.60/);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
