import { getResonance } from '../config/simulatedUniverse/resonance.js';
import { PATH_IDS } from '../config/paths.config.js';
import { applyIncomingDamage, grantCombatantShield } from './battleIncoming.js';
import { healCombatant } from './battleHealing.js';
import { getCombatStats } from './battleModifiers.js';
import { addEnergy } from './battleSpEnergy.js';
import { addSp } from './battleResourceContext.js';
import { ACTION_THRESHOLD } from './battleActionTimeline.js';
import { applyToughnessOnHit } from './battleToughness.js';
import { detonateDotsOnTarget, addBleedDot, syncBurnLikeStatus } from './battleDotSystem.js';
import { SKILLS } from '../config/skills.config.js';
import { t } from '../i18n/index.js';
import type { BattleContext, Combatant } from '../types/battle.js';

function freeze(unit: Combatant, source: Combatant, turns: number, shatter: number, logs: string[]) {
  unit.isStunned = true;
  unit.stunDuration = Math.max(unit.stunDuration || 0, turns);
  if (shatter > 0) {
    unit.suFrozenSourceAtk = getCombatStats(source).atk * (1 + (source.suAllDmg || 0));
    unit.suShatterDmg = shatter;
  }
  logs.push(t('su.effect.freeze', { name: unit.name }));
}

export function applySimUniverseOpeningEffects(players: Combatant[], enemies: Combatant[], context: BattleContext): string[] {
  if (!context.isSimUniverse || context.suOpeningEffectsUsed) return [];
  context.suOpeningEffectsUsed = true;
  const allies = players.filter(unit => unit.currentHp > 0 && !unit.untargetable);
  const opponents = enemies.filter(unit => unit.currentHp > 0 && !unit.untargetable);
  const source = [...allies].sort((a, b) => getCombatStats(b).atk - getCombatStats(a).atk)[0];
  if (!source || !opponents.length) return [];
  const blessings = context.suBlessingEffects || {};
  const logs: string[] = [];
  const freezeExtra = Math.floor(blessings.freezeExtend || 0);
  if (blessings.startFreezeChance && Math.random() < blessings.startFreezeChance) {
    for (const enemy of opponents) freeze(enemy, source, 1 + freezeExtra, blessings.shatterDmg || 0, logs);
  }
  return [...logs, ...tryApplySimUniverseResonance(players, enemies, context)];
}

