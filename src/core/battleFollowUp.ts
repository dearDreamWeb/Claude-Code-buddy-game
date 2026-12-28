/**
 * 追击：队友攻击后巡猎命途概率追加普攻；毁灭暴击追加一段
 */

import { t } from '../i18n/index.js';
import { executeSkill } from './battleSkill.js';
import { PATH_IDS } from '../config/paths.config.js';
import { BATTLE_EVENT_TYPES } from './battleEventBus.js';
import type { Combatant, FollowUpContext, SkillResult } from '../types/battle.js';

function isSameCombatant(a: Combatant | null, b: Combatant | null): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const ia = a.entityId ?? a.id;
  const ib = b.entityId ?? b.id;
  if (ia != null && ib != null && String(ia) === String(ib)) return true;
  return false;
}

export function runFollowUpChain(ctx: FollowUpContext, actor: Combatant, target: Combatant | null, _skillId: string, skillResult: SkillResult | null): string[] {
  const logs: string[] = [];
  if (ctx.skipFollowUp || actor._skipFollowUpChain) return logs;
  if (!skillResult || (!skillResult.didAttack && (skillResult.damage || 0) <= 0)) return logs;
  if (!actor.isPlayer) return logs;

  const allies = [...(ctx.playerCombatants || []), ...(ctx.playerSummons || [])];
  const enemies = [...(ctx.enemyFrontline || []), ...(ctx.enemySummons || ctx.battleCtx?._enemySummons || [])];
  const blessings = ctx.battleCtx?.suBlessingEffects;
  let remaining = ctx.battleCtx?.isSimUniverse ? 1 + Math.floor(blessings?.followUpExtraCount || 0) : Infinity;

  const pickEnemy = () => {
    if (target && target.currentHp > 0 && !target.isPlayer && !target.untargetable) return target;
    return enemies.find(e => e.currentHp > 0 && !e.isPlayer && !e.untargetable);
  };

  const addFollowUp = (unit: Combatant, label: string) => {
    if (remaining <= 0 || unit.currentHp <= 0) return;
    const followUpTarget = pickEnemy();
    if (!followUpTarget) return;
    remaining--;
    unit._skipFollowUpChain = true;
    try {
      const result = executeSkill(unit, followUpTarget, 'basic_attack', ctx.battleCtx ?? null, { followUp: true });
      if (ctx.battleCtx?.events) {
        const event = ctx.battleCtx.events.emit(BATTLE_EVENT_TYPES.FOLLOW_UP, { ally: unit.name, target: followUpTarget.name });
        if (event) logs.push(event);
      }
      logs.push(t(label, { name: unit.name }), ...result.logs);
    } finally { unit._skipFollowUpChain = false; }
  };

  if (blessings?.extraAtkChance && Math.random() < blessings.extraAtkChance) addFollowUp(actor, 'su.effect.extraAttack');
  if (actor.isSummon && blessings?.summonFollowUpChance && Math.random() < blessings.summonFollowUpChance) addFollowUp(actor, 'su.effect.extraAttack');

  for (const ally of allies) {
    if (ally.currentHp <= 0 || isSameCombatant(ally, actor)) continue;
    if (ally.battlePath !== PATH_IDS.hunt) continue;
    if (Math.random() > 0.28) continue;
    addFollowUp(ally, 'battle.fu.hunt');
  }

  if (actor.battlePath === PATH_IDS.destruction && skillResult.hadCrit && Math.random() < 0.22) {
    addFollowUp(actor, 'battle.fu.dest');
  }

  return logs;
}
