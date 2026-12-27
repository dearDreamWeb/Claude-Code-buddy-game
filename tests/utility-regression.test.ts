import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { calculate, fetchStock } from '../src/services/UtilityService.js';
import { fetchCodeLifeData, fetchCodeLifeDataWithUrl } from '../src/services/CodeLifeService.js';
import { normalizeTodayEatChoices } from '../src/services/TodayEatService.js';
import { showUtilityMenu } from '../src/cli/menus/utilityMenu.js';
import { createPlayer, createPet, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { mockPrompt, assertPresent } from './testHelpers.js';

test('工具网络请求设置超时，HTTP 错误和空接口响应有明确提示', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      assert.ok(options?.signal instanceof AbortSignal);
      return new Response('v_qa="1~Stock~600519";', { status: 503 });
    };
    await assert.rejects(fetchStock('sh600519'), /HTTP 503/);
    await assert.rejects(fetchCodeLifeData('location'), /HTTP 503/);
    await assert.rejects(fetchCodeLifeDataWithUrl('weather', 'https://example.com'), /HTTP 503/);
    globalThis.fetch = async (_url, options) => {
      assert.ok(options?.signal instanceof AbortSignal);
      return new Response('null');
    };
    await assert.rejects(fetchCodeLifeData('location'), /接口返回异常/);
    globalThis.fetch = async () => new Response(JSON.stringify({ code: 200, data: { id: 'qa' } }));
    assert.deepEqual(await fetchCodeLifeData('location'), { id: 'qa' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('计算器拒绝未经支持的异或运算，微小非零结果正常显示', async () => {
  assert.equal(calculate('2^3').result, null);
  assert.equal(calculate('(2+3)*4').result, 20);
  assert.equal(calculate('2/0').result, null);
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const output: string[] = [];
  const answers = ['calc', '1/10000000', 'q', '', 'back'];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    inquirer.prompt = mockPrompt(([question]) => ({ [question.name]: answers.shift() }));
    const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
    await showUtilityMenu(createSaveDataFromPets(createPlayer('Test'), [pet]));
    assert.equal(answers.length, 0);
    assert.match(output.join('\n'), /1\/10000000 = 1e-7/);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});

test('今天吃什么允许删除与返回指令同名的选项，截断后不重复', async () => {
  const prefix = 'a'.repeat(24);
  assert.deepEqual(normalizeTodayEatChoices([`${prefix}1`, `${prefix}2`, 'Rice']), [prefix, 'Rice']);
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Test'), [pet]);
  save.settings.todayEatChoices = ['back', '__main_menu__', 'Rice', 'Soup'];
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const answers = ['eat', 'remove', 0, 'remove', 0, 'back', '', 'back'];
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(([question]) => {
      const value = answers.shift();
      if (question.name === 'target') {
        assert.equal(question.choices.filter(choice => choice.value === 'back').length, 1);
        assert.ok(question.choices.some(choice => choice.value === value));
      }
      return { [question.name]: value };
    });
    const next = assertPresent(normalizeSaveData(await showUtilityMenu(save)));
    assert.deepEqual(next.settings.todayEatChoices, ['Rice', 'Soup']);
    assert.equal(answers.length, 0);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
});
