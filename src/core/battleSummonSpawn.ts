/**
 * 战斗开场：忆灵 / 敌方增援（独立单位入时间轴）
 */

import { createSummonCombatant } from './battleSummon.js';
import { getCharacterTemplate } from '../config/characterTemplates.js';
import { t } from '../i18n/index.js';
import { grantCombatantShield } from './battleIncoming.js';
import type { BattleContext, Combatant } from '../types/battle.js';
import type { Pet } from '../types/game.js';

interface InitialSummonOptions {
  teamPets?: Pet[] | null;
  playerCombatants: Combatant[];
  enemyFrontline: Combatant[];
  battleCtx: BattleContext | null | undefined;
}

function applySummonBlessings(unit: Combatant, owner: Combatant, battleCtx: BattleContext): void {
  const blessings = battleCtx.suBlessingEffects;
  if (!blessings) return;
  unit.atk = Math.floor(unit.atk * (1 + (blessings.summonAtkPct || 0)));
  unit.maxHp = Math.floor(unit.maxHp * (1 + (blessings.summonHpPct || 0)));
  unit.currentHp = unit.maxHp;
  unit.suShieldBonus = blessings.shieldBonus || 0;
  unit.suDotDmgBonus = blessings.dotDmgBonus || 0;
  unit.suBurnDmgBonus = blessings.burnDmgBonus || 0;
  unit.suHealBonus = blessings.healBonus || 0;
  unit.suHealToShield = blessings.healToShield || 0;
  unit.suCleanseChance = blessings.cleanseChance || 0;
  unit.suOverhealShield = blessings.overhealShield || 0;
  unit.suDotDetonate = blessings.dotDetonate || 0;
  unit.suDotStackCap = blessings.dotStackCap || 0;
  unit.suAllDmg = owner.suAllDmg || 0;
  unit._envOutgoingMult = (unit._envOutgoingMult ?? 1) * (1 + unit.suAllDmg);
  unit.suFireDmg = owner.suFireDmg || 0;
  unit.suWeakDmg = owner.suWeakDmg || 0;
  unit.suLowHpDmg = owner.suLowHpDmg || 0;
  unit.suLowHpReduce = owner.suLowHpReduce || 0;
  unit.suRegenPct = owner.suRegenPct || 0;
  unit.suShieldToAtk = owner.suShieldToAtk || 0;
  unit.suDamageReduce = unit.battlePath === 'preservation' ? blessings.presReduceDmg || 0 : 0;
  if (!unit.untargetable) grantCombatantShield(unit, unit.maxHp * (blessings.startShieldPct || 0));
}

export function spawnInitialSummons({ teamPets, playerCombatants, enemyFrontline, battleCtx }: InitialSummonOptions): string[] {
  const logs: string[] = [];
  if (!battleCtx?.summonState) return logs;
  const { playerSummons, enemySummons } = battleCtx.summonState;

  (teamPets || []).forEach((pet, i) => {
    const owner = playerCombatants[i];
    if (!owner || owner.currentHp <= 0 || !pet) return;
    if (pet.speciesId === 'warp_jingyuan' && !owner._summonLordSpawned) {
      const unit = createSummonCombatant(owner, pet, 'lightning_lord', true);
      applySummonBlessings(unit, owner, battleCtx);
      owner._summonLordSpawned = true;
      playerSummons.push(unit);
      battleCtx.jingLord = { ownerCombatant: owner, segments: 3 };
      logs.push(t('battle.summon.lordEnter', { name: unit.name, spd: unit.spd }));
    }
    if (owner._summonEchoSpawned) return;
    const tpl = getCharacterTemplate(pet.characterTemplateId);
    const n = Number(pet.eidolon) || 0;
    const row2 = tpl.eidolon?.[2];
    if (row2?.spawnMemoryEcho && n >= 2) {
      const unit = createSummonCombatant(owner, pet, 'memory_echo', true);
      applySummonBlessings(unit, owner, battleCtx);
      owner._summonEchoSpawned = true;
      playerSummons.push(unit);
      logs.push(t('battle.summon.echoEnter', { name: unit.name }));
    }
  });

  (enemyFrontline || []).forEach((enemy) => {
    if (enemy._summonDroneSpawned || enemy.currentHp <= 0) return;
    const tmpl = enemy.summonAllyTemplate;
    if (!tmpl) return;
    const unit = createSummonCombatant(enemy, null, tmpl, false);
    unit.suDotVuln = battleCtx.suBlessingEffects?.dotVuln || 0;
    unit.suDotVulnCap = battleCtx.suBlessingEffects?.dotVulnCap || 0;
    enemy._summonDroneSpawned = true;
    enemySummons.push(unit);
    logs.push(t('battle.summon.enemyEnter', { name: unit.name }));
  });

  return logs;
}
