import { normalizeBattlePresentation } from '../../config/battlePresentation.config.js';
import type { GameSettings } from '../../types/game.js';
import type { BattleRenderer } from '../../types/battle.js';
import { t } from '../../i18n/index.js';
import { printBattleLog } from './battleLogPrint.js';
import { compactBattleLogLine, formatCompactFrame, isBattleEndLine } from './battleCompact.js';

function delayKind(line: string): 'line' | 'phase' | 'action' | 'dramatic' {
  const text = line.trimStart();
  if (/^(?:──\s*(?:第.*回合|Turn\s+\d|行动\s*#|Action\s*#)|【(?:回合结束|Round End|战斗结束|Battle End)】)/iu.test(text)) return 'phase';
  if (/^(?:【(?:蓄力|蓄势|技能宣言|Charge|Build-up|Cast|终结技激活|终结技施放|终结技喊话|战技喊话|秘技喊话|战斗胜利|击破|Break|韧性|Tgh)】|【(?:行动值|行动条)·(?:插队终结技|追击补位|再动补位)|【AV·(?:Queue Ult|Follow-up|Re-act)|\[(?:Ultimate Prime|Ultimate Cast|Ultimate Voice|Skill Voice|Technique Voice|Victory Voice)\])/u.test(text)) return 'dramatic';
  if (/^【(?:我方行动|敌方行动|先手判定|Ally Action|Foe Action|Initiative)】/u.test(text)) return 'action';
  return 'line';
}

const DETAILED_DELAYS = { line: 480, phase: 1500, action: 950, dramatic: 2600 };
const COMPACT_DELAYS = { line: 160, phase: 300, action: 240, dramatic: 500 };

/** Playback options affect only output, never combat execution or settlement. */
export function createTurnRenderer(settings?: Partial<GameSettings>): BattleRenderer {
  const { battleLogMode, battlePlaybackSpeed } = normalizeBattlePresentation(settings);
  const pause = async (milliseconds: number) => {
    if (battlePlaybackSpeed !== 0 && milliseconds > 0) {
      await new Promise<void>(resolve => setTimeout(resolve, milliseconds / battlePlaybackSpeed));
    }
  };

  return async (logs, frame) => {
    if (battleLogMode === 'detailed') {
      for (const line of logs) {
        if (!line.trim()) continue;
        printBattleLog(line);
        await pause(DETAILED_DELAYS[delayKind(line)]);
      }
      return;
    }

    if (battleLogMode === 'minimal') {
      if (frame?.phase === 'final') {
        printBattleLog(logs.filter(isBattleEndLine));
        printBattleLog(formatCompactFrame(frame));
        await pause(120);
      } else if (frame?.phase === 'start' && (frame.action === 1 || frame.action % 10 === 0)) {
        printBattleLog(t('battle.compact.progress', { n: frame.action }));
        printBattleLog(formatCompactFrame(frame));
        await pause(120);
      } else {
        printBattleLog(logs.filter(line => isBattleEndLine(line) || line.trim() === t('battle.timeout').trim()));
      }
      return;
    }

    for (const line of logs) {
      const compact = compactBattleLogLine(line);
      if (!compact) continue;
      printBattleLog(compact);
      await pause(COMPACT_DELAYS[delayKind(compact)]);
    }
    if (frame && (frame.phase !== 'start' || frame.action === 1)) {
      printBattleLog(formatCompactFrame(frame));
      await pause(120);
    }
  };
}
