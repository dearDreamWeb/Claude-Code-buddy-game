/**
 * 装备 UI 共享渲染工具
 */

import chalk from 'chalk';
import Table from 'cli-table3';
import { t } from '../i18n/index.js';
import { RELIC_SETS, STAT_NAMES, LC_TEMPLATES, getLCPassiveDesc, getRelicSetName, getRelicSetBonusDescription } from '../logic/Equipment.js';
import { calcEquipmentStats, getEquippedRelics, getEquippedLightCone, calcSetBonuses } from '../logic/EquipManager.js';
import { scoreRelicDetailed, detectPetRole } from '../services/RelicService.js';
import { getRelicMaxLevel } from '../config/starRailLeveling.js';

import type { Inventory, Pet, Relic } from '../types/game.js';

export function colorStars(stars: number | string) {
  const n = Number(stars) || 0;
  const label = t('equipUtils.star', { n });
  if (n === 5) return chalk.yellow(label);
  if (n === 4) return chalk.magenta(label);
  return chalk.blue(label);
}

export function formatStatValue(key: string, value: number) {
  const isPct = key.endsWith('_pct') || ['crit_rate', 'crit_dmg', 'elem_dmg', 'effect_hit', 'effect_res', 'gold_bonus', 'exp_bonus', 'break_dmg', 'toughness_eff', 'action_delay'].includes(key);
  return isPct ? `${value.toFixed(1)}%` : `${Math.round(value)}`;
}

function getStatLabel(key: string) {
  const translationKey = `stat.${key}`;
  const label = t(translationKey);
  return label === translationKey ? STAT_NAMES[key] || key : label;
}

export function fmtStat(key: string, value: number) {
  return `${getStatLabel(key)}: ${chalk.yellow(formatStatValue(key, value))}`;
}

/** @param {boolean | { equipped?: boolean; occupantName?: string }} [options] */
export function fmtRelic(relic: Relic, options: boolean | { equipped?: boolean; occupantName?: string } = false) {
  const opts: { equipped?: boolean; occupantName?: string } = typeof options === 'boolean' ? { equipped: options } : (options || {});
  const tag = opts.equipped ? chalk.green(t('equipUtils.equippedTag')) : '';
  const occupant = !opts.equipped && opts.occupantName ? chalk.yellow(t('equipUtils.occupantTag', { name: opts.occupantName })) : '';
  const lock = relic.locked ? chalk.red(' 🔒') : '';
  return `${colorStars(relic.stars)} ${chalk.bold(getRelicSetName(relic.setId))} · ${t(`slot.${relic.slot}`)} Lv.${relic.level}${tag}${occupant}${lock}`;
}

export function sortRelicChoices(relics: readonly Relic[], currentId: string | null = null) {
  return [...relics].sort((a, b) => {
    if (a.id === currentId) return -1;
    if (b.id === currentId) return 1;
    const timeDiff = (b.createdAt || 0) - (a.createdAt || 0);
    if (timeDiff !== 0) return timeDiff;
    const starDiff = (b.stars || 0) - (a.stars || 0);
    if (starDiff !== 0) return starDiff;
    const levelDiff = (b.level || 0) - (a.level || 0);
    if (levelDiff !== 0) return levelDiff;
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
  });
}

export function printRelicDetail(relic: Relic, petRole: string | null = null) {
  console.log(chalk.bold(`\n${colorStars(relic.stars)} ${getRelicSetName(relic.setId)} · ${t(`slot.${relic.slot}`)}`));
  console.log(t('equipUtils.levelLock', { level: chalk.yellow(relic.level), max: getRelicMaxLevel(relic.stars), lockState: relic.locked ? chalk.red(t('equipUtils.locked')) : chalk.gray(t('equipUtils.unlocked')) }));

  if (petRole) {
    const { score, tier, breakdown } = scoreRelicDetailed(relic, petRole);
    const tierColor = { S: chalk.yellow, A: chalk.green, B: chalk.cyan, C: chalk.gray, D: chalk.red }[tier] || chalk.gray;
    console.log(t('equipUtils.score', { tier: tierColor(tier), score, main: breakdown.main, sub: breakdown.sub, level: breakdown.level, star: breakdown.star }));
  }

  console.log(t('equipUtils.mainStat', { stat: fmtStat(relic.mainStat.key, relic.mainStat.value) }));
  console.log(t('equipUtils.subStats'));
  for (const sub of relic.subStats) {
    console.log(`    · ${fmtStat(sub.key, sub.value)} ${chalk.gray(t('equipUtils.rolls', { rolls: sub.rolls }))}`);
  }
  const set = RELIC_SETS[relic.setId];
  if (set) {
    console.log(chalk.gray(t('equipUtils.set', { name: getRelicSetName(relic.setId) })));
    console.log(chalk.gray(t('equipUtils.set2', { desc: set.bonus2 ? getRelicSetBonusDescription(relic.setId, 2, set.bonus2) : t('equipUtils.none') })));
    console.log(chalk.gray(t('equipUtils.set4', { desc: set.bonus4 ? getRelicSetBonusDescription(relic.setId, 4, set.bonus4) : t('equipUtils.none') })));
  }
}

