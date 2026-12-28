/**
 * 模拟宇宙 — Run 循环（节点推进主循环）
 */
import type { SuRun, SuNode, SuNodeType } from '../../../types/simUniverse.js';
import type { Pet, SaveData } from '../../../types/game.js';
import type { BattleRenderer, BattleContext } from '../../../types/battle.js';

import chalk from 'chalk';
import { isMainMenuSignal, MAIN_MENU_SIGNAL, promptActionMenu, withPromptSaveContext, persistPromptSaveContext } from '../../menuUtils.js';
import { pressEnterToContinue, createTurnRenderer } from '../battleMenuUtils.js';
import { getCurrentNode } from '../../../config/simulatedUniverse/nodeMap.js';
import { NODE_TYPES } from '../../../config/simulatedUniverse/nodeMap.js';
import {
  getRunSummary, aggregateRunBuffs, completeNode, updateCarry,
  addBlessing, addCurio, recordNodeReward, normalizeRunCatalog,
} from '../../../services/simulatedUniverse/RunService.js';
import { generateBlessingChoices } from '../../../services/simulatedUniverse/BlessingService.js';
import { rollCurio } from '../../../services/simulatedUniverse/CurioService.js';
import { buildSuBattleOverrides, runSuBattle, runSuBossBattle } from '../../../services/simulatedUniverse/BattleAdapter.js';
import { calculateNodeReward } from '../../../services/simulatedUniverse/RewardService.js';
import { handleEventNode, handleRestNode, handleTradeNode } from './nodeHandlers.js';
import { promptBlessingPick } from './blessingPicker.js';
import { printRunStatus, printNodeMap, formatNodeType, printBlessingList, printCurioList } from './displayHelpers.js';
import { getResonance, isResonanceUnlocked, isResonanceEnhanced } from '../../../config/simulatedUniverse/resonance.js';
import { getDifficulty, DEFAULT_DIFFICULTY_ID } from '../../../config/simulatedUniverse/difficulty.js';
import { countBlessingsByPath } from '../../../services/simulatedUniverse/BlessingService.js';
import { printWarpVictoryVoices } from '../battleVoiceUtils.js';
import { t } from '../../../i18n/index.js';
import { MAX_STAMINA_OVERFLOW } from '../../../config/game.config.js';
import { getRelicSetName } from '../../../logic/Equipment.js';

/**
 * 主 run 循环
 */
export async function runLoop(run: SuRun, teamPets: Pet[], saveData: SaveData) {
  run = normalizeRunCatalog(run);
  return withPromptSaveContext(
    () => ({ ...saveData, simUniverseState: { ...saveData.simUniverseState, activeRun: run } }),
    async () => {
      const renderTurn = createTurnRenderer(saveData.settings);

      while (true) {
        const summary = getRunSummary(run);
        const current = getCurrentNode(run.nodeMap);

        if (!current) {
          // 全部节点完成
          return { run, completed: true, resources: saveData.player.resources };
        }

        printRunStatus(summary);
        printNodeMap(run.nodeMap, current);

        const { world, node } = current;
        console.log(chalk.bold(t('su.run.nextNode', { type: formatNodeType(node.type), world: world.name })));

        const action = await promptActionMenu(t('su.run.action'), [
          { name: t('su.run.enter'), value: 'enter' },
          { name: t('su.run.blessings', { n: run.blessings.length }), value: 'blessings' },
          { name: t('su.run.curios', { n: run.curios.length }), value: 'curios' },
          { name: t('su.run.resonance'), value: 'resonance' },
          { name: chalk.red(t('su.run.abort')), value: 'abort' },
        ]);

        if (isMainMenuSignal(action)) return { run, signal: MAIN_MENU_SIGNAL, resources: saveData.player.resources };
        if (action === 'back') continue;

        if (action === 'blessings') { printBlessingList(run.blessings); await pressEnterToContinue(); continue; }
        if (action === 'curios') { printCurioList(run.curios); await pressEnterToContinue(); continue; }
        if (action === 'resonance') { printResonanceStatus(run); await pressEnterToContinue(); continue; }
        if (action === 'abort') return { run, aborted: true, resources: saveData.player.resources };

        // 进入节点
        const result = await processNode(run, node, teamPets, saveData, renderTurn, async nextRun => {
          run = nextRun;
          await persistPromptSaveContext();
        });
        if (result.signal === MAIN_MENU_SIGNAL) return { run: result.run, signal: MAIN_MENU_SIGNAL, resources: saveData.player.resources };
        run = result.run;
        if (result.signal === 'failed') return { run, completed: false, failed: true, resources: saveData.player.resources };

        if (node.type === NODE_TYPES.EVENT || node.type === NODE_TYPES.REST || node.type === NODE_TYPES.TRADE) {
          run = grantNodeReward(run, node.type, node.worldIndex);
        }
        // 标记完成
        run = completeNode(run, node.worldIndex, node.index);
        const restore = Math.max(0, aggregateRunBuffs(run).curioEffects.staminaPerNode || 0);
        const resources = saveData.player.resources;
        const gained = Math.min(restore, Math.max(0, MAX_STAMINA_OVERFLOW - resources.stamina));
        if (gained > 0) {
          saveData = { ...saveData, player: { ...saveData.player, resources: { ...resources, stamina: resources.stamina + gained } } };
          console.log(chalk.green(t('su.nodeStaminaRestored', { n: gained })));
        }
        await persistPromptSaveContext();
        if (node.type !== NODE_TYPES.TRADE) await pressEnterToContinue();
      }
    },
  );
}

