import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import stringWidth from 'string-width';
import { createPlayer, createPet, createSaveDataFromPets, normalizeSaveData } from '../src/models/SaveData.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { DEFAULT_BATTLE_PRESENTATION, normalizeBattlePresentation } from '../src/config/battlePresentation.config.js';
import { createTurnRenderer } from '../src/cli/menus/battleMenuUtils.js';
import { printSingleBattleBoard, printTeamBattleBoard, printTeamSettlementBoard } from '../src/cli/battlePresentation/battleBoardPreview.js';
import type { BattlePreviewEnemy } from '../src/cli/battlePresentation/battleBoardPreview.js';
import { showSettingsMenu } from '../src/cli/menus/settingsMenu.js';
import { printBanner } from '../src/cli/display.js';
import { printTeamCompact } from '../src/cli/menus/teamMenu.js';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { isMainMenuSignal } from '../src/cli/menuUtils.js';
import { BattleService } from '../src/services/BattleService.js';
import { startTeamBattle, runTeamBattle } from '../src/services/TeamBattleService.js';
import { runChainTeamBattle } from '../src/services/ChainTeamBattleService.js';
import { settleTeamBattle } from '../src/services/TeamBattleSettlement.js';
import { setLang } from '../src/i18n/index.js';
import type { BattleLogMode, SaveData } from '../src/types/game.js';
import type { BattleRenderFrame } from '../src/types/battle.js';
import { mockPrompt, assertPresent } from './testHelpers.js';

function createSave() {
  const pets = ['rabbit', 'dragon', 'warp_jingyuan', 'warp_robin'].map(id => {
    const template = PET_TEMPLATES[id];
    return createPet(template, template.name, 'mythic', 'calm');
  });
  return createSaveDataFromPets(createPlayer('Test'), pets);
}

test('战报和倍速默认值兼容旧档，设置菜单即时保存并可重新读取', async () => {
  const save = createSave();
  const old = { ...save, settings: { debug: false, language: 'zh' } };
  assert.deepEqual(normalizeBattlePresentation(assertPresent(normalizeSaveData(old)).settings), DEFAULT_BATTLE_PRESENTATION);
  assert.deepEqual(normalizeBattlePresentation({ battleLogMode: 'invalid', battlePlaybackSpeed: 99 }), DEFAULT_BATTLE_PRESENTATION);
  const snapshots: SaveData[] = [];
  const storage = {
    save: async (data: SaveData) => { snapshots.push(structuredClone(data)); return true; },
    load: async () => snapshots.at(-1) || null,
    delete: async () => true,
    exists: async () => true,
  };
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const oldClear = console.clear;
  try {
    console.log = () => {};
    console.clear = () => {};
    const answers = ['battle_log', 'minimal', '', 'battle_speed', 0, '', 'back'];
    inquirer.prompt = mockPrompt(([question]) => {
      assert.ok(answers.length, `Unexpected prompt: ${question.name}`);
      return { [question.name]: answers.shift() };
    });
    const next = await showSettingsMenu(save, storage);
    assert.ok(!isMainMenuSignal(next));
    assert.equal(answers.length, 0);
    assert.equal(snapshots.length, 2);
    assert.equal(snapshots[0].settings.battleLogMode, 'minimal');
    const loaded = assertPresent(normalizeSaveData(await storage.load()));
    assert.equal(loaded.settings.battleLogMode, 'minimal');
    assert.equal(loaded.settings.battlePlaybackSpeed, 0);
    assert.deepEqual(loaded.player.resources, save.player.resources);
    assert.equal(next.settings.battlePlaybackSpeed, 0);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
    console.clear = oldClear;
  }
});

test('详细战报的 1/2/4 倍速准确缩短等待，即时播放不创建定时器', async () => {
  const oldLog = console.log;
  const oldTimeout = globalThis.setTimeout;
  const delays: number[] = [];
  try {
    console.log = () => {};
    globalThis.setTimeout = ((callback: () => void, ms: number) => {
      delays.push(ms);
      queueMicrotask(callback);
    }) as unknown as typeof globalThis.setTimeout;
    for (const speed of [1, 2, 4, 0] as const) {
      delays.length = 0;
      await createTurnRenderer({ battleLogMode: 'detailed', battlePlaybackSpeed: speed })([
        '── 行动 #1 ──', '【技能宣言】凤凰 对 敌人 施放 技能', '凤凰对敌人造成 100 点伤害',
      ]);
      assert.deepEqual(delays, speed === 0 ? [] : [1500 / speed, 2600 / speed, 480 / speed]);
    }
  } finally {
    console.log = oldLog;
    globalThis.setTimeout = oldTimeout;
  }
});

