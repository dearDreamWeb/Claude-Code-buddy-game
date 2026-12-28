import { grantCombatantShield } from './battleIncoming.js';
import { addEnergy } from './battleSpEnergy.js';
import { t } from '../i18n/index.js';
import type { Combatant } from '../types/battle.js';

/** 治疗、治疗转盾和过量治疗使用同一实际回复量。 */
export function healCombatant(unit: Combatant, amount: number): number {
  if (unit.currentHp <= 0 || amount <= 0) return 0;
  const healing = Math.max(0, Math.floor(amount * (1 + (unit.suHealBonus || 0)) + 1e-9));
  const emergency = unit.currentHp < unit.maxHp * 0.2;
  const actual = Math.min(unit.maxHp - unit.currentHp, healing);
  unit.currentHp += actual;
  const log = (message: string) => (unit.pendingBattleLogs ??= []).push(message);

  if (actual > 0 && unit.suHealToShield) {
    const shield = grantCombatantShield(unit, actual * unit.suHealToShield);
    if (shield > 0) log(t('su.effect.healShield', { name: unit.name, n: shield }));
  }
  if (unit.suOverhealShield && healing > actual) {
    const cap = Math.floor(unit.maxHp * unit.suOverhealShield);
    const current = Math.min(unit.shield, unit.suOverhealShieldCurrent || 0);
    const granted = Math.max(0, Math.min(cap - current, Math.floor((healing - actual) * (1 + (unit.suShieldBonus || 0)))));
    unit.shield += granted;
    unit.suOverhealShieldCurrent = current + granted;
    if (granted > 0) log(t('su.effect.healShield', { name: unit.name, n: granted }));
  }
  if (actual > 0 && unit.suCleanseChance && unit.debuffs.length && Math.random() < unit.suCleanseChance) {
    unit.debuffs.shift();
    log(t('su.effect.cleanse', { name: unit.name }));
  }
  if (actual > 0 && emergency && unit.suReviveEnergy) addEnergy(unit, Math.floor(unit.suReviveEnergy));
  return actual;
}
