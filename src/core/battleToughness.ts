/**
 * 弱点击破：韧性、减韧、击破效果、行动延后
 * 统一入口供标准战 / 编队战 / Boss 调用
 */

import { migrateElement } from './elementRegistry.js';
import { applyActionDelay } from './battleActionTimeline.js';
import { addBleedDot, refreshElementalBurn, setElementalShock } from './battleDotSystem.js';
import { BATTLE_EVENT_TYPES } from './battleEventBus.js';
import { t } from '../i18n/index.js';
import { getElementLabel } from '../config/elements.config.js';
import type { BattleContext, Combatant, SkillDefinition } from '../types/battle.js';
import type { CanonicalElement } from '../types/game.js';
import type { applyIncomingDamage as IncomingDamage } from './battleIncoming.js';

type ToughnessEntity = { element?: string; level?: number; maxToughness?: number; toughness?: number; weaknesses?: string[] };

const SR7 = ['physical', 'fire', 'ice', 'thunder', 'wind', 'quantum', 'imaginary'];

function pickWeaknesses(excludeEl: string, count = 3): string[] {
  return SR7.filter(e => e !== excludeEl).slice(0, count);
}

/**
 * 从实体生成敌方韧性字段（战斗单位用）
 */
export function buildEnemyToughnessFields(entity: ToughnessEntity) {
  const el = migrateElement(entity.element || 'fire');
  const maxT = entity.maxToughness != null
    ? entity.maxToughness
    : Math.max(20, 24 + Math.floor((entity.level || 1) * 2));
  const weaknesses = Array.isArray(entity.weaknesses) && entity.weaknesses.length
    ? entity.weaknesses.map(migrateElement)
    : pickWeaknesses(el, 3);
  const initTough = entity.toughness != null ? entity.toughness : maxT;
  return {
    element: el,
    maxToughness: maxT,
    toughness: Math.min(maxT, initTough),
    weaknesses,
    isBroken: false,
    breakJustApplied: false,
  };
}

function formatWeakList(weaknesses: readonly string[] | null | undefined): string {
  return (weaknesses || []).map(w => getElementLabel(w) || w).join('/');
}

/**
 * 单次攻击段结算减韧 / 击破（仅敌方为目标）
 */
/** @param {import('../types/battle.js').BattleContext | null} [battleCtx] */
export function applyToughnessOnHit(attacker: Combatant, defender: Combatant, skill: SkillDefinition, logs: string[], applyIncomingDamage: typeof IncomingDamage, ctx: { extraDelay?: number } = {}, battleCtx: BattleContext | null = null): void {
  if (defender.isPlayer || !defender.maxToughness || defender.maxToughness <= 0 || defender.toughness == null) return;

  const rawEl = skill?.element || (attacker.isPlayer ? attacker.element : null);
  if (!rawEl) return;

  const skillEl = migrateElement(rawEl);
  const weak = (defender.weaknesses || []).includes(skillEl);
  const effHit = (attacker.effectHit || 0) / 100;
  const effRes = (defender.effectRes || 0) / 100;
  const hitFactor = Math.max(0.5, Math.min(1.5, 1 + effHit - effRes));

  const base = 7 + Math.floor((attacker.atk || 0) / 85);
  const tEff = (attacker.toughnessEff || 0);
  let red = Math.floor(base * (1 + tEff) * hitFactor * (weak ? 1.55 : 1));

  const prev = defender.toughness;
  defender.toughness = Math.max(0, prev - red);
  logs.push(
    t('battle.tgh.line', {
      name: defender.name,
      b: prev,
      a: defender.toughness,
      max: defender.maxToughness,
      tag: weak ? t('battle.tgh.weakHit') : t('battle.tgh.notWeak'),
      red,
    }),
  );

  if (prev > 0 && defender.toughness <= 0 && !defender.breakJustApplied) {
    defender.breakJustApplied = true;
    defender.isBroken = true;
    const br = (attacker.breakDmg || 0);
    const breakDmg = Math.max(1, Math.floor(defender.maxHp * (0.07 + br * 0.12) * (1 + (attacker.suAllDmg || 0)) * (skillEl === 'fire' ? 1 + (attacker.suFireDmg || 0) : 1)));
    const r = applyIncomingDamage(defender, breakDmg);
    logs.push(t('battle.break.core', { name: defender.name, dmg: r.hpDamage }));
    if (battleCtx?.events) {
      const line = battleCtx.events.emit(BATTLE_EVENT_TYPES.WEAKNESS_BREAK, {
        attacker: attacker.name,
        defender: defender.name,
        dmg: r.hpDamage,
      });
      if (line) logs.push(line);
    }

    const delayAmt = Math.min(0.45, 0.18 + (attacker.actionDelay || 0) + (ctx.extraDelay || 0));
    applyActionDelay(defender, delayAmt, logs);
    if (battleCtx?.events) {
      const dl = battleCtx.events.emit(BATTLE_EVENT_TYPES.ACTION_DELAY, { target: defender.name, ratio: delayAmt });
      if (dl) logs.push(dl);
    }

    applyBreakEffectByElement(skillEl, attacker, defender, logs, applyIncomingDamage, battleCtx);
  }
}

