/**
 * 存储适配器抽象接口
 * 未来切换到 SQLite 或服务端 API 时，只需实现此接口
 */

import type { SaveData } from '../types/game.js';

export interface LoadOptions {
  readOnly?: boolean;
}

export abstract class StorageAdapter {
  /** 加载存档，返回存档对象；无存档返回 null，读取失败抛出错误。 */
  abstract load(options?: LoadOptions): Promise<SaveData | null>;

  /** 保存存档 */
  abstract save(data: SaveData): Promise<boolean>;

  /** 删除存档 */
  abstract delete(): Promise<boolean>;

  /** 检查存档是否存在 */
  abstract exists(): Promise<boolean>;
}
