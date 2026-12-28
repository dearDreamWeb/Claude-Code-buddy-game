/**
 * 统一 DoT 语义：灼烧 / 中毒 / 感电 / 裂伤（风化）
 */

import { t } from '../i18n/index.js';
import { triggerLastStand } from './battleBoss.js';
import { BATTLE_EVENT_TYPES } from './battleEventBus.js';
import type { BattleContext, Combatant, DotStack } from '../types/battle.js';
import type { applyIncomingDamage as IncomingDamage } from './battleIncoming.js';

function dotKey(type: DotStack['type'], sourceId?: string): string {
  return `${type}::${sourceId || 'env'}`;
}

function dotDamageMultiplier(attacker: Combatant | null | undefined, type: DotStack['type']): number {
  return (1 + (attacker?.suDotDmgBonus || 0) + (type === 'burn' ? (attacker?.suBurnDmgBonus || 0) + (attacker?.suFireDmg || 0) : 0)) * (1 + (attacker?.suAllDmg || 0));
}

export function ensureDotStacks(combatant: Combatant): DotStack[] {
  if (!combatant.dotStacks) combatant.dotStacks = [];
  return combatant.dotStacks;
}

export function syncBurnLikeStatus(combatant: Combatant): void {
  const active = (combatant.dotStacks || []).filter(row => (row.type === 'burn' || row.type === 'poison') && row.duration > 0);
  const longest = active.reduce<DotStack | undefined>((best, row) => !best || row.duration > best.duration ? row : best, undefined);
  combatant.isBurning = Boolean(longest);
  combatant.burnDuration = longest?.duration ?? 0;
  combatant.burnDamageRate = longest?.maxHpRatio ?? 0.05;
  combatant.burnLabel = longest ? labelDot(longest.type) : t('battle.label.burn');
}

/** 元素异常和击破的灼烧刷新持续时间与倍率，不额外增加技能叠层。 */
export function refreshElementalBurn(defender: Combatant, attacker: Combatant, duration: number, rate: number): void {
  const stacks = ensureDotStacks(defender);
  const existing = stacks.find(row => row.type === 'burn' && row.duration > 0);
  if (existing) {
    existing.duration = Math.max(existing.duration, duration);
    existing.maxHpRatio = Math.max(existing.maxHpRatio, rate);
    existing.damageMult = Math.max(existing.damageMult ?? 1, dotDamageMultiplier(attacker, 'burn'));
    existing.detonateBonus = Math.max(existing.detonateBonus || 0, attacker.suDotDetonate || 0);
  } else {
    stacks.push({ key: dotKey('burn', attacker.entityId), type: 'burn', sourceId: attacker.entityId, sourceName: attacker.name, duration, maxHpRatio: rate, stacks: 1, damageMult: dotDamageMultiplier(attacker, 'burn'), detonateBonus: attacker.suDotDetonate });
  }
  syncBurnLikeStatus(defender);
}

export function setElementalShock(defender: Combatant, attacker: Combatant, duration = 2): void {
  defender.elementalStatuses ??= {};
  defender.elementalStatuses.shocked = Math.max(defender.elementalStatuses.shocked || 0, duration);
  defender.suShockDamageMult = dotDamageMultiplier(attacker, 'shock');
  defender.suShockDetonate = attacker.suDotDetonate || 0;
}

/** 从 legacy 灼烧/中毒 同步到栈（applyDamageOverTime 后调用） */
export function registerBurnLikeDot(defender: Combatant, attacker: Combatant | null | undefined, type: 'burn' | 'poison'): void {
  if (!defender.isBurning || (defender.burnDuration || 0) <= 0) return;
  const stacks = ensureDotStacks(defender);
  const k = dotKey(type, attacker?.entityId);
  let row = stacks.find(s => s.key === k && s.type === type);
  if (!row) {
    row = { key: k, type, sourceId: attacker?.entityId, sourceName: attacker?.name, maxHpRatio: defender.burnDamageRate || 0.05, duration: defender.burnDuration || 1, stacks: 1, damageMult: dotDamageMultiplier(attacker, type), detonateBonus: attacker?.suDotDetonate };
    stacks.push(row);
  } else {
    row.maxHpRatio = Math.max(row.maxHpRatio, defender.burnDamageRate || 0.05);
    row.duration = Math.max(row.duration, defender.burnDuration || 1);
    row.stacks = Math.min(5, (row.stacks || 1) + 1);
  }
  syncBurnLikeStatus(defender);
}

export function addShockDot(defender: Combatant, attacker: Combatant | null | undefined, duration = 2): void {
  const stacks = ensureDotStacks(defender);
  const k = dotKey('shock', attacker?.entityId);
  let row = stacks.find(s => s.key === k && s.type === 'shock');
  if (!row) {
    row = { key: k, type: 'shock', sourceId: attacker?.entityId, sourceName: attacker?.name, maxHpRatio: 0.03, duration, stacks: 1, damageMult: dotDamageMultiplier(attacker, 'shock'), detonateBonus: attacker?.suDotDetonate };
    stacks.push(row);
  } else {
    row.duration = Math.max(row.duration, duration);
    row.stacks = Math.min(4, (row.stacks || 1) + 1);
  }
}

