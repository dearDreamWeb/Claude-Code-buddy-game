/**
 * 技能执行与 AI 选招（SP/能量模式与纯 MP 兼容）
 */

import { t } from '../i18n/index.js';
import { calcDamage } from './stats.js';
import { getElementMultiplier } from '../config/elements.config.js';
import { SKILLS } from '../config/skills.config.js';
import {
  getCombatStats,
  applyPrimaryModifier,
  applySecondaryModifiers,
  applyStun,
  applyDamageOverTime,
  resolveStatusChance,
} from './battleModifiers.js';
import { detonateDotsOnTarget, addBleedDot } from './battleDotSystem.js';
import { getEffectiveSkill } from '../services/SkillGrowthService.js';
import { triggerLastStand } from './battleBoss.js';
import { applyElementalAnomaly, processElementalStatuses } from './battleElemental.js';
import { applyToughnessOnHit, recoverEnemyToughnessAfterBreak } from './battleToughness.js';
import { applyIncomingDamage } from './battleIncoming.js';
import { healCombatant } from './battleHealing.js';
import {
  canAffordSkill,
  commitSkillCost,
  grantSpOnNormal,
  grantEnergyFromAction,
  grantEnergyOnKill,
  ensureCombatantEnergy,
  addEnergy,
} from './battleSpEnergy.js';
import { getSp, getMaxSp } from './battleResourceContext.js';
import { PATH_IDS } from '../config/paths.config.js';
import { BATTLE_EVENT_TYPES } from './battleEventBus.js';
import {
  SUPER_BREAK_BREAK_DMG_COEFF,
  SUPER_BREAK_TOUGH_EFF_COEFF,
  SUMMON_SYNERGY_RATIO,
  COUNTER_CHANCE_PRESERVATION,
  COUNTER_CHANCE_DESTRUCTION,
} from './battleSkillArchetypeCoeffs.js';
import { runSkillScriptBefore, runSkillScriptAfter } from './skillScriptRuntime.js';
import { applyEnvOutgoingDamage } from './battleEnvironment.js';
import { computeWarpCrit, computeWarpHitCount } from './battleSkillWarp.js';
import { migrateElement } from './elementRegistry.js';
import { applyActionForward } from './battleActionTimeline.js';
import type { AvailableSkill, BattleContext, Combatant, SkillDefinition, SkillResult } from '../types/battle.js';

const skillCatalog: Record<string, SkillDefinition> = SKILLS;

function applySkillMpRegen(attacker: Combatant, skill: SkillDefinition, logs: string[]): void {
  if (skill.type === 'normal' || !attacker.skillMpRegen) return;
  const prevMp = attacker.currentMp;
  attacker.currentMp = Math.min(attacker.maxMp, attacker.currentMp + attacker.skillMpRegen);
  if (attacker.currentMp > prevMp) {
    logs.push(t('battle.lc.mpRegen', { name: attacker.name, n: attacker.currentMp - prevMp }));
  }
}

/**
 * @param {import('../types/battle.js').Combatant} combatant
 * @param {import('../types/battle.js').BattleContext | null} [battleCtx]
 */
export function getAvailableSkills(combatant: Combatant, battleCtx: BattleContext | null = null): AvailableSkill[] {
  const available: AvailableSkill[] = [];
  const uniqueSkillIds = [...new Set([
    ...combatant.skills,
    ...(combatant.ultimateSkill ? [combatant.ultimateSkill] : []),
  ])];
  for (const skillId of uniqueSkillIds) {
    const skill: SkillDefinition | undefined = getEffectiveSkill(skillId, combatant) || skillCatalog[skillId];
    if (!skill || skill.type === 'passive') continue;
    const cd = combatant.skillCooldowns[skillId] || 0;
    if (cd > 0) continue;
    if (battleCtx) {
      ensureCombatantEnergy(combatant);
      if (!canAffordSkill(combatant, skill, battleCtx)) continue;
    } else if (combatant.currentMp < skill.mpCost) {
      continue;
    }
    available.push({ ...skill, currentCooldown: 0 });
  }
  return available;
}