/** 无可治疗/引爆目标时延迟到首次有效时机，其他回响开场自动释放。 */
export function tryApplySimUniverseResonance(players: Combatant[], enemies: Combatant[], context: BattleContext): string[] {
  if (!context.isSimUniverse) return [];
  const allies = players.filter(unit => unit.currentHp > 0 && !unit.untargetable);
  const opponents = enemies.filter(unit => unit.currentHp > 0 && !unit.untargetable);
  const source = [...allies].sort((a, b) => getCombatStats(b).atk - getCombatStats(a).atk)[0];
  if (!source || !opponents.length) return [];
  const blessings = context.suBlessingEffects || {};
  const freezeExtra = Math.floor(blessings.freezeExtend || 0);
  const logs: string[] = [];
  const state = context.suResonance;
  const resonance = state && !state.used ? getResonance(state.path) : null;
  if (!state || !resonance) return logs;
  if (state.path === PATH_IDS.nihility && !opponents.some(unit => unit.dotStacks?.some(stack => stack.duration > 0) || (unit.elementalStatuses?.shocked || 0) > 0)) return logs;
  if (state.path === PATH_IDS.abundance && !allies.some(unit => unit.currentHp < unit.maxHp || unit.debuffs.length > 0 || unit.isStunned || unit.dotStacks?.length)) return logs;
  state.used = true;
  const params = state.enhanced ? { ...resonance.skill, ...resonance.enhanced } : resonance.skill;
  const value = (key: string) => Number(params[key]) || 0;
  logs.push(t('su.effect.resonance', { name: state.enhanced ? resonance.enhanced.name : resonance.name }));
  const attack = getCombatStats(source).atk;
  const damage = (target: Combatant, amount: number) => {
    const shapeBonus = state.path === PATH_IDS.hunt ? blessings.singleTargetDmg || 0 : blessings.aoeDmg || 0;
    const result = applyIncomingDamage(target, Math.max(1, Math.floor(amount * (1 + (source.suAllDmg || 0)) * (1 + shapeBonus))));
    logs.push(t('su.effect.resonanceDamage', { name: target.name, n: result.hpDamage }));
    return result;
  };

  switch (state.path) {
    case PATH_IDS.destruction: {
      const ratio = value('damageMult') * (params.lowHpDoubleDmg && source.currentHp < source.maxHp * 0.5 ? 2 : 1);
      let killed = false;
      for (const target of opponents) {
        damage(target, attack * ratio);
        killed ||= target.currentHp <= 0;
      }
      if (killed && value('killHealPct')) logs.push(t('battle.heal.generic', { name: source.name, n: healCombatant(source, source.maxHp * value('killHealPct')) }));
      break;
    }
    case PATH_IDS.hunt: {
      const target = [...opponents].sort((a, b) => a.currentHp - b.currentHp)[0];
      damage(target, attack * value('damageMult'));
      const extra = target.currentHp > 0 ? target : opponents.find(unit => unit.currentHp > 0);
      if (extra && value('extraHitMult')) damage(extra, attack * value('extraHitMult'));
      if (params.advancePct) {
        logs.push(t('battle.tl.forward', { name: source.name, pct: 100, b: Math.round(source.actionGauge), a: ACTION_THRESHOLD }));
        source.actionGauge = ACTION_THRESHOLD;
      }
      break;
    }
    case PATH_IDS.erudition: {
      for (const target of opponents) {
        damage(target, attack * value('damageMult'));
        if (target.currentHp <= 0) continue;
        const oldToughness = target.toughness || 0;
        const oldEfficiency = source.toughnessEff || 0;
        const before = target.currentHp;
        source.toughnessEff = oldEfficiency + value('toughnessMultBonus');
        try { applyToughnessOnHit(source, target, { ...SKILLS.basic_attack, element: source.element }, logs, applyIncomingDamage, {}, context); }
        finally { source.toughnessEff = oldEfficiency; }
        if (oldToughness > 0 && target.toughness === 0 && target.currentHp > 0 && value('breakBonusDmg')) damage(target, (before - target.currentHp) * value('breakBonusDmg'));
      }
      break;
    }
    case PATH_IDS.harmony:
      for (const unit of allies) {
        unit.buffs.push({ stat: 'atk', value: value('atkPct'), duration: value('duration') });
        unit.buffs.push({ stat: 'spd', value: value('spdPct'), duration: value('duration') });
        if (value('critRate')) unit.buffs.push({ stat: 'crit', value: value('critRate') * 100, duration: value('duration'), mode: 'flat' });
        if (value('critDmg')) unit.buffs.push({ stat: 'critDmg', value: value('critDmg'), duration: value('duration'), mode: 'flat' });
      }
      if (value('spRestore')) addSp(source, context, value('spRestore'));
      break;
    case PATH_IDS.nihility:
      for (const target of opponents) {
        const stacks = [...(target.dotStacks || [])];
        const shocked = target.elementalStatuses?.shocked || 0;
        detonateDotsOnTarget(target, source, value('detonateMult'), applyIncomingDamage, logs, context);
        target.dotStacks = stacks;
        if (target.elementalStatuses) target.elementalStatuses.shocked = shocked;
        syncBurnLikeStatus(target);
        for (let i = 0; i < value('applyBleedStacks') && target.currentHp > 0; i++) addBleedDot(target, source);
      }
      break;
    case PATH_IDS.preservation:
      for (const unit of allies) {
        unit.suResonanceShieldCurrent = grantCombatantShield(unit, unit.maxHp * value('shieldPct'));
        unit.suResonanceShieldTurns = value('duration');
        unit.suResonanceShieldReduce = value('dmgReduction');
        logs.push(t('su.effect.healShield', { name: unit.name, n: unit.suResonanceShieldCurrent }));
      }
      break;
    case PATH_IDS.abundance:
      for (const unit of allies) {
        logs.push(t('battle.heal.generic', { name: unit.name, n: healCombatant(unit, unit.maxHp * value('healPct')) }));
        if (params.cleanseAll) {
          unit.debuffs = [];
          unit.dotStacks = [];
          syncBurnLikeStatus(unit);
          for (const key of ['soaked', 'windshear', 'shocked', 'shadowblight', 'entangled', 'imprisoned']) if (unit.elementalStatuses) unit.elementalStatuses[key] = 0;
          unit.isStunned = false;
          unit.stunDuration = 0;
          unit.suFrozenSourceAtk = undefined;
        }
        if (value('energyRestore')) addEnergy(unit, value('energyRestore'));
      }
      break;
    case PATH_IDS.remembrance:
      for (const target of opponents) {
        damage(target, attack * value('damageMult'));
        if (target.currentHp > 0) freeze(target, source, value('freezeDuration') + freezeExtra, params.shatterOnThaw ? blessings.shatterDmg || 0.25 : blessings.shatterDmg || 0, logs);
      }
      break;
  }
  return logs;
}

export function finishUnusedResonance(context: BattleContext): string[] {
  const state = context.suResonance;
  const resonance = state && !state.used ? getResonance(state.path) : null;
  if (!state || !resonance) return [];
  state.used = true;
  return [t('su.effect.resonanceUnused', { name: state.enhanced ? resonance.enhanced.name : resonance.name })];
}
