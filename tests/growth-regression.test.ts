import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { SKILLS } from '../src/config/skills.config.js';
import { expToPetLevel } from '../src/config/starRailLeveling.js';
import { createPet, createPlayer } from '../src/models/SaveData.js';
import { applyPetGrowthMode } from '../src/services/BulkGrowthService.js';
import { calcSkillUpgradeCost, getEffectiveSkill, upgradeSkill } from '../src/services/SkillGrowthService.js';
import { EvolutionService } from '../src/services/EvolutionService.js';
import { calcBonds } from '../src/services/BondService.js';

test('批量养成在等级上限进行晋阶并准确扣除材料', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  pet.level = 20;
  pet.totalExp = expToPetLevel(20);
  const resources = { ...createPlayer('Player').resources, breakthroughMats: 3, bossTokens: 5, characterMaterials: 1 };

  const result = applyPetGrowthMode(pet, resources, 'plus1');
  assert.equal(result.pet.breakthroughStage, 1);
  assert.ok(result.pet.level > 20);
  assert.equal(result.pet.totalExp, pet.totalExp + 750);
  assert.equal(result.resources.breakthroughMats, 0);
  assert.equal(result.resources.bossTokens, 0);
  assert.equal(result.resources.characterMaterials, 0);
  assert.equal(pet.breakthroughStage, 0);
  assert.equal(resources.characterMaterials, 1);
});

test('技能成长扣除资源并计算独立的有效技能效果', () => {
  const pet = createPet(PET_TEMPLATES.hamster, 'Hamster', 'common', 'calm');
  const resources = { ...createPlayer('Player').resources, gold: 2000, skillBooks: 10 };
  const skillId = 'wind_slash';
  const base = SKILLS[skillId];
  const originalEffect = structuredClone(base.effect);
  const cost = calcSkillUpgradeCost(skillId, 1);
  const result = upgradeSkill(pet, resources, skillId);
  assert.equal(result.success, true);
  assert.equal(result.updatedPet.skillLevels[skillId], 1);
  assert.equal(result.newResources.skillBooks, resources.skillBooks - cost.skillBooks);
  assert.equal(result.newResources.gold, resources.gold - cost.gold);
  const effective = getEffectiveSkill(skillId, result.updatedPet);
  assert.ok(effective);
  assert.ok(effective.damageMult > base.damageMult);
  assert.deepEqual(base.effect, originalEffect);
  assert.notEqual(effective.effect, base.effect);
});

test('进化与元素羁绊继续使用原有成长条件和数值', () => {
  const pet = createPet(PET_TEMPLATES.tiger, 'Tiger', 'common', 'calm');
  Object.assign(pet, { totalExp: expToPetLevel(20), level: 20, intimacy: 50, battleCount: 10, trainingCount: 5 });
  const resources = createPlayer('Player').resources;
  const result = EvolutionService.evolve(pet, resources);
  assert.equal(result.success, true);
  assert.equal(result.updatedPet.rarity, 'rare');
  assert.equal(result.updatedPet.evolutionStage, 1);
  assert.equal(pet.rarity, 'common');
  const other = createPet(PET_TEMPLATES.orange_cat, 'Cat', 'common', 'calm');
  const bonds = calcBonds([pet, other]);
  assert.ok(bonds.activeBonds.some(bond => bond.id === 'fire_resonance'));
  assert.equal(bonds.totalBonus.atk_pct, 0.08);
});