test('80 列终端中单人与四人战斗三种战报等宽显示，且战斗日志和实际结果一致', async () => {
  const save = createSave();
  const oldLog = console.log;
  const oldRandom = Math.random;
  const columns = Object.getOwnPropertyDescriptor(process.stdout, 'columns');
  const modes: BattleLogMode[] = ['detailed', 'compact', 'minimal'];
  try {
    Object.defineProperty(process.stdout, 'columns', { configurable: true, writable: true, value: 80 });
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      for (const team of [false, true]) {
        const runs: { winner: string; turns: number; logs: string[]; output: string[] }[] = [];
        for (const mode of modes) {
          let seed = 192837;
          Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
          const output: string[] = [];
          console.log = (...args) => output.push(args.map(String).join(' '));
          const render = createTurnRenderer({ battleLogMode: mode, battlePlaybackSpeed: 0 });
          const frames: BattleRenderFrame[] = [];
          const callback: typeof render = async (logs, frame) => {
            if (frame) frames.push(frame);
            await render(logs, frame);
          };
          let result;
          if (team) {
            const start = startTeamBattle(save.pets, save.player.resources, 'wild', { allPets: save.pets });
            assert.ok(start.success);
            result = await runTeamBattle(start.playerCombatants, start.enemyFrontline, start.enemyReserve, callback, { battleCtx: start.battleCtx, teamPets: save.pets });
          } else {
            const start = BattleService.startBattle(save.pets[0], save.player.resources, 'wild');
            assert.ok(start.success);
            result = await BattleService.runBattle(start.playerCombatant, start.enemyCombatant, callback, start.battleCtx);
          }
          assert.equal(frames[0].phase, 'start');
          assert.equal(frames.at(-1)?.phase, 'final');
          assert.equal(frames.at(-1)?.action, result.turns);
          for (const line of output.join('\n').split('\n')) {
            assert.ok(stringWidth(line) <= 79, `Line exceeds width (${stringWidth(line)}): ${line}`);
          }
          assert.match(output.join('\n'), lang === 'zh' ? /战斗结束/ : /Battle End/);
          if (mode !== 'detailed') {
            assert.match(output.join('\n'), /\d+%/);
            assert.doesNotMatch(output.join('\n'), /【时间轴】|【Timeline】/);
          }
          runs.push({ winner: result.winner, turns: result.turns, logs: result.logs, output });
        }
        for (const run of runs.slice(1)) {
          assert.equal(run.winner, runs[0].winner);
          assert.equal(run.turns, runs[0].turns);
          assert.deepEqual(run.logs, runs[0].logs);
        }
        assert.ok(runs[1].output.length < runs[0].output.length);
        assert.ok(runs[2].output.length < runs[1].output.length);
      }
    }
  } finally {
    console.log = oldLog;
    Math.random = oldRandom;
    if (columns) Object.defineProperty(process.stdout, 'columns', columns);
    else Reflect.deleteProperty(process.stdout, 'columns');
    setLang('zh');
  }
});

test('单人与编队连战逐场透传战况快照，最终结算仍正常执行', async () => {
  const save = createSave();
  const frames: BattleRenderFrame[] = [];
  const onTurn = (_round: number, _enemy: unknown, _logs: string[], _rare: boolean, frame?: BattleRenderFrame) => {
    if (frame) frames.push(frame);
  };
  const solo = await BattleService.runChainBattle(save.pets[0], save.player.resources, 'wild', 1, { onTurn });
  assert.equal(solo.summary.total, 1);
  assert.equal(frames[0].phase, 'start');
  assert.equal(frames.at(-1)?.phase, 'final');
  frames.length = 0;
  const team = await runChainTeamBattle(save.pets, save.player.resources, 'wild', 1, { onTurn });
  assert.equal(team.summary.total, 1);
  assert.equal(frames[0].allies.length >= save.pets.length, true);
  assert.equal(frames.at(-1)?.phase, 'final');
});

test('开战卡片和分隔线适配中英文 40、60、80、120 列终端', () => {
  const save = createSave();
  const warpSave = createWarpLaneDevSave();
  const oldLog = console.log;
  const columns = Object.getOwnPropertyDescriptor(process.stdout, 'columns');
  const enemy: BattlePreviewEnemy = {
    id: 'very_long_enemy_preview_name', name: '身披战甲的长名字测试敌人', level: 80, element: 'fire',
    battlePath: 'destruction', maxToughness: 100, toughness: 75,
    weaknesses: ['physical', 'fire', 'ice', 'thunder', 'wind', 'quantum', 'imaginary'],
  };
  try {
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      for (const width of [40, 60, 80, 120]) {
        Object.defineProperty(process.stdout, 'columns', { configurable: true, writable: true, value: width });
        const output: string[] = [];
        console.log = (...args) => output.push(args.map(String).join(' '));
        printBanner();
        printTeamCompact(warpSave);
        printSingleBattleBoard(save.pets[0], 1, enemy);
        printTeamBattleBoard(save.pets, [enemy, { ...enemy, name: 'Another long enemy with a lengthy description' }]);
        for (const line of output.join('\n').split('\n')) {
          assert.ok(stringWidth(line) <= width - 1, `${lang}/${width}: ${line}`);
        }
        if (lang === 'en' && width === 80) {
          assert.ok(output.join('\n').split('\n').some(line => line.includes('Jing Yuan') && line.includes('Limited')));
          assert.match(output.join('\n'), /#4 Aventurine Lv\.45/);
        }
      }
    }
  } finally {
    console.log = oldLog;
    if (columns) Object.defineProperty(process.stdout, 'columns', columns);
    else Reflect.deleteProperty(process.stdout, 'columns');
    setLang('zh');
  }
});

test('编队结算区分分配前的经验池与个人加成后的实际经验', () => {
  const save = createSave();
  const settlement = settleTeamBattle(save.pets, save.player.resources, [{ expReward: [100, 100], goldReward: [0, 0] }], 'player', 'wild');
  assert.equal(settlement.expGained, 100);
  assert.ok(settlement.petResults.reduce((sum, pet) => sum + pet.expGained, 0) > settlement.expGained);
  const oldLog = console.log;
  const output: string[] = [];
  try {
    console.log = (...args) => output.push(args.map(String).join(' '));
    for (const lang of ['zh', 'en']) {
      setLang(lang);
      printTeamSettlementBoard(settlement, () => {});
    }
    assert.match(output.join('\n'), /编队经验池.*\+100/);
    assert.match(output.join('\n'), /Squad EXP pool.*\+100/);
  } finally {
    console.log = oldLog;
    setLang('zh');
  }
});
