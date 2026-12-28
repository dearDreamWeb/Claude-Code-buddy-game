/**
 * 跃迁首批角色：神君段数、暴伤/暴率修正（从 battleSkill 拆出以控制单文件行数）
 */

import type { BattleContext, Combatant, SkillDefinition } from '../types/battle.js';

export function computeWarpHitCount(skill: SkillDefinition, battleCtx: BattleContext | null | undefined): number {
  let hits = skill.effect?.hits || 1;
  if (skill.effect?.hitsFromLord && battleCtx?.jingLord) {
    hits = Math.max(1, battleCtx.jingLord.segments || 3);
  }
  return hits;
}

export function computeWarpCrit(attacker: Combatant, attackerStats: Pick<Combatant, 'crit'>, battleCtx: BattleContext | null | undefined) {
  const temporaryCritDmg = (attacker.buffs || []).filter(buff => buff.stat === 'critDmg' && buff.duration > 0).reduce((sum, buff) => sum + buff.value, 0);
  const critDmgUse = attacker.critDmg + temporaryCritDmg
    + (attacker.sparkleCritDmgBonus || 0)
    + (battleCtx?.partyCritFromGame?.critDmgFlat || 0);
  let critRateUse = attackerStats.crit;
  if (battleCtx?.partyCritFromGame && attacker.isPlayer) {
    critRateUse += (battleCtx.partyCritFromGame.ratePct || 0) * 100;
  }
  return {
    critDmgUse,
    critRateUse: Math.max(0, Math.min(100, critRateUse)),
  };
}