export function printRelicCompare(current: Relic | null | undefined, candidate: Relic | null | undefined) {
  const table = new Table({
    head: [chalk.gray(t('equipUtils.attr')), chalk.cyan(t('equipUtils.current')), chalk.yellow(t('equipUtils.candidate')), chalk.white(t('equipUtils.change'))],
    colWidths: [14, 18, 18, 14],
    style: { border: ['gray'] },
  });

  const allKeys = [
    current?.mainStat?.key,
    candidate?.mainStat?.key,
    ...(current?.subStats || []).map(s => s.key),
    ...((candidate?.subStats || []).map(s => s.key)),
  ].filter((key): key is string => Boolean(key));

  const getVal = (relic: Relic | null | undefined, key: string) => {
    if (!relic) return 0;
    if (relic.mainStat.key === key) return relic.mainStat.value;
    return relic.subStats.find(s => s.key === key)?.value || 0;
  };

  let upgrades = 0, downgrades = 0;
  for (const key of new Set(allKeys)) {
    const cur = getVal(current, key);
    const cand = getVal(candidate, key);
    const diff = cand - cur;
    let diffStr;
    if (diff > 0) { diffStr = chalk.green(`▲ +${formatStatValue(key, diff)}`); upgrades++; }
    else if (diff < 0) { diffStr = chalk.red(`▼ ${formatStatValue(key, diff)}`); downgrades++; }
    else { diffStr = chalk.gray('—'); }
    const fmt = (v: number) => v ? formatStatValue(key, v) : chalk.gray('—');
    table.push([getStatLabel(key), fmt(cur), fmt(cand), diffStr]);
  }
  console.log(table.toString());
  if (upgrades > 0 || downgrades > 0) {
    const upStr  = upgrades   > 0 ? chalk.green(t('equipUtils.upgrades', { count: upgrades })) : '';
    const dnStr  = downgrades > 0 ? chalk.red(t('equipUtils.downgrades', { count: downgrades })) : '';
    console.log('  ' + [upStr, dnStr].filter(Boolean).join('  '));
  }
}

export function printEquipStats(pet: Pet, inventory: Inventory) {
  const { stats } = calcEquipmentStats(pet, inventory);
  const relics = getEquippedRelics(pet, inventory);
  const lightCone = getEquippedLightCone(pet, inventory);
  const { bonuses } = calcSetBonuses(relics);

  console.log(chalk.bold.cyan(`\n${t('equipUtils.bonusTitle')}`));
  for (const [key, val] of Object.entries(stats)) {
    if (val) console.log(`  ${fmtStat(key, val)}`);
  }
  if (bonuses.length) {
    console.log(chalk.bold(`\n${t('equipUtils.setEffects')}`));
    for (const b of bonuses) console.log(chalk.green(`  ✦ ${t('relicSet.bonusLine', { name: getRelicSetName(b.setId), pieces: b.pieces, desc: getRelicSetBonusDescription(b.setId, b.pieces, b) })}`));
  }
  if (lightCone) {
    const passiveName = LC_TEMPLATES[lightCone.templateId]?.passive?.name || t('equipUtils.lcPassiveName');
    const passiveDesc = getLCPassiveDesc(lightCone);
    if (passiveDesc) {
      console.log(chalk.bold(`\n${t('equipUtils.lcPassiveTitle')}`));
      console.log(chalk.magenta(`  ✦ ${passiveName}：${passiveDesc}`));
    }
  }
}
