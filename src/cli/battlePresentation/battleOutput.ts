import wrapAnsi from 'wrap-ansi';

/** Reserve the last terminal column to avoid automatic wrapping on Windows terminals. */
export function getBattleOutputWidth(columns = process.stdout.columns || 80): number {
  return Math.max(1, columns - 1);
}

export function wrapBattleOutput(text: string, width = getBattleOutputWidth()): string {
  return wrapAnsi(text, Math.max(1, width), { hard: true, trim: false });
}

export function writeBattleOutput(text = ''): void {
  console.log(wrapBattleOutput(text));
}