function applyBreakEffectByElement(el: CanonicalElement, attacker: Combatant, defender: Combatant, logs: string[], applyIncomingDamage: typeof IncomingDamage, battleCtx: BattleContext | null = null): void {
  switch (el) {
    case 'physical':
      addBleedDot(defender, attacker, 0.05, 3);
      logs.push(t('battle.break.bleed', { name: defender.name }));
      break;
    case 'fire':
      refreshElementalBurn(defender, attacker, 3, 0.08);
      logs.push(t('battle.break.burnSet', { name: defender.name }));
      break;
    case 'ice': {
      defender.isStunned = true;
      const extension = attacker.isPlayer ? Math.floor(battleCtx?.suBlessingEffects?.freezeExtend || 0) : 0;
      defender.stunDuration = Math.max(defender.stunDuration || 0, 1 + extension);
      if (attacker.isPlayer && attacker.suShatterDmg) {
        defender.suFrozenSourceAtk = attacker.atk * (1 + (attacker.suAllDmg || 0));
        defender.suShatterDmg = attacker.suShatterDmg;
      }
      logs.push(t('battle.break.freeze', { name: defender.name }));
      if (battleCtx?.events) {
        const z = battleCtx.events.emit(BATTLE_EVENT_TYPES.FREEZE, { target: defender.name });
        if (z) logs.push(z);
      }
      break;
    }
    case 'thunder':
      setElementalShock(defender, attacker);
      logs.push(t('battle.break.shock', { name: defender.name }));
      break;
    case 'wind':
      defender.elementalStatuses = defender.elementalStatuses || {};
      defender.elementalStatuses.windshear = Math.max(defender.elementalStatuses.windshear || 0, 2);
      logs.push(t('battle.break.wind', { name: defender.name }));
      break;
    case 'quantum':
      defender.elementalStatuses = defender.elementalStatuses || {};
      defender.elementalStatuses.entangled = Math.max(defender.elementalStatuses.entangled || 0, 2);
      defender.debuffs.push({ stat: 'def', value: -0.12, duration: 2 });
      logs.push(t('battle.break.ent', { name: defender.name }));
      break;
    case 'imaginary':
      defender.elementalStatuses = defender.elementalStatuses || {};
      defender.elementalStatuses.imprisoned = Math.max(defender.elementalStatuses.imprisoned || 0, 1);
      applyActionDelay(defender, 0.12, logs);
      logs.push(t('battle.break.imp', { name: defender.name }));
      if (battleCtx?.events) {
        const im = battleCtx.events.emit(BATTLE_EVENT_TYPES.IMPRISON, { target: defender.name });
        if (im) logs.push(im);
        const ad = battleCtx.events.emit(BATTLE_EVENT_TYPES.ACTION_DELAY, { target: defender.name, ratio: 0.12 });
        if (ad) logs.push(ad);
      }
      break;
    default:
      break;
  }
}

/** 敌方回合开始：从击破恢复韧性 */
export function recoverEnemyToughnessAfterBreak(combatant: Combatant, logs: string[]): void {
  if (combatant.isPlayer || !combatant.isBroken || !combatant.maxToughness) return;
  combatant.toughness = combatant.maxToughness;
  combatant.isBroken = false;
  combatant.breakJustApplied = false;
  logs.push(t('battle.tgh.recover', { name: combatant.name }));
}

export function formatEnemyToughnessBrief(c: Pick<Combatant, 'element'> & Partial<Pick<Combatant, 'isPlayer' | 'maxToughness' | 'weaknesses' | 'toughness' | 'isBroken'>>): string {
  if (c.isPlayer || !c.maxToughness) return '';
  const weaknesses = Array.isArray(c.weaknesses) && c.weaknesses.length
    ? c.weaknesses
    : pickWeaknesses(migrateElement(c.element || 'fire'), 3);
  const w = formatWeakList(weaknesses);
  const cur = c.toughness != null ? c.toughness : c.maxToughness;
  return t('battle.brief.enemyTough', {
    w,
    cur,
    max: c.maxToughness,
    brk: c.isBroken ? t('battle.env.brokenTag') : '',
  });
}

/** 图鉴：根据模板元素预览弱点与韧性（无战斗实例时） */
export function formatMonsterToughnessPreview(entry: ToughnessEntity & { recommendedLevel?: number }): string {
  const fields = buildEnemyToughnessFields({
    element: entry.element,
    level: entry.recommendedLevel || 30,
    weaknesses: entry.weaknesses,
    maxToughness: entry.maxToughness,
  });
  return t('battle.preview.line', { w: formatWeakList(fields.weaknesses), tgh: fields.maxToughness });
}
