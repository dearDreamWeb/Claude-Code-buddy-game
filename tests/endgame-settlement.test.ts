import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createEmptyEquipmentSlots, createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { ENDGAME_MODES } from '../src/config/endgame/modesCatalog.js';
import { runEndgameMode } from '../src/services/endgameBattleService.js';
import { createWarpLaneDevSave } from '../src/utils/devProfileWarp.js';
import { expToLevel } from '../src/core/experience.js';
import { enhanceRelic, enhanceLightCone, createRelic } from '../src/logic/Equipment.js';
import { equipRelic } from '../src/logic/EquipManager.js';
import type { BattleRenderFrame } from '../src/types/battle.js';
import type { Pet } from '../src/types/game.js';
import { buildSuBattleOverrides, runSuBattle, runSuBossBattle } from '../src/services/simulatedUniverse/BattleAdapter.js';

test('虚构叙事返回与其他终局模式一致的结算资源', async () => {
  const pets = ['rabbit', 'rat'].map(id => createPet(PET_TEMPLATES[id], id, 'common', 'calm'));
  const save = createSaveDataFromPets(createPlayer('Test'), pets);
  const result = await runEndgameMode('fiction', save, pets, async () => {});
  assert.ok(result.ok);
  assert.deepEqual(result.newResources, result.resources);
  assert.equal(result.newResources.stamina, save.player.resources.stamina - ENDGAME_MODES.fiction.staminaCost);
});

test('虚构叙事受击不计分，虚构及模拟宇宙达到行动上限且敌人存活时不会获得清场奖励', async () => {
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    const pets = ['warp_sparkle', 'warp_robin'].map(id => ({
      ...createPet(PET_TEMPLATES[id], id, 'common', 'calm'),
      skills: ['heal'], ultimateSkill: 'basic_attack', battlePath: 'abundance',
    }));
    const save = createSaveDataFromPets(createPlayer('Test'), pets);
    // 构造可稳定存活到行动上限、期间无法主动造成伤害的边界测试阵容。
    for (let i = 0; i < pets.length; i++) {
      for (const [slot, key, value] of [['head', 'hp_flat', 1000000], ['feet', 'spd', -10000]] as const) {
        const relic = createRelic(slot, 'grand_duke', 5);
        relic.mainStat = { key, value };
        save.inventory.relics.push(relic);
        const equipped = equipRelic(pets[i], relic.id, save.inventory);
        assert.ok(equipped.success);
        pets[i] = equipped.updatedPet as typeof pets[number];
      }
    }
    save.pets = pets;
    let finalFrame: BattleRenderFrame | undefined;
    const result = await runEndgameMode('fiction', save, pets, async (_lines, frame) => {
      if (frame?.phase === 'final') finalFrame = frame;
    });
    assert.ok(result.ok);
    assert.ok(finalFrame);
    assert.equal(finalFrame.action, 320);
    assert.ok(finalFrame.reserveCount > 0 && finalFrame.allies.every(unit => unit.currentHp > 0));
    assert.equal(result.report.fictionDamage, 0);
    assert.equal(result.report.cleared, false);
    assert.equal(result.report.win, false);
    assert.equal(result.report.goldAwarded, 0);
    assert.equal(result.newResources.gold, save.player.resources.gold);

    const overrides = buildSuBattleOverrides({}, {});
    for (const kind of ['battle', 'boss']) {
      let suFinalFrame: BattleRenderFrame | undefined;
      const render = async (_lines: string[], frame?: BattleRenderFrame) => {
        if (frame?.phase === 'final') suFinalFrame = frame;
      };
      const suResult = kind === 'battle'
        ? await runSuBattle(pets, save, 'battle', overrides, render, null, { difficultyId: 'IV' })
        : await runSuBossBattle(pets, save, overrides, render, null, { difficultyId: 'IV' });
      assert.ok(suResult.ok);
      assert.ok(suFinalFrame);
      assert.equal(suFinalFrame.action, 320);
      assert.ok(suFinalFrame.enemies.some(enemy => enemy.currentHp > 0));
      assert.equal(suResult.winner, 'enemy');
      assert.equal(suResult.settlement.expGained, 0);
    }
  } finally {
    Math.random = random;
  }
});

test('混沌回忆三节点逐次累计参战宠物的经验、亲密度和战斗次数', async () => {
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    const save = createWarpLaneDevSave();
    save.pets = save.pets.map(pet => ({
      ...pet, level: 60, totalExp: expToLevel(60), breakthroughStage: 6, evolutionStage: 4,
    }));
    save.inventory.relics = save.inventory.relics.map(relic => enhanceRelic(relic, 9));
    save.inventory.lightCones = save.inventory.lightCones.map(cone => enhanceLightCone(cone, 60));
    const reserve = createPet(PET_TEMPLATES.rabbit, 'Reserve', 'common', 'calm');
    const team = save.pets.slice();
    save.pets.push(reserve);
    const result = await runEndgameMode('chaos', save, team, async () => {});
    assert.ok(result.ok);
    assert.equal(result.report.cleared, true);
    assert.equal(result.newResources.stamina, save.player.resources.stamina - ENDGAME_MODES.chaos.staminaCost);
    for (const [index, pet] of team.entries()) {
      const updated: Pet = result.updatedPets[index];
      assert.equal(updated.battleCount, pet.battleCount + 3);
      assert.equal(updated.loyalty, pet.loyalty + 3);
      assert.equal(updated.intimacy, pet.intimacy + 6);
      assert.ok(updated.totalExp > pet.totalExp);
    }
    assert.deepEqual(result.updatedPets.at(-1), reserve);
  } finally {
    Math.random = random;
  }
});

test('混沌回忆第二节点失败时保留第一节点经验和战斗记录', async () => {
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    const save = createWarpLaneDevSave();
    save.pets = save.pets.map(pet => ({
      ...pet, level: 8, totalExp: expToLevel(8), breakthroughStage: 6, evolutionStage: 0,
      equippedRelics: createEmptyEquipmentSlots(), equippedRelicRefs: createEmptyEquipmentSlots(),
      equippedLightCone: null, equippedLightConeRef: null,
    }));
    const result = await runEndgameMode('chaos', save, save.pets, async () => {});
    assert.ok(result.ok);
    assert.equal(result.report.cleared, false);
    for (const [index, pet] of save.pets.entries()) {
      const updated: Pet = result.updatedPets[index];
      assert.equal(updated.battleCount, pet.battleCount + 2);
      assert.equal(updated.loyalty, pet.loyalty);
      assert.ok(updated.totalExp > pet.totalExp);
    }
  } finally {
    Math.random = random;
  }
});
