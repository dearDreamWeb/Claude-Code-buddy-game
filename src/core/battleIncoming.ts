/**
 * 受击伤害与护盾结算（供 battleSkill / DoT / 击破等复用）
 */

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
}

export function applyIncomingDamage(defender: DamageTarget, amount: number): { hpDamage: number; absorbed: number; shieldBroken: boolean } {
  if (defender.ignoreDamage || defender.untargetable) {
    return { hpDamage: 0, absorbed: 0, shieldBroken: false };
  }
  const mult = defender.isPlayer
    ? (defender._envIncomingMult ?? 1)
    : (defender._envDamageTakenMult ?? 1);
  const lowHpReduction = defender.maxHp && defender.currentHp < defender.maxHp * 0.2
    ? Math.min(1, Math.max(0, defender.suLowHpReduce || 0))
    : 0;
  let remaining = Math.max(0, Math.floor(amount * mult * (1 - lowHpReduction)));
  let absorbed = 0;
  let shieldBroken = false;

  if ((defender.shield || 0) > 0 && remaining > 0) {
    absorbed = Math.min(defender.shield, remaining);
    defender.shield -= absorbed;
    remaining -= absorbed;
    shieldBroken = defender.shield <= 0;
  }
  if (remaining > 0) defender.currentHp = Math.max(0, defender.currentHp - remaining);

  return { hpDamage: remaining, absorbed, shieldBroken };
}
