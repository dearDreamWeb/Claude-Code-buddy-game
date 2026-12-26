import type { BattleWinner } from '../../types/battle.js';
import type { GameSettings } from '../../types/game.js';
import { normalizeBattlePresentation } from '../../config/battlePresentation.config.js';

import { printBattleLog } from '../display.js';
import { getWarpVictoryCallouts } from '../../config/warp/ultimateCallouts.js';

export function printWarpVictoryVoices(combatants: Parameters<typeof getWarpVictoryCallouts>[0] = [], winner: BattleWinner | null = null, settings?: GameSettings) {
  if (winner !== 'player' || normalizeBattlePresentation(settings).battleLogMode !== 'detailed') return;
  const lines = getWarpVictoryCallouts(combatants);
  if (lines.length > 0) {
    printBattleLog(lines);
  }
}