async function processNode(run: SuRun, node: SuNode, teamPets: Pet[], saveData: SaveData, renderTurn: BattleRenderer, checkpoint: (run: SuRun) => Promise<void>) {
  const { blessingEffects, curioEffects } = aggregateRunBuffs(run);
  const overrides = buildSuBattleOverrides(blessingEffects, curioEffects);

  if (node.type === NODE_TYPES.BATTLE || node.type === NODE_TYPES.ELITE) {
    return handleBattleNode(run, node, teamPets, saveData, overrides, renderTurn);
  }
  if (node.type === NODE_TYPES.BOSS) {
    return handleBossNode(run, teamPets, saveData, overrides, renderTurn);
  }
  if (node.type === NODE_TYPES.EVENT) return handleEventNode(run);
  if (node.type === NODE_TYPES.REST) return handleRestNode(run);
  if (node.type === NODE_TYPES.TRADE) return handleTradeNode(run, checkpoint);
  return { run };
}

async function handleBattleNode(run: SuRun, node: SuNode, teamPets: Pet[], saveData: SaveData, overrides: Partial<BattleContext>, renderTurn: BattleRenderer) {
  const previousRun = run;
  const nodeType = node.type;
  console.log(chalk.bold(t('su.battleHeader', { type: formatNodeType(nodeType) })));

  const result = await runSuBattle(teamPets, saveData, nodeType, overrides, renderTurn, run.carryState, run);
  if (!result.ok) { console.log(chalk.red(result.message)); return { run, signal: 'failed' }; }

  if (result.winner === 'player') {
    console.log(chalk.green.bold(t('su.win')));
    printWarpVictoryVoices(teamPets, result.winner, saveData.settings);
    run = updateCarry(run, result.carry);

    // 战斗后获得祝福
    const ownedIds = run.blessings.map(b => b.id);
    const bChoices = generateBlessingChoices(run.chosenPath, ownedIds, aggregateRunBuffs(run).curioEffects, { difficultyId: run.difficultyId });
    if (bChoices.length > 0) {
      const { blessing, signal } = await promptBlessingPick(bChoices);
      if (signal === MAIN_MENU_SIGNAL) return { run: previousRun, signal: MAIN_MENU_SIGNAL };
      if (blessing) run = addBlessing(run, blessing);
    }

    run = grantNodeReward(run, nodeType, node.worldIndex);

    // 精英/Boss 有概率掉奇物（高难度会提升掉率）
    const _diff = getDifficulty(run.difficultyId || DEFAULT_DIFFICULTY_ID);
    if (nodeType === 'elite' && Math.random() < (0.4 + (_diff.curioTierUp || 0))) {
      const curio = rollCurio(run.curios.map(c => c.id));
      if (curio) { run = addCurio(run, curio); console.log(chalk.hex('#FFA500')(t('su.curioGot', { name: curio.name }))); }
    }
  } else {
    console.log(chalk.red.bold(t('su.battleFail')));
    return { run, signal: 'failed' };
  }
  return { run };
}

async function handleBossNode(run: SuRun, teamPets: Pet[], saveData: SaveData, overrides: Partial<BattleContext>, renderTurn: BattleRenderer) {
  console.log(chalk.bold.red(t('su.worldBoss')));
  const result = await runSuBossBattle(teamPets, saveData, overrides, renderTurn, run.carryState, run);
  if (!result.ok) { console.log(chalk.red(result.message)); return { run, signal: 'failed' }; }

  if (result.winner === 'player') {
    console.log(chalk.green.bold(t('su.bossBeat', { name: result.bossName })));
    printWarpVictoryVoices(teamPets, result.winner, saveData.settings);
    run = grantNodeReward(run, NODE_TYPES.BOSS, 2);
  } else {
    console.log(chalk.red.bold(t('su.bossFail')));
    return { run, signal: 'failed' };
  }
  return { run };
}

function grantNodeReward(run: SuRun, nodeType: SuNodeType, worldIndex: number) {
  const reward = calculateNodeReward(nodeType, aggregateRunBuffs(run).curioEffects, worldIndex, { difficultyId: run.difficultyId });
  console.log(chalk.yellow(t('su.nodeReward', { g: reward.gold, e: reward.exp, p: reward.suPoints })));
  for (const item of reward.items) {
    console.log(chalk.hex('#FF69B4')(t('su.planarLine', { name: getRelicSetName(item.setId), slot: t(`slot.${item.slot}`) })));
  }
  return recordNodeReward(run, reward);
}

function printResonanceStatus(run: SuRun) {
  const counts = countBlessingsByPath(run.blessings);
  const pathCount = counts[run.chosenPath] || 0;
  const reso = getResonance(run.chosenPath);
  if (!reso) { console.log(chalk.gray(t('su.reso.none'))); return; }

  console.log(chalk.bold.hex('#FFD700')(t('su.reso.title')));
  console.log(t('su.reso.count', { n: pathCount }));
  if (isResonanceUnlocked(pathCount)) {
    const enhanced = isResonanceEnhanced(pathCount);
    const name = enhanced ? reso.enhanced.name : reso.name;
    const desc = enhanced ? reso.enhanced.desc : reso.desc;
    console.log(chalk.green(t('su.reso.lineOk', {
      state: enhanced ? t('su.reso.stateEnh') : t('su.reso.stateUnlock'),
      name,
    })));
    console.log(chalk.gray(`  ${desc}`));
  } else {
    console.log(chalk.gray(t('su.reso.locked', { n: pathCount })));
    console.log(chalk.gray(`  ${reso.name}：${reso.desc}`));
  }
}
