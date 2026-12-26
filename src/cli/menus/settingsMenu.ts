/**
 * 设置菜单
 */

import type { SaveData, ResourceAmounts } from '../../types/game.js';
import type { StorageAdapter } from '../../storage/StorageAdapter.js';
import type { PackageMetadata } from '../../utils/package.js';

import inquirer from 'inquirer';
import chalk from 'chalk';
import { execSync, spawn } from 'child_process';
import ora from 'ora';
import { printDivider, printSuccess, printError, printInfo } from '../display.js';
import { loadPackageJson } from '../../utils/package.js';
import { redeemCode } from '../../services/RedeemService.js';
import { ResourceService } from '../../services/ResourceService.js';
import { RELIC_SETS, SLOT_NAMES, getLCPassiveDesc } from '../../logic/Equipment.js';
import { MAIN_MENU_SIGNAL, isMainMenuSignal, promptActionMenu, withPromptSaveContext } from '../menuUtils.js';
import { t, setLang, getLang } from '../../i18n/index.js';

/**
 * 检查 npm registry 上的最新版本
 */
async function fetchLatestVersion(packageName: string) {
  return new Promise((resolve) => {
    try {
      const result = execSync(`npm view ${packageName} version --json`, {
        timeout: 8000,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      resolve(JSON.parse(result.trim()));
    } catch {
      resolve(null);
    }
  });
}

/**
 * 检测当前安装方式（全局 or 本地）
 */
function detectInstallMode(packageName: string) {
  try {
    execSync(`npm list -g ${packageName} --depth=0`, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return 'global';
  } catch {
    return 'local';
  }
}

export async function showSettingsMenu(saveData: SaveData, storage: StorageAdapter | null = null) {
  return withPromptSaveContext(() => saveData, async () => {
    const pkg = loadPackageJson();

    while (true) {
      console.clear();
      console.log(chalk.bold.cyan(`\n${t('title.settings')}\n`));

    const action = await promptActionMenu(t('common.selectAction'), [
      { name: t('settings.redeem'), value: 'redeem' },
      { name: t('settings.language'), value: 'language' },
      { name: t('settings.update'), value: 'update' },
    ], {
      backLabel: t('common.back'),
      mainMenuLabel: t('common.backToMain'),
    });

    if (isMainMenuSignal(action)) return MAIN_MENU_SIGNAL;
    if (action === 'back') return saveData;

      if (action === 'redeem') {
        saveData = await handleRedeem(saveData);
      } else if (action === 'language') {
        saveData = await handleLanguageSwitch(saveData, storage);
      } else if (action === 'update') {
        saveData = await handleUpdate(saveData, pkg);
      }
    }
  });
}

async function handleLanguageSwitch(saveData: SaveData, storage: StorageAdapter | null) {
  const currentLang = getLang();
  const langLabel = currentLang === 'zh' ? '简体中文' : 'English';
  console.log(chalk.gray(`  ${t('settings.langCurrent', { lang: langLabel })}`));

  const { newLang } = await inquirer.prompt([{
    type: 'list',
    name: 'newLang',
    message: t('settings.language'),
    choices: [
      { name: '简体中文', value: 'zh' },
      { name: 'English', value: 'en' },
    ],
    default: currentLang,
  }]);

  setLang(newLang);
  const newLabel = newLang === 'zh' ? '简体中文' : 'English';
  const nextSaveData = {
    ...saveData,
    settings: { ...saveData.settings, language: newLang },
  };
  const saved = storage ? await storage.save(nextSaveData) : true;

  if (saved) {
    printSuccess(t('settings.langSwitchedPersisted', { lang: newLabel }));
  } else {
    printError(t('settings.langSaveFailed'));
  }
  await withPromptSaveContext(() => nextSaveData, pressEnterToContinue);
  return nextSaveData;
}

async function handleRedeem(saveData: SaveData) {
  printDivider();
  console.log(chalk.bold.cyan(t('title.redeem')));
  console.log(chalk.gray(t('settings.redeemHint')));
  printDivider();

  const { code } = await inquirer.prompt([{
    type: 'input',
    name: 'code',
    message: chalk.cyan(t('settings.redeemPrompt')),
    validate: v => v.trim().length > 0 || t('settings.redeemEmpty'),
  }]);

  const trimmed = code.trim();
  const redeemedCodes = saveData.redeemedCodes || {};
  const result = redeemCode(trimmed, redeemedCodes);

  if (!result.success) {
    printError(result.message);
    await pressEnterToContinue();
    return saveData;
  }

  printSuccess(result.message);
  printRedeemRewards(result.rewards);

  const next = {
    ...saveData,
    player: {
      ...saveData.player,
      resources: ResourceService.add(saveData.player.resources, result.rewards.resources),
    },
    inventory: {
      ...saveData.inventory,
      relics: [...(saveData.inventory?.relics || []), ...(result.rewards.relics || [])],
      lightCones: [...(saveData.inventory?.lightCones || []), ...(result.rewards.lightCones || [])],
    },
    redeemedCodes: result.updatedRecord,
  };
  await withPromptSaveContext(() => next, pressEnterToContinue);
  return next;
}

async function handleUpdate(saveData: SaveData, pkg: PackageMetadata) {
  console.log();
  const spinner = ora(t('settings.updateChecking')).start();
  const latestVersion = await fetchLatestVersion(pkg.name);
  spinner.stop();

  if (!latestVersion) {
    printError(t('settings.updateNpmError'));
    await pressEnterToContinue();
    return saveData;
  }

  const current = pkg.version;
  const latest = latestVersion;

  if (current === latest) {
    printSuccess(t('settings.updateCurrentLatest', { ver: current }));
    await pressEnterToContinue();
    return saveData;
  }

  console.log(chalk.cyan(t('settings.updateFound')));
  console.log(t('settings.updateVerCurrent', { ver: chalk.gray('v' + current) }));
  console.log(t('settings.updateVerLatest', { ver: chalk.green('v' + latest) }));
  printDivider();

  const installMode = detectInstallMode(pkg.name);
  const updateCmd = installMode === 'global'
    ? `npm install -g ${pkg.name}@latest`
    : `npm install ${pkg.name}@latest`;

  const modeStr = installMode === 'global' ? t('settings.updateModeGlobal') : t('settings.updateModeLocal');
  console.log(chalk.gray(t('settings.updateInstallMode', { mode: modeStr })));
  console.log(chalk.gray(t('settings.updateCmd', { cmd: updateCmd })));
  console.log();

  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: t('settings.updateConfirm', { ver: latest }),
    default: true,
  }]);

  if (!confirm) {
    printInfo(t('settings.updateCancel'));
    await pressEnterToContinue();
    return saveData;
  }

  console.log();
  const updateSpinner = ora(t('settings.updateRunning', { ver: latest })).start();

  await new Promise<void>((resolve) => {
    // Windows 通过命令解释器运行 npm.cmd，避免直接 spawn('npm') 找不到可执行文件。
    const proc = spawn(updateCmd, { shell: true, stdio: 'ignore' });

    proc.on('close', (code) => {
      updateSpinner.stop();
      if (code === 0) {
        printSuccess(t('settings.updateOk', { ver: latest }));
        console.log(chalk.yellow(`\n${t('settings.updateRestart')}`));
      } else {
        printError(t('settings.updateFailed', { cmd: updateCmd }));
      }
      resolve();
    });

    proc.on('error', () => {
      updateSpinner.stop();
      printError(t('settings.updateFailed', { cmd: updateCmd }));
      resolve();
    });
  });

  await pressEnterToContinue();
  return saveData;
}

async function pressEnterToContinue() {
  await inquirer.prompt([{
    type: 'input',
    name: '_',
    message: chalk.gray(t('common.pressEnter')),
  }]);
}

function printRedeemRewards(rewards: import('../../types/game.js').InventoryRewards) {
  const resources = rewards.resources || {};
  for (const [key, amount] of Object.entries(resources)) {
    if (!amount) continue;
    const label = t(`res.${key}`) || key;
    console.log(chalk.gray(`  ${label} +${amount}`));
  }

  for (const relic of rewards.relics || []) {
    const stars = t('bossUi.starN', { n: relic.stars });
    console.log(chalk.gray(t('settings.redeemRelic', {
      set: RELIC_SETS[relic.setId]?.name || relic.setId,
      slot: SLOT_NAMES[relic.slot],
      stars,
    })));
  }

  for (const lc of rewards.lightCones || []) {
    const stars = t('bossUi.starN', { n: lc.stars });
    console.log(chalk.gray(t('settings.redeemLc', {
      name: lc.name,
      stars,
      desc: getLCPassiveDesc(lc),
    })));
  }
}
