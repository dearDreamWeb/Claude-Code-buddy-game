/**
 * 元素异常联动：施加 / 扩散 / 回合处理（技能 element 先规范化到 7 属性）
 */

import { migrateElement } from './elementRegistry.js';
import { t } from '../i18n/index.js';
import { refreshElementalBurn, syncBurnLikeStatus, setElementalShock } from './battleDotSystem.js';
import type { Combatant, SkillDefinition } from '../types/battle.js';
import type { applyIncomingDamage as IncomingDamage } from './battleIncoming.js';
import { consumeCombatantShield, grantCombatantShield } from './battleIncoming.js';
import { healCombatant } from './battleHealing.js';

export function applyElementalAnomaly(attacker: Combatant, defender: Combatant, skill: SkillDefinition, logs: string[], applyIncomingDamage: typeof IncomingDamage): void {
  if (!skill?.element) return;
  const chanceBase = skill.type === 'ultimate' ? 0.9
    : skill.type === 'active' ? 0.65
    : (skill.type === 'heal' || skill.type === 'buff' || skill.type === 'debuff') ? 0.55
    : 0.35;
  const chanceBonus = attacker.specializationBonuses?.ailmentChance || 0;
  const triggerChance = Math.min(1, chanceBase + chanceBonus);
  if (Math.random() > triggerChance) return;

  const el = migrateElement(skill.element);
  const defenderStatuses = defender.elementalStatuses ??= {};
  const attackerStatuses = attacker.elementalStatuses ??= {};

  switch (el) {
    case 'fire':
      if (!defender.dotStacks?.some(row => row.type === 'burn' && row.duration >= 3)) {
        refreshElementalBurn(defender, attacker, 3, 0.06);
        logs.push(t('battle.elem.fireIgnite', { name: defender.name }));
      }
      if ((defender.elementalStatuses?.windshear || 0) > 0) {
        defenderStatuses.windshear = 0;
        const result = applyIncomingDamage(defender, Math.max(1, Math.floor(defender.maxHp * 0.05 * (1 + (attacker.suAllDmg || 0)) * (1 + (attacker.suFireDmg || 0)))));
        logs.push(t('battle.elem.fireDetonate', { n: result.hpDamage }));
      }
      break;
    case 'ice':
      defenderStatuses.soaked = Math.max(defenderStatuses.soaked || 0, 2);
      logs.push(t('battle.elem.soaked', { name: defender.name }));
      if (defender.dotStacks?.some(row => row.type === 'burn' && row.duration > 0) ||
          (defender.isBurning && !defender.dotStacks?.some(row => row.type === 'burn' || row.type === 'poison'))) {
        defender.dotStacks = (defender.dotStacks || []).filter(row => row.type !== 'burn');
        syncBurnLikeStatus(defender);
        defender.debuffs.push({ stat: 'atk', value: -0.15, duration: 2 });
        logs.push(t('battle.elem.steam', { name: defender.name }));
      }
      break;
    case 'wind':
      defenderStatuses.windshear = Math.max(defenderStatuses.windshear || 0, 2);
      logs.push(t('battle.elem.windMark', { name: defender.name }));
      extendElementalStatus(defender, logs);
      break;
    case 'thunder':
      setElementalShock(defender, attacker);
      logs.push(t('battle.elem.shock', { name: defender.name }));
      if ((defender.elementalStatuses.soaked || 0) > 0) {
        defenderStatuses.soaked = 0;
        defender.isStunned = true;
        defender.stunDuration = Math.max(defender.stunDuration || 0, 1);
        const result = applyIncomingDamage(defender, Math.max(1, Math.floor(defender.maxHp * 0.06 * (1 + (attacker.suAllDmg || 0)))));
        logs.push(t('battle.elem.paralyze', { n: result.hpDamage }));
      }
      break;
    case 'quantum':
      attackerStatuses.radiance = Math.max(attackerStatuses.radiance || 0, 2);
      logs.push(t('battle.elem.radianceGain', { name: attacker.name }));
      if ((defender.elementalStatuses.shadowblight || 0) > 0) {
        defenderStatuses.shadowblight = 0;
        const result = applyIncomingDamage(defender, Math.max(1, Math.floor(defender.maxHp * 0.07 * (1 + (attacker.suAllDmg || 0)))));
        const shield = Math.max(1, Math.floor(attacker.maxHp * 0.05 * (1 + (attacker.specializationBonuses?.shieldPower || 0))));
        const granted = grantCombatantShield(attacker, shield);
        logs.push(t('battle.elem.radianceBurst', { dmg: result.hpDamage, shield: granted }));
      }
      break;
    case 'imaginary':
      defenderStatuses.shadowblight = Math.max(defenderStatuses.shadowblight || 0, 2);
      logs.push(t('battle.elem.shadowblight', { name: defender.name }));
      if ((defender.elementalStatuses.radiance || 0) > 0) {
        defenderStatuses.radiance = 0;
        const heal = Math.max(1, Math.floor(attacker.maxHp * 0.06));
        const healed = healCombatant(attacker, heal);
        if (defender.shield > 0) {
          const stolen = Math.min(defender.shield, Math.max(1, Math.floor(defender.shield * 0.4)));
          consumeCombatantShield(defender, stolen);
          logs.push(t('battle.elem.shadowSteal', { name: defender.name, shield: stolen }));
        }
        logs.push(t('battle.elem.shadowDrain', { name: attacker.name, heal: healed }));
      }
      break;
    case 'physical':
      defender.debuffs.push({ stat: 'def', value: -0.08, duration: 2 });
      logs.push(t('battle.elem.physicalBreak', { name: defender.name }));
      break;
    default:
      break;
  }
}

