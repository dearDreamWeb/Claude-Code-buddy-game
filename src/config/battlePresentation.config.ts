import type { BattleLogMode, BattlePlaybackSpeed } from '../types/game.js';

export interface BattlePresentationSettings {
  battleLogMode: BattleLogMode;
  battlePlaybackSpeed: BattlePlaybackSpeed;
}

export const DEFAULT_BATTLE_PRESENTATION: BattlePresentationSettings = {
  battleLogMode: 'compact',
  battlePlaybackSpeed: 2,
};

/** Keep old saves and invalid setting values compatible. Zero means instant playback. */
export function normalizeBattlePresentation(settings?: { battleLogMode?: unknown; battlePlaybackSpeed?: unknown }): BattlePresentationSettings {
  const mode = settings?.battleLogMode;
  const speed = settings?.battlePlaybackSpeed;
  return {
    battleLogMode: mode === 'detailed' || mode === 'compact' || mode === 'minimal' ? mode : DEFAULT_BATTLE_PRESENTATION.battleLogMode,
    battlePlaybackSpeed: speed === 0 || speed === 1 || speed === 2 || speed === 4 ? speed : DEFAULT_BATTLE_PRESENTATION.battlePlaybackSpeed,
  };
}
