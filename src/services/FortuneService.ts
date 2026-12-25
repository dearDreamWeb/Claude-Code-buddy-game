/**
 * 祈福服务 — 每日 4:00 重置，当天首次随机，结果写入存档
 */

import { getDailyResetStart } from '../utils/time.js';
import { pickRandom, pickRandomN, weightedRandom } from '../utils/random.js';
import {
  FORTUNE_LEVELS,
  SUITABLE_POOL,
  UNSUITABLE_POOL,
  PET_TIPS,
  DEV_TIPS,
  LUCKY_COLORS,
} from '../config/fortune.config.js';
import type { SaveData } from '../types/game.js';

interface FortuneResult extends Record<string, unknown> {
  level: string;
  levelLabel: string;
  suitable: string[];
  unsuitable: string[];
  petTip: string;
  devTip: string;
  luckyNumber: number;
  luckyColor: string;
}

function isFortuneResult(result: Record<string, unknown> | null): result is FortuneResult {
  if (!result) return false;
  return typeof result.level === 'string' && typeof result.levelLabel === 'string'
    && Array.isArray(result.suitable) && result.suitable.every(value => typeof value === 'string')
    && Array.isArray(result.unsuitable) && result.unsuitable.every(value => typeof value === 'string')
    && typeof result.petTip === 'string' && typeof result.devTip === 'string'
    && typeof result.luckyNumber === 'number' && typeof result.luckyColor === 'string';
}

/** 获取当前祈福周期 key（4:00 重置） */
function getPeriodKey() {
  return String(getDailyResetStart(Date.now(), 4));
}

/** 生成一次祈福结果 */
function generateResult(): FortuneResult {
  const level = weightedRandom(
    FORTUNE_LEVELS.map(f => f.id),
    FORTUNE_LEVELS.map(f => f.weight)
  ) ?? 'good';
  const levelLabel = FORTUNE_LEVELS.find(f => f.id === level)?.label ?? '吉';

  return {
    level,
    levelLabel,
    suitable: pickRandomN(SUITABLE_POOL, 3),
    unsuitable: pickRandomN(UNSUITABLE_POOL, 2),
    petTip: pickRandom(PET_TIPS) ?? '',
    devTip: pickRandom(DEV_TIPS) ?? '',
    luckyNumber: Math.floor(Math.random() * 99) + 1,
    luckyColor: pickRandom(LUCKY_COLORS) ?? '',
  };
}

export class FortuneService {
  /**
   * 获取当日祈福状态。
   * - 若当前周期已祈福，直接返回已有结果。
   * - 若是新周期，生成新结果并写入 saveData。
   *
   * @param {object} saveData
   * @returns {{ saveData: object, result: object, isNew: boolean }}
   */
  static draw(saveData: SaveData): { saveData: SaveData; result: FortuneResult; isNew: boolean } {
    const periodKey = getPeriodKey();
    const status = saveData.fortuneStatus;

    if (status?.periodKey === periodKey && status.drawn && isFortuneResult(status.result)) {
      return { saveData, result: status.result, isNew: false };
    }

    const result = generateResult();
    const updatedSaveData = {
      ...saveData,
      fortuneStatus: {
        periodKey,
        drawn: true,
        result,
      },
    };

    return { saveData: updatedSaveData, result, isNew: true };
  }

  /** 判断当前周期是否已祈福 */
  static hasDrawn(saveData: SaveData): boolean {
    const periodKey = getPeriodKey();
    return saveData.fortuneStatus?.periodKey === periodKey && saveData.fortuneStatus?.drawn === true;
  }
}