function extendElementalStatus(defender: Combatant, logs: string[]): void {
  const candidates = [
    { key: 'isBurning', label: defender.burnLabel || t('battle.label.burn') },
    { key: 'shocked', label: t('battle.label.shocked') },
    { key: 'soaked', label: t('battle.label.soaked') },
    { key: 'shadowblight', label: t('battle.label.shadowblight') },
  ];
  for (const candidate of candidates) {
    if (candidate.key === 'isBurning' && defender.isBurning) {
      const active = (defender.dotStacks || []).filter(row => (row.type === 'burn' || row.type === 'poison') && row.duration > 0);
      if (active.length > 0) {
        for (const row of active) row.duration += 1;
        syncBurnLikeStatus(defender);
      } else {
        defender.burnDuration = (defender.burnDuration || 0) + 1;
      }
      logs.push(t('battle.elem.windSpread', { label: candidate.label }));
      return;
    }
    if (candidate.key !== 'isBurning' && (defender.elementalStatuses?.[candidate.key] || 0) > 0) {
      if (defender.elementalStatuses) defender.elementalStatuses[candidate.key] += 1;
      logs.push(t('battle.elem.windSpread', { label: candidate.label }));
      return;
    }
  }
}

export function processElementalStatuses(combatant: Combatant, logs: string[], applyIncomingDamage: typeof IncomingDamage): void {
  if (!combatant.elementalStatuses) return;

  if (combatant.elementalStatuses.shocked > 0) {
    const extraRate = combatant.elementalStatuses.windshear > 0 ? 0.01 : 0;
    const raw = Math.max(1, Math.floor(combatant.maxHp * ((0.03 + extraRate) * (combatant.suShockDamageMult || 1)) + 1e-9));
    const result = applyIncomingDamage(combatant, raw);
    logs.push(t('battle.elem.shockTick', {
      name: combatant.name,
      dmg: result.hpDamage,
      shield: result.absorbed > 0 ? t('battle.shieldAbsorb', { n: result.absorbed }) : '',
    }));
    if (combatant.currentHp > 0 && combatant.suShockDetonate) {
      const extra = applyIncomingDamage(combatant, raw * combatant.suShockDetonate);
      logs.push(t('su.effect.detonate', { name: combatant.name, n: extra.hpDamage }));
    }
    combatant.elementalStatuses.shocked -= 1;
    if (combatant.elementalStatuses.shocked <= 0) logs.push(t('battle.elem.shockEnd', { name: combatant.name }));
  }

  if (combatant.currentHp <= 0) return;

  if (combatant.elementalStatuses.radiance > 0) {
    const heal = Math.max(1, Math.floor(combatant.maxHp * 0.03));
    const healed = healCombatant(combatant, heal);
    combatant.currentMp = Math.min(combatant.maxMp, combatant.currentMp + 5);
    logs.push(t('battle.elem.radianceTick', { name: combatant.name, heal: healed }));
    combatant.elementalStatuses.radiance -= 1;
    if (combatant.elementalStatuses.radiance <= 0) logs.push(t('battle.elem.radianceEnd', { name: combatant.name }));
  }

  for (const key of ['soaked', 'windshear', 'shadowblight', 'entangled', 'imprisoned'] as const) {
    if ((combatant.elementalStatuses[key] || 0) <= 0) continue;
    combatant.elementalStatuses[key] -= 1;
    if (combatant.elementalStatuses[key] <= 0) {
      const label = {
        soaked: t('battle.label.soaked'),
        windshear: t('battle.label.windshear'),
        shadowblight: t('battle.label.shadowblight'),
        entangled: t('battle.label.entangled'),
        imprisoned: t('battle.label.imprisoned'),
      }[key];
      logs.push(t('battle.elem.statusEnd', { name: combatant.name, label }));
    }
  }
}
