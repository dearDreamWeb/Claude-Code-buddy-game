/**
 * 技能成长计算：效果缩放 + 有效技能 + 成长摘要
 */

import { SKILLS } from '../config/skills.config.js';
import { SPECIALIZATIONS } from './skillGrowthData.js';
import type { SkillDefinition, SkillEffect } from '../types/battle.js';
import type { Pet } from '../types/game.js';

type SkillGrowthEntity = Partial<Pick<Pet, 'skillLevels' | 'specialization'>>;
const skillCatalog: Record<string, SkillDefinition> = SKILLS;

export interface EffectiveSkill extends SkillDefinition {
  baseDamageMult: number;
  skillLevel: number;
  specializationId: string;
}

export function getSpecializationConfig(id = 'balanced') {
  return SPECIALIZATIONS[id] || SPECIALIZATIONS.balanced;
}

function cloneEffect(effect: SkillEffect): SkillEffect;
function cloneEffect(effect: SkillEffect | null): SkillEffect | null;
function cloneEffect(effect: SkillEffect | null): SkillEffect | null {
  return effect ? JSON.parse(JSON.stringify(effect)) : null;
}

function roundNumber(value: number, precision = 3): number {
  return Number(value.toFixed(precision));
}

function getUpgradeProfile(skill: Pick<SkillDefinition, 'type'>) {
  switch (skill.type) {
    case 'ultimate': return { damage: 0.14, heal: 0.12, potency: 0.1, ailmentChance: 0.03, durationAt: [3, 5] };
    case 'heal':     return { damage: 0.04, heal: 0.12, potency: 0.1, ailmentChance: 0.02, durationAt: [4] };
    case 'buff':
    case 'debuff':   return { damage: 0.04, heal: 0.08, potency: 0.1, ailmentChance: 0.02, durationAt: [4] };
    case 'active':   return { damage: 0.09, heal: 0.08, potency: 0.07, ailmentChance: 0.02, durationAt: [5] };
    default:         return { damage: 0, heal: 0, potency: 0, ailmentChance: 0, durationAt: [] };
  }
}

function calcDurationBonus(level: number, profile: ReturnType<typeof getUpgradeProfile>): number {
  return profile.durationAt.filter(threshold => level >= threshold).length;
}

