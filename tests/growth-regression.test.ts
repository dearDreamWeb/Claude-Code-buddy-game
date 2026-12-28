import assert from 'node:assert/strict';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { SKILLS } from '../src/config/skills.config.js';
import { expToPetLevel } from '../src/config/starRailLeveling.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { applyPetGrowthMode } from '../src/services/BulkGrowthService.js';
import { calcSkillUpgradeCost, getEffectiveSkill, upgradeSkill } from '../src/services/SkillGrowthService.js';
import { EvolutionService } from '../src/services/EvolutionService.js';
import { calcBonds } from '../src/services/BondService.js';
import { PetService } from '../src/services/PetService.js';
import { settleBattle, settleBossBattle } from '../src/services/BattleSettlement.js';
import { settleTeamBattle, settleTeamBossBattle } from '../src/services/TeamBattleSettlement.js';
import { createRelic, enhanceRelic } from '../src/logic/Equipment.js';
import { recommendEquipment } from '../src/services/RelicService.js';
import { handleBreakthrough } from '../src/cli/menus/petMenuAdvanced.js';
import { mockPrompt } from './testHelpers.js';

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

test('突破与觉醒菜单只显示一个返回选项并保留未解锁条件', async () => {
  const oldPrompt = inquirer.prompt;
  const oldLog = console.log;
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const save = createSaveDataFromPets(createPlayer('Player'), [pet]);
  try {
    console.log = () => {};
    inquirer.prompt = mockPrompt(([question]) => {
      assert.equal(question.choices.filter(choice => choice.value === 'back').length, 1);
      assert.ok(question.choices.some(choice => choice.value === 'awaken' && choice.disabled));
      return { [question.name]: 'back' };
    });
    assert.equal(await handleBreakthrough(save, pet), save);
  } finally {
    inquirer.prompt = oldPrompt;
    console.log = oldLog;
  }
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

test('一次提升多级时，训练及单人和编队战斗结算保留实际起始等级', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  pet.mood = 'excited';
  const other = createPet(PET_TEMPLATES.tiger, 'Tiger', 'common', 'calm');
  const resources = createPlayer('Player').resources;
  const rewards = { expReward: [500, 500], goldReward: [0, 0] };
  const training = PetService.train(pet, resources);
  assert.equal(training.success, true);
  assert.equal(training.oldLevel, 1);
  assert.ok(training.newLevel > 2);

  const settlements = [
    settleBattle(pet, resources, rewards, 'player', 'wild'),
    settleBossBattle(pet, resources, rewards, 'player'),
    ...settleTeamBattle([pet, other], resources, [rewards], 'player', 'wild').petResults,
    ...settleTeamBossBattle([pet, other], resources, rewards, 'player').petResults,
  ];
  for (const result of settlements) {
    assert.equal(result.oldLevel, 1);
    assert.ok(result.newLevel > 2);
  }
});

test('单人和编队在普通及 Boss 战斗中正确结算零忠诚度', () => {
  const pet = { ...createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm'), loyalty: 1 };
  const resources = createPlayer('Player').resources;
  const rewards = { expReward: [10, 10], goldReward: [10, 10] };
  const settlements = [
    { settle: (p: typeof pet, winner: 'player' | 'enemy') => settleBattle(p, resources, rewards, winner, 'wild').updatedPet, gain: 1 },
    { settle: (p: typeof pet, winner: 'player' | 'enemy') => settleBossBattle(p, resources, rewards, winner).updatedPet, gain: 3 },
    { settle: (p: typeof pet, winner: 'player' | 'enemy') => settleTeamBattle([p], resources, [rewards], winner, 'wild').updatedPets[0], gain: 1 },
    { settle: (p: typeof pet, winner: 'player' | 'enemy') => settleTeamBossBattle([p], resources, rewards, winner).updatedPets[0], gain: 3 },
  ];
  for (const { settle, gain } of settlements) {
    const depleted = settle(pet, 'enemy');
    assert.equal(depleted.loyalty, 0);
    assert.equal(settle(depleted, 'enemy').loyalty, 0);
    assert.equal(settle(depleted, 'player').loyalty, gain);
    assert.equal(settle({ ...pet, loyalty: 300 }, 'player').loyalty, 300);
  }
});

test('推荐遗器跳过未穿戴的锁定高分遗器，并继续寻找可用备选', () => {
  const pet = createPet(PET_TEMPLATES.rabbit, 'Rabbit', 'common', 'calm');
  const available = createRelic('head', 'grand_duke', 3);
  const locked = { ...enhanceRelic(createRelic('head', 'grand_duke', 5), 15), locked: true };
  const inventory = { relics: [available, locked], lightCones: [] };
  const result = recommendEquipment(pet, inventory);
  assert.equal(result.recommendations.find(item => item.slot === 'head')?.relic.id, available.id);

  pet.equippedRelics.head = locked.id;
  const alreadyEquipped = recommendEquipment(pet, inventory);
  assert.equal(alreadyEquipped.recommendations.find(item => item.slot === 'head')?.relic.id, locked.id);
});
