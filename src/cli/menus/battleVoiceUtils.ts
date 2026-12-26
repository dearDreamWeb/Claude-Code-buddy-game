import type { BattleWinner } from '../../types/battle.js';

import { printBattleLog } from '../display.js';
import { getWarpVictoryCallouts } from '../../config/warp/ultimateCallouts.js';

export function printWarpVictoryVoices(combatants: Parameters<typeof getWarpVictoryCallouts>[0] = [], winner: BattleWinner | null = null) {
  if (winner !== 'player') return;
  const lines = getWarpVictoryCallouts(combatants);
  if (lines.length > 0) {
    printBattleLog(lines);
  }
}