export function addBleedDot(defender: Combatant, attacker: Combatant | null | undefined, ratio = 0.04, duration = 3): void {
  const stacks = ensureDotStacks(defender);
  const k = dotKey('bleed', attacker?.entityId);
  if (attacker?.suDotStackCap !== undefined) {
    const cap = 5 + Math.floor(attacker.suDotStackCap);
    const same = stacks.filter(row => row.key === k && row.duration > 0);
    if (same.length >= cap) stacks.splice(stacks.indexOf(same.reduce((a, b) => a.duration <= b.duration ? a : b)), 1);
  }
  stacks.push({ key: k, type: 'bleed', sourceId: attacker?.entityId, sourceName: attacker?.name, maxHpRatio: ratio, duration, stacks: 1, damageMult: dotDamageMultiplier(attacker, 'bleed'), detonateBonus: attacker?.suDotDetonate });
}

export function tickDotsAtTurnStart(combatant: Combatant, applyIncomingDamage: typeof IncomingDamage, logs: string[]): void {
  const bonus = combatant.debuffs?.some(d => d.stat === 'def' && d.value < 0) ? 1.08 : 1;

  if (combatant.isBurning && !combatant.dotStacks?.some(row => row.type === 'burn' || row.type === 'poison')) {
    ensureDotStacks(combatant).push({
      key: dotKey('burn', 'legacy'),
      type: 'burn',
      sourceName: t('battle.dot.legacy'),
      maxHpRatio: combatant.burnDamageRate || 0.05,
      duration: combatant.burnDuration || 1,
      stacks: 1,
    });
  }

  const next = [];
  for (const row of ensureDotStacks(combatant)) {
    if (row.duration <= 0) continue;
    const windshearBonus = (combatant.elementalStatuses?.windshear || 0) > 0 ? 1.25 : 1;
    const mult = row.maxHpRatio * (row.stacks || 1) * bonus * windshearBonus * (row.damageMult ?? 1);
    const raw = Math.max(1, Math.floor(combatant.maxHp * mult + 1e-9));
    const result = applyIncomingDamage(combatant, raw);
    logs.push(t('battle.dot.line', {
      label: labelDot(row.type),
      name: combatant.name,
      src: row.sourceName || '?',
      dmg: result.hpDamage,
      abs: result.absorbed ? t('battle.shieldAbsorb', { n: result.absorbed }) : '',
    }));
    triggerLastStand(combatant, logs);
    if (row.detonateBonus && combatant.currentHp > 0) {
      const extra = applyIncomingDamage(combatant, raw * row.detonateBonus);
      logs.push(t('su.effect.detonate', { name: combatant.name, n: extra.hpDamage }));
    }
    row.duration -= 1;
    if (row.duration > 0) next.push(row);
  }
  combatant.dotStacks = next;

  const wasBurning = combatant.isBurning;
  syncBurnLikeStatus(combatant);
  if (wasBurning && !combatant.isBurning) logs.push(t('battle.dot.cleared', { name: combatant.name }));
}

function labelDot(type: DotStack['type']): string {
  const key = { burn: 'battle.dot.label.burn', poison: 'battle.dot.label.poison', shock: 'battle.dot.label.shock', bleed: 'battle.dot.label.bleed' }[type];
  return key ? t(key) : type;
}

/** @param {import('../types/battle.js').BattleContext | null} [battleCtx] */
export function detonateDotsOnTarget(defender: Combatant, attacker: Combatant, mult: number, applyIncomingDamage: typeof IncomingDamage, logs: string[], battleCtx: BattleContext | null = null): number {
  const stacks = ensureDotStacks(defender);
  let sum = 0;
  for (const row of stacks) {
    sum += defender.maxHp * ((row.maxHpRatio || 0.05) * (row.stacks || 1) * (row.damageMult ?? 1));
  }
  if ((defender.elementalStatuses?.shocked || 0) > 0) sum += defender.maxHp * 0.03 * (defender.suShockDamageMult || 1);
  if (sum <= 0) {
    logs.push(t('battle.detonate.empty'));
    return 0;
  }
  const dmg = Math.max(1, Math.floor(sum * mult));
  const result = applyIncomingDamage(defender, dmg);
  logs.push(t('battle.detonate.dmg', { att: attacker.name, def: defender.name, dmg: result.hpDamage }));
  if (battleCtx?.events) {
    const ev = battleCtx.events.emit(BATTLE_EVENT_TYPES.DOT_DETONATE, { dmg: result.hpDamage });
    if (ev) logs.push(ev);
  }
  defender.dotStacks = [];
  if (defender.elementalStatuses) defender.elementalStatuses.shocked = 0;
  syncBurnLikeStatus(defender);
  return result.hpDamage;
}
