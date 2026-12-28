/**
 * 受击伤害与护盾结算（供 battleSkill / DoT / 击破等复用）
 */

import type { DotStack } from '../types/battle.js';
import { t } from '../i18n/index.js';

interface DamageTarget {
  isPlayer: boolean;
  currentHp: number;
  maxHp?: number;
  shield: number;
  ignoreDamage?: boolean;
  untargetable?: boolean;
  _envIncomingMult?: number;
  _envDamageTakenMult?: number;
  suLowHpReduce?: number;
  suDamageReduce?: number;
  suShieldBonus?: number;
  suDotVuln?: number;
  suDotVulnCap?: number;
  dotStacks?: DotStack[];
  name?: string;
  currentEnergy?: number;
  maxEnergy?: number;
  suReviveOnce?: boolean;
  suReviveHpPct?: number;
  suReviveEnergy?: number;
  suReviveUsed?: boolean;
  suOverhealShieldCurrent?: number;
  suResonanceShieldCurrent?: number;
  suResonanceShieldReduce?: number;
  suResonanceShieldTurns?: number;
  elementalStatuses?: Record<string, number>;
  pendingBattleLogs?: string[];
}

export function grantCombatantShield(unit: Pick<DamageTarget, 'shield' | 'suShieldBonus'>, amount: number): number {
  const granted = Math.max(0, Math.floor(amount * (1 + (unit.suShieldBonus || 0)) + 1e-9));
  unit.shield = (unit.shield || 0) + granted;
  return granted;
}

export function consumeCombatantShield(unit: Pick<DamageTarget, 'shield' | 'suResonanceShieldCurrent' | 'suOverhealShieldCurrent'>, amount: number): number {
  const absorbed = Math.min(unit.shield || 0, Math.max(0, amount));
  unit.shield -= absorbed;
  const resonanceAbsorbed = Math.min(unit.suResonanceShieldCurrent || 0, absorbed);
  unit.suResonanceShieldCurrent = Math.max(0, (unit.suResonanceShieldCurrent || 0) - resonanceAbsorbed);
  unit.suOverhealShieldCurrent = Math.max(0, (unit.suOverhealShieldCurrent || 0) - (absorbed - resonanceAbsorbed));
  return absorbed;
}

export function applyIncomingDamage(defender: DamageTarget, amount: number): { hpDamage: number; actualHpDamage: number; absorbed: number; shieldBroken: boolean } {
  if (defender.ignoreDamage || defender.untargetable || defender.currentHp <= 0) {
    return { hpDamage: 0, actualHpDamage: 0, absorbed: 0, shieldBroken: false };
  }
  const mult = defender.isPlayer
    ? (defender._envIncomingMult ?? 1)
    : (defender._envDamageTakenMult ?? 1);
  const lowHpReduction = defender.maxHp && defender.currentHp < defender.maxHp * 0.2
    ? Math.min(1, Math.max(0, defender.suLowHpReduce || 0))
    : 0;
  const reduction = Math.min(1, Math.max(0, defender.suDamageReduce || 0));
  const dotCount = (defender.dotStacks || []).filter(stack => stack.duration > 0).reduce((sum, stack) => sum + stack.stacks, 0) + ((defender.elementalStatuses?.shocked || 0) > 0 ? 1 : 0);
  const dotVulnerability = Math.min(defender.suDotVulnCap || 0, dotCount * (defender.suDotVuln || 0));
  const resonanceReduction = defender.shield > 0 && defender.suResonanceShieldTurns ? defender.suResonanceShieldReduce || 0 : 0;
  let remaining = Math.max(0, Math.floor(amount * mult * (1 - lowHpReduction) * (1 - reduction) * (1 + dotVulnerability) * (1 - resonanceReduction) + 1e-9));
  let absorbed = 0;
  let shieldBroken = false;

  if ((defender.shield || 0) > 0 && remaining > 0) {
    absorbed = consumeCombatantShield(defender, remaining);
    remaining -= absorbed;
    shieldBroken = defender.shield <= 0;
  }
  const actualHpDamage = Math.min(defender.currentHp, remaining);
  if (remaining > 0) defender.currentHp = Math.max(0, defender.currentHp - remaining);
  if (defender.currentHp === 0 && defender.isPlayer && defender.suReviveOnce && !defender.suReviveUsed && defender.maxHp) {
    defender.suReviveUsed = true;
    defender.currentHp = Math.max(1, Math.floor(defender.maxHp * (defender.suReviveHpPct || 0.3)));
    defender.currentEnergy = Math.min(defender.maxEnergy || 100, (defender.currentEnergy || 0) + Math.floor(defender.suReviveEnergy || 0));
    (defender.pendingBattleLogs ??= []).push(t('su.effect.revive', { name: defender.name || '', n: defender.currentHp }));
  }

  return { hpDamage: remaining, actualHpDamage, absorbed, shieldBroken };
}