function scaleEffectValue(value: number, multiplier: number): number {
  if (!Number.isFinite(value)) return value;
  return Math.abs(value) <= 1
    ? roundNumber(value * multiplier, 4)
    : roundNumber(value * multiplier, 2);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function applyScaledEffects(effect: SkillEffect | null, multiplier: number, chanceBonus: number, durationBonus: number): SkillEffect | null {
  if (!effect) return effect;
  const next = cloneEffect(effect);
  if (isFiniteNumber(next.healPercent)) next.healPercent = roundNumber(next.healPercent * multiplier, 4);
  if (isFiniteNumber(next.value))       next.value = scaleEffectValue(next.value, multiplier);
  if (isFiniteNumber(next.atkBuff))     next.atkBuff = roundNumber(next.atkBuff * multiplier, 4);
  if (isFiniteNumber(next.spdBuff))     next.spdBuff = roundNumber(next.spdBuff * multiplier, 4);
  if (isFiniteNumber(next.spdDebuff))   next.spdDebuff = roundNumber(next.spdDebuff * multiplier, 4);
  if (isFiniteNumber(next.critBuff))    next.critBuff = Math.round(next.critBuff * multiplier);
  if (isFiniteNumber(next.enemyDefDebuff)) next.enemyDefDebuff = roundNumber(next.enemyDefDebuff * multiplier, 4);
  if (isFiniteNumber(next.burnDmgRate)) next.burnDmgRate = roundNumber(next.burnDmgRate * (1 + (multiplier - 1) * 0.8), 4);
  if (isFiniteNumber(next.stunChance))  next.stunChance = Math.min(1, roundNumber(next.stunChance + chanceBonus, 4));
  if (isFiniteNumber(next.burnChance))  next.burnChance = Math.min(1, roundNumber(next.burnChance + chanceBonus, 4));
  if (isFiniteNumber(next.duration))    next.duration += durationBonus;
  if (isFiniteNumber(next.buffDuration)) next.buffDuration += durationBonus;
  if (isFiniteNumber(next.stunDuration) && durationBonus > 0) next.stunDuration += 1;
  if (isFiniteNumber(next.burnDuration) && durationBonus > 0) next.burnDuration += durationBonus;
  return next;
}

export function getSkillLevel(entity: SkillGrowthEntity | null | undefined, skillId: string): number {
  return Math.max(0, Math.min(5, Number(entity?.skillLevels?.[skillId] || 0)));
}

export function getEffectiveSkill(skillId: string, entity: SkillGrowthEntity | null | undefined): EffectiveSkill | null {
  const base = skillCatalog[skillId];
  if (!base) return null;

  const level = getSkillLevel(entity, skillId);
  const specialization = getSpecializationConfig(entity?.specialization);
  const profile = getUpgradeProfile(base);
  const next: EffectiveSkill = {
    ...base,
    effect: cloneEffect(base.effect),
    baseDamageMult: base.damageMult,
    skillLevel: level,
    specializationId: specialization.id,
  };

  const damageBonus = base.type === 'ultimate'
    ? specialization.bonuses.ultimateDamage
    : specialization.bonuses.skillDamage;
  const potencyBonus = base.type === 'debuff'
    ? specialization.bonuses.debuffPower
    : (base.type === 'heal' || base.type === 'buff')
      ? specialization.bonuses.healPower * 0.5 : 0;
  const effectMultiplier = 1 + level * profile.potency + potencyBonus;
  const healMultiplier = 1 + level * profile.heal + specialization.bonuses.healPower;
  const durationBonus = calcDurationBonus(level, profile);
  const ailmentChanceBonus = level * profile.ailmentChance + specialization.bonuses.ailmentChance;

  if (Number.isFinite(next.damageMult) && next.damageMult > 0) {
    next.damageMult = roundNumber(next.damageMult * (1 + level * profile.damage + damageBonus), 4);
  }
  next.effect = applyScaledEffects(next.effect, Math.max(0.7, effectMultiplier), ailmentChanceBonus, durationBonus);
  if (next.effect?.healPercent) {
    next.effect.healPercent = roundNumber(next.effect.healPercent * healMultiplier, 4);
  }
  return next;
}

export function buildSkillGrowthSummary(skillId: string, entity: SkillGrowthEntity | null | undefined) {
  const base = skillCatalog[skillId];
  const effective = getEffectiveSkill(skillId, entity);
  if (!base || !effective) return null;
  return {
    skill: effective,
    level: effective.skillLevel,
    baseDamageMult: base.damageMult || 0,
    finalDamageMult: effective.damageMult || 0,
    description: summarizeSkillGrowth(base, effective),
  };
}

export function summarizeSkillGrowth(base: SkillDefinition, effective: SkillDefinition): string {
  const parts = [];
  if ((base.damageMult || 0) !== (effective.damageMult || 0) && effective.damageMult) {
    parts.push(`倍率 ${(base.damageMult || 0).toFixed(2)} → ${(effective.damageMult || 0).toFixed(2)}`);
  }
  if (base.effect?.healPercent && effective.effect?.healPercent) {
    parts.push(`治疗 ${(base.effect.healPercent * 100).toFixed(0)}% → ${(effective.effect.healPercent * 100).toFixed(0)}%`);
  }
  if (base.effect?.value !== undefined && effective.effect?.value !== undefined && base.effect.value !== effective.effect.value) {
    const fmt = (v: number) => Math.abs(v) <= 1 ? `${Math.round(v * 100)}%` : `${v}`;
    parts.push(`效果 ${fmt(base.effect.value)} → ${fmt(effective.effect.value)}`);
  }
  if (base.effect?.stunChance !== undefined && base.effect.stunChance !== effective.effect?.stunChance) {
    parts.push(`眩晕率 ${Math.round(base.effect.stunChance * 100)}% → ${Math.round((effective.effect?.stunChance || 0) * 100)}%`);
  }
  if (base.effect?.burnChance !== undefined && base.effect.burnChance !== effective.effect?.burnChance) {
    parts.push(`异常率 ${Math.round(base.effect.burnChance * 100)}% → ${Math.round((effective.effect?.burnChance || 0) * 100)}%`);
  }
  if (base.effect?.duration !== undefined && base.effect.duration !== effective.effect?.duration) {
    parts.push(`持续 ${base.effect.duration} → ${effective.effect?.duration} 回合`);
  }
  return parts.length > 0 ? parts.join('，') : '当前等级未提供额外成长';
}