/**
 * @param {import('../types/battle.js').Combatant} attacker
 * @param {import('../types/battle.js').Combatant} defender
 * @param {string} skillId
 * @param {import('../types/battle.js').BattleContext | null} [battleCtx]
 * @param {{ skipEnergyGain?: boolean } | null} [execOpts] - 插队终结技等为 true 时不触发本段技能的回能/击杀回能/普攻回点
 * @returns {import('../types/battle.js').SkillResult}
 */
export function executeSkill(
  attacker: Combatant, defender: Combatant, skillId: string,
  battleCtx: BattleContext | null = null, execOpts: { skipEnergyGain?: boolean; followUp?: boolean } | null = null,
): SkillResult {
  const skill: SkillDefinition | undefined = getEffectiveSkill(skillId, attacker) || skillCatalog[skillId];
  if (!skill) return { logs: [t('battle.skill.unknown')], damage: 0, hadCrit: false };

  const skipEnergyGain = Boolean(execOpts?.skipEnergyGain);
  const logs: string[] = [];
  let totalDamage = 0;
  let actualDamage = 0;
  let hadCrit = false;
  const originalTarget = defender;
  const hitTargets = new Set<Combatant>();
  const killedTargets = new Map<Combatant, number>();
  const shieldDamage = new Map<Combatant, number>();
  const recordDamage: typeof applyIncomingDamage = (unit, amount) => {
    const target = unit as Combatant;
    const wasAlive = target.currentHp > 0;
    const wasShielded = target.shield > 0;
    const result = applyIncomingDamage(target, amount);
    if (target.isPlayer !== attacker.isPlayer) {
      actualDamage += result.actualHpDamage;
      if (wasAlive && target.currentHp <= 0) killedTargets.set(target, result.hpDamage);
      if (wasShielded) shieldDamage.set(target, (shieldDamage.get(target) || 0) + result.absorbed + result.actualHpDamage);
    }
    return result;
  };

  if (defender && !defender.isPlayer) defender.breakJustApplied = false;

  if (battleCtx) {
    ensureCombatantEnergy(attacker);
    if (!canAffordSkill(attacker, skill, battleCtx)) {
      const side = attacker.isPlayer ? t('battle.side.ally') : t('battle.side.enemy');
      if (skill.type === 'ultimate') {
        return {
          logs: [t('battle.skill.ultLowEnergy', {
            name: attacker.name,
            cur: attacker.currentEnergy,
            max: attacker.maxEnergy,
          })],
          damage: 0,
          hadCrit: false,
        };
      }
      return {
        logs: [t('battle.skill.spLow', {
          name: attacker.name,
          skill: skill.name,
          side,
          cur: getSp(attacker, battleCtx),
          max: getMaxSp(attacker, battleCtx),
        })],
        damage: 0,
        hadCrit: false,
      };
    }
    if (!commitSkillCost(attacker, skill, battleCtx)) {
      return { logs: [t('battle.skill.commitFail', { name: attacker.name })], damage: 0, hadCrit: false };
    }
  } else {
    if (attacker.currentMp < skill.mpCost) {
      return { logs: [t('battle.skill.mpLow', { name: attacker.name, skill: skill.name })], damage: 0, hadCrit: false };
    }
    attacker.currentMp = Math.max(0, attacker.currentMp - skill.mpCost);
  }

  if (skill.cooldown > 0) attacker.skillCooldowns[skillId] = skill.cooldown;

  const scriptPre = runSkillScriptBefore(skill, {
    attacker, defender, skill, skillId, battleCtx, execOpts,
  });
  if (scriptPre.length) logs.push(...scriptPre);

  const attackerStats = getCombatStats(attacker);
  const defenderStats = getCombatStats(defender);
  const elementMult = skill.element ? getElementMultiplier(skill.element, defender.element) : 1.0;
  const defPenetration = skill.effect?.defPenetration || 0;
  const hits = computeWarpHitCount(skill, battleCtx);
  const normalDamageBonus = skill.type === 'normal' ? (attacker.passiveEffects?.normalDmgBonus || 0) : 0;
  const { critDmgUse, critRateUse } = computeWarpCrit(attacker, attackerStats, battleCtx);
  const aoeFromLord = !!skill.effect?.aoeFromLord;
  const suBlessings = attacker.isPlayer ? battleCtx?.suBlessingEffects : undefined;
  const followUp = Boolean(execOpts?.followUp || attacker.summonTemplateId === 'lightning_lord');
  const followUpDmg = followUp ? suBlessings?.followUpDmg || 0 : 0;
  const followUpCritRate = followUp ? (suBlessings?.followUpCritRate || 0) * 100 : 0;
  const followUpCritDmg = followUp ? suBlessings?.followUpCritDmg || 0 : 0;
  const fullAoe = Boolean(attacker.isPlayer && battleCtx?.isSimUniverse && skill.damageMult > 0 && (skill.effect?.targetShape === 'all' || (skill.type === 'ultimate' && suBlessings?.ultAoe)));
  const targetShapeDmg = aoeFromLord || fullAoe ? suBlessings?.aoeDmg || 0 : suBlessings?.singleTargetDmg || 0;
  const enemyPoolForAoe = aoeFromLord || fullAoe
    ? [
      ...((battleCtx?._enemyFrontline || []).filter(u => u?.currentHp > 0 && !u.untargetable)),
      ...((battleCtx?._enemySummons || []).filter(u => u?.currentHp > 0 && !u.untargetable)),
    ]
    : null;

  switch (skill.type) {
    case 'normal':
    case 'active':
    case 'ultimate': {
      let energyHits = 0;
      const areaTargets = fullAoe && enemyPoolForAoe?.length ? enemyPoolForAoe : [defender];
      const hitCount = fullAoe ? hits * areaTargets.length : hits;
      for (let i = 0; i < hitCount; i++) {
        if (fullAoe) {
          defender = areaTargets[Math.floor(i / hits)];
          if (defender.currentHp <= 0) continue;
        } else if (aoeFromLord && enemyPoolForAoe && enemyPoolForAoe.length) {
          const alive = enemyPoolForAoe.filter(u => u.currentHp > 0);
          if (alive.length === 0) break;
          defender = i === 0 ? (alive.includes(defender) ? defender : alive[0]) : alive[Math.floor(Math.random() * alive.length)];
        }
        if (defender.currentHp <= 0) break;
        hitTargets.add(defender);
        const toughBeforeHit = defender.toughness;
        const curDefenderStats = aoeFromLord || fullAoe ? getCombatStats(defender) : defenderStats;
        const curElementMult = (aoeFromLord || fullAoe) && skill.element
          ? getElementMultiplier(skill.element, defender.element)
          : elementMult;
        const skillElement = skill.element || attacker.element;
        const weaknessBonus = attacker.suWeakDmg && defender.weaknesses?.includes(migrateElement(skillElement)) ? attacker.suWeakDmg : 0;
        const damageBoost = 1
          + (skill.element ? attacker.elementDamageBonus || 0 : 0)
          + (skill.element === 'fire' ? attacker.suFireDmg || 0 : 0)
          + (attacker.currentHp < attacker.maxHp * 0.5 ? attacker.suLowHpDmg || 0 : 0)
          + (skill.type === 'ultimate' ? attacker.suUltDmgBonus || 0 : 0)
          + weaknessBonus
          + followUpDmg
          + targetShapeDmg
          + (defender.isBoss ? attacker.bossDamageBonus || 0 : 0);
        let dmgMult = skill.damageMult * (1 + normalDamageBonus);
        if ((skill.type === 'active' || skill.type === 'ultimate') && attacker.warpSkillUltMult) {
          dmgMult *= attacker.warpSkillUltMult;
        }
        if (attacker.summonTemplateId === 'lightning_lord' && battleCtx?.jingLord?.ownerCombatant) {
          dmgMult *= battleCtx.jingLord.ownerCombatant.warpLordFollowMult || 1;
        }
        const { damage, isCrit } = calcDamage(
          attackerStats.atk, curDefenderStats.def,
          dmgMult,
          Math.min(100, critRateUse + followUpCritRate), critDmgUse + followUpCritDmg,
          curElementMult * damageBoost, defPenetration
        );
        if (isCrit) hadCrit = true;
        let finalDamage = Math.max(1, Math.floor(damage * (1 - (defender.passiveEffects?.damageReduction || 0))));
        finalDamage = applyEnvOutgoingDamage(attacker, defender, finalDamage, battleCtx);
        const result = recordDamage(defender, finalDamage);
        totalDamage += result.hpDamage;
        if (result.hpDamage > 0) energyHits++;
        const critText = isCrit ? t('battle.tag.crit') : '';
        const elemText = curElementMult > 1 ? t('battle.tag.advantage') : curElementMult < 1 ? t('battle.tag.disadvantage') : '';
        const shieldText = result.absorbed > 0 ? t('battle.shieldAbsorb', { n: result.absorbed }) : '';
        const lordTag = skill.id === 'warp_lord_strike' ? t('battle.lord.follow') : '';
        const tgtTag = aoeFromLord || fullAoe ? `→${defender.name}` : '';
        const seg = hitCount > 1
          ? t('battle.hit.seg', { i: i + 1, tag: tgtTag })
          : '';
        logs.push(t('battle.hit.line', {
          lord: lordTag,
          att: attacker.name,
          skill: skill.name,
          seg,
          crit: critText,
          elem: elemText,
          dmg: result.hpDamage,
          shield: shieldText,
        }));
        if (result.shieldBroken) logs.push(t('battle.shield.broken', { name: defender.name }));
        if (isCrit && attacker.awakeningPassive === 'crit_lifesteal' && result.hpDamage > 0) {
          const lifeSteal = Math.floor(result.actualHpDamage * 0.08);
          const healed = healCombatant(attacker, lifeSteal);
          logs.push(t('battle.awaken.critLifesteal', { name: attacker.name, n: healed }));
        }
        triggerLastStand(defender, logs);
        if (!battleCtx?.isSimUniverse || defender.currentHp > 0) applyToughnessOnHit(attacker, defender, skill, logs, recordDamage, {}, battleCtx);
        const brokeNow = !defender.isPlayer && (defender.maxToughness || 0) > 0
          && (toughBeforeHit ?? 0) > 0 && defender.toughness === 0;
        if (!defender.isPlayer && defender.isBroken && (defender.maxToughness || 0) > 0
          && defender.toughness === 0 && !brokeNow) {
          const sbMult = Math.max(0, (attacker.breakDmg || 0) * SUPER_BREAK_BREAK_DMG_COEFF
            + (attacker.toughnessEff || 0) * SUPER_BREAK_TOUGH_EFF_COEFF);
          if (sbMult > 0) {
            const ex = Math.max(1, Math.floor(finalDamage * sbMult));
            const r2 = recordDamage(defender, ex);
            totalDamage += r2.hpDamage;
            if (battleCtx?.events) {
              const line = battleCtx.events.emit(BATTLE_EVENT_TYPES.SUPER_BREAK, { attacker: attacker.name, extra: r2.hpDamage });
              if (line) logs.push(line);
            }
          }
        }
        if (battleCtx?.events && attacker.battlePath === PATH_IDS.remembrance && skill.type === 'active'
          && !defender.isPlayer && i === 0 && finalDamage > 0) {
          const syn = Math.max(1, Math.floor(finalDamage * SUMMON_SYNERGY_RATIO));
          const r3 = recordDamage(defender, syn);
          totalDamage += r3.hpDamage;
          const ev = battleCtx.events.emit(BATTLE_EVENT_TYPES.SUMMON_SYNERGY, { name: attacker.name, bonus: r3.hpDamage });
          if (ev) logs.push(ev);
        }
      }
      if (fullAoe) defender = originalTarget;
      if (battleCtx?.events && defender.isPlayer && !attacker.isPlayer && defender.currentHp > 0) {
        const path = defender.battlePath;
        const chance = path === PATH_IDS.preservation
          ? COUNTER_CHANCE_PRESERVATION
          : path === PATH_IDS.destruction ? COUNTER_CHANCE_DESTRUCTION : 0;
        if (chance > 0 && Math.random() < chance) {
          const ev = battleCtx.events.emit(BATTLE_EVENT_TYPES.COUNTER, { defender: defender.name, attacker: attacker.name });
          if (ev) logs.push(ev);
          defender._skipFollowUpChain = true;
          const sub = executeSkill(defender, attacker, 'basic_attack', battleCtx, { skipEnergyGain: true });
          defender._skipFollowUpChain = false;
          logs.push(...sub.logs);
          totalDamage += sub.damage || 0;
        }
      }
      if (battleCtx && !skipEnergyGain) {
        grantEnergyFromAction(attacker, defender, battleCtx, skill.type, totalDamage, logs);
      }
      if (skill.effect?.healPercent) {
        const healAmt = Math.floor(attacker.maxHp * skill.effect.healPercent);
        const healed = healCombatant(attacker, healAmt);
        logs.push(t('battle.heal.generic', { name: attacker.name, n: healed }));
      }
      const affectedTargets = (fullAoe ? [...hitTargets] : [defender]).filter(affected => !battleCtx?.isSimUniverse || affected.currentHp > 0);
      for (const affected of affectedTargets) {
        applyDamageOverTime(attacker, affected, skill, logs);
        applyStun(attacker, affected, skill, logs);
      }
      applyPrimaryModifier(attacker, defender, skill.effect, logs);
      applySecondaryModifiers(attacker, defender, skill.effect, logs);
      for (const affected of affectedTargets) {
        applyElementalAnomaly(attacker, affected, skill, logs, recordDamage);
      }
      applySkillMpRegen(attacker, skill, logs);
      for (const affected of affectedTargets) {
        if (skill.effect?.bleedChance && Math.random() < resolveStatusChance(skill.effect.bleedChance, attacker, affected)) {
          addBleedDot(affected, attacker, skill.effect.bleedRatio || 0.04, skill.effect.bleedDuration || 3);
          logs.push(t('battle.tag.dotBleed', { name: affected.name }));
        }
        if (skill.effect?.detonateDots) detonateDotsOnTarget(affected, attacker, skill.effect.detonateMult ?? 0.45, recordDamage, logs, battleCtx);
      }
      if (battleCtx && skill.type === 'normal' && !skipEnergyGain) {
        grantSpOnNormal(attacker, battleCtx, logs);
      }
      if (battleCtx && (fullAoe ? killedTargets.size > 0 : defender.currentHp <= 0) && totalDamage > 0 && !skipEnergyGain && skill.type === 'ultimate') {
        grantEnergyOnKill(attacker, battleCtx, logs);
      }
      if (skipEnergyGain && skill.type === 'ultimate') {
        logs.push(t('battle.ult.noEnergyGain'));
      }
      break;
    }
    case 'buff': {
      logs.push(t('battle.useSkill', { name: attacker.name, skill: skill.name }));
      applyPrimaryModifier(attacker, defender, skill.effect, logs);
      applySecondaryModifiers(attacker, defender, skill.effect, logs);
      applyElementalAnomaly(attacker, defender, skill, logs, applyIncomingDamage);
      if (skill.effect?.healPercent) {
        const healAmt = Math.floor(attacker.maxHp * skill.effect.healPercent);
        const healed = healCombatant(attacker, healAmt);
        logs.push(t('battle.heal.generic', { name: attacker.name, n: healed }));
      }
      applySkillMpRegen(attacker, skill, logs);
      break;
    }
    case 'debuff': {
      logs.push(t('battle.useSkill', { name: attacker.name, skill: skill.name }));
      applyPrimaryModifier(attacker, defender, skill.effect, logs);
      applySecondaryModifiers(attacker, defender, skill.effect, logs);
      applyStun(attacker, defender, skill, logs);
      applySkillMpRegen(attacker, skill, logs);
      break;
    }
    case 'heal': {
      const healAmt = Math.floor(attacker.maxHp * (skill.effect?.healPercent || 0.2));
      const healed = healCombatant(attacker, healAmt);
      logs.push(t('battle.useSkillHeal', { name: attacker.name, skill: skill.name, n: healed }));
      applyPrimaryModifier(attacker, defender, skill.effect, logs);
      applySecondaryModifiers(attacker, defender, skill.effect, logs);
      applyElementalAnomaly(attacker, defender, skill, logs, applyIncomingDamage);
      applySkillMpRegen(attacker, skill, logs);
      break;
    }
    default:
      logs.push(t('battle.noEffect', { name: attacker.name, skill: skill.name }));
      break;
  }

  const scriptExtra = runSkillScriptAfter(skill, {
    attacker,
    defender,
    skill,
    battleCtx,
    totalDamage,
    hadCrit,
    logs,
    playerCombatants: battleCtx?._playerCombatants,
    playerSummons: battleCtx?._playerSummons,
  });
  if (scriptExtra.length) logs.push(...scriptExtra);

  if (battleCtx?.isSimUniverse && !execOpts?.followUp && !attacker._skipFollowUpChain) {
    const blessings = battleCtx.suBlessingEffects || {};
    if (attacker.isPlayer && hitTargets.size > 0) {
      const survivor = [...hitTargets].find(unit => unit.currentHp > 0);
      if (survivor && blessings.bleedOnHit && Math.random() < blessings.bleedOnHit) addBleedDot(survivor, attacker);
      const killed = [...killedTargets.entries()][0];
      if (killed && blessings.splashOnKill) {
        const enemies = battleCtx._enemyFrontline || [];
        const index = enemies.indexOf(killed[0]);
        if (index >= 0) for (const adjacent of [enemies[index - 1], enemies[index + 1]]) {
          if (!adjacent || adjacent.currentHp <= 0) continue;
          const splash = recordDamage(adjacent, killed[1] * blessings.splashOnKill);
          totalDamage += splash.hpDamage;
          logs.push(t('su.effect.splash', { name: adjacent.name, n: splash.hpDamage }));
        }
      }
    }
    if (!attacker.isPlayer && originalTarget.isPlayer && hitTargets.size > 0) {
      const received = shieldDamage.get(originalTarget) || 0;
      if (received > 0 && blessings.shieldReflect) {
        const reflected = applyIncomingDamage(attacker, received * blessings.shieldReflect * (1 + (originalTarget.suAllDmg || 0)));
        logs.push(t('su.effect.reflect', { name: originalTarget.name, n: reflected.hpDamage }));
      }
      if (blessings.counterPct && originalTarget.currentHp > 0 && attacker.currentHp > 0) {
        const counter = applyIncomingDamage(attacker, getCombatStats(originalTarget).atk * blessings.counterPct * (1 + (originalTarget.suAllDmg || 0)));
        logs.push(t('su.effect.counter', { name: originalTarget.name, n: counter.hpDamage }));
      }
    }
    if (attacker.isPlayer && attacker.battlePath === PATH_IDS.harmony && !['normal', 'ultimate', 'passive'].includes(skill.type) && blessings.harmonyAdvance) {
      const allies = [...(battleCtx._playerCombatants || []), ...(battleCtx._playerSummons || [])].filter(unit => unit !== attacker && unit.currentHp > 0);
      if (allies.length) applyActionForward(allies[Math.floor(Math.random() * allies.length)], blessings.harmonyAdvance, logs);
    }
  }

  if (battleCtx && attacker.isPlayer && !attacker.isSummon) {
    if (attacker.suKillAdvance && killedTargets.size > 0) {
      applyActionForward(attacker, attacker.suKillAdvance, logs);
    }
    let extraEnergy = 0;
    if (!skipEnergyGain && !['normal', 'ultimate', 'passive'].includes(skill.type)) {
      extraEnergy += attacker.suSkillEnergy || 0;
    }
    if (skill.type === 'ultimate') {
      extraEnergy += attacker.suUltEnergy || 0;
      if (killedTargets.size > 0) extraEnergy += attacker.suUltKillEnergy || 0;
      if (attacker.suUltLifesteal && attacker.currentHp > 0 && actualDamage > 0) {
        const healing = healCombatant(attacker, Math.floor(actualDamage * attacker.suUltLifesteal));
        if (healing > 0) {
          logs.push(t('battle.heal.generic', { name: attacker.name, n: healing }));
        }
      }
    }
    if (extraEnergy > 0) {
      const beforeEnergy = attacker.currentEnergy;
      addEnergy(attacker, Math.floor(extraEnergy));
      if (attacker.currentEnergy > beforeEnergy) logs.push(t('su.battleEnergy', { name: attacker.name, n: attacker.currentEnergy - beforeEnergy }));
    }
  }

  if (battleCtx?.trackFictionDamage && attacker.isPlayer && !defender.isPlayer) {
    battleCtx.fictionDamageTotal = (battleCtx.fictionDamageTotal || 0) + totalDamage;
  }

  return { logs, damage: totalDamage, hadCrit, didAttack: hitTargets.size > 0 };
}
