import type { Combatant, BattleContext } from '../src/types/battle.js';
import type { Pet, Player, Resources, SaveData } from '../src/types/game.js';
import { ResourceService } from '../src/services/ResourceService.js';
import { LocalStorage } from '../src/storage/LocalStorage.js';
import { runFollowUpChain } from '../src/core/battleFollowUp.js';
import { addExpForPet } from '../src/core/experience.js';
import { syncPlayerLevelFromTotalExpField } from '../src/services/PlayerProgressionService.js';
import { addToTeam, getTeamPets } from '../src/services/TeamService.js';
import { pickRandom, randInt } from '../src/utils/random.js';
import { createRelic, enhanceRelic } from '../src/logic/Equipment.js';
import { equipRelic } from '../src/logic/EquipManager.js';

/**
 * 编译期回归用例，不执行游戏。若领域类型被放宽导致下方非法输入通过，tsc 会报错。
 */
export function verifyTypeContracts(resources: Resources, pet: Pet, unit: Combatant, ctx: BattleContext, save: SaveData) {
  ResourceService.add(resources, { gold: 15, food: 1 });
  // @ts-expect-error 每日奖励提示文字不能混入数值资源
  ResourceService.add(resources, { gold: 15, message: '领取成功' });

  // @ts-expect-error 遗器槽只能引用装备 ID 或 null
  pet.equippedRelics.head = 123;

  // @ts-expect-error 战斗速度必须为数字
  unit.spd = '133';

  ctx.events.emit('follow_up', { ally: 'Rabbit', target: 'Crab' });
  // @ts-expect-error 拉条/推条事件比例必须为数字
  ctx.events.emit('action_delay', { target: 'Rabbit', ratio: '30%' });
  // @ts-expect-error 追击必须接受实际技能结算结果
  runFollowUpChain({ battleCtx: ctx }, unit, unit, 'basic_attack', { damage: '888', hadCrit: true, logs: [] });

  const storage = new LocalStorage();
  void storage.save(save);
  // @ts-expect-error 结构不完整的存档不能作为有效存档保存
  void storage.save({ saveVersion: 14, player: save.player });
}

export function verifyFoundationTypeContracts(save: SaveData, pet: Pet) {
  const player: Player = syncPlayerLevelFromTotalExpField(save.player);
  const teamPets: Pet[] = getTeamPets(save.team, save.pets);
  const selected: Pet | undefined = pickRandom(teamPets);
  if (selected) addExpForPet(selected, 10);

  // @ts-expect-error 抽取结果必须保留数组元素的类型
  const invalidSelection: string = pickRandom(teamPets);
  // @ts-expect-error 随机范围必须是数值
  randInt('1', 5);
  // @ts-expect-error 经验增量必须是数值
  addExpForPet(pet, '10');
  // @ts-expect-error 编队槽位只能加入宠物 ID
  addToTeam(save.team, pet);
  // @ts-expect-error 玩家经验不能是文本
  syncPlayerLevelFromTotalExpField({ ...player, playerTotalExp: '100' });
}

export function verifyEquipmentTypeContracts(save: SaveData, pet: Pet) {
  const relic = createRelic('head', 'hp_set');
  enhanceRelic(relic, 3);
  const result = equipRelic(pet, relic.id, save.inventory);
  if (result.success) result.updatedPet.equippedRelics.head = relic.id;

  // @ts-expect-error 遗器只能使用已定义的六个槽位
  createRelic('weapon', 'hp_set');
  // @ts-expect-error 强化等级必须是数字
  enhanceRelic(relic, '3');
  // @ts-expect-error 装备时传入遗器 ID
  equipRelic(pet, relic, save.inventory);
}
