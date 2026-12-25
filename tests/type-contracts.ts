import type { Combatant, BattleContext } from '../src/types/battle.js';
import type { Pet, Resources, SaveData } from '../src/types/game.js';
import { ResourceService } from '../src/services/ResourceService.js';
import { LocalStorage } from '../src/storage/LocalStorage.js';
import { runFollowUpChain } from '../src/core/battleFollowUp.js';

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
