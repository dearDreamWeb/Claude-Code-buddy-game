import wrapAnsi from 'wrap-ansi';
import stringWidth from 'string-width';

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

/** Keep whole squad entries together whenever they fit on one terminal line. */
export function packBattleEntries(label: string, entries: string[], width = getBattleOutputWidth()): string[] {
  const lines: string[] = [];
  let row = label;
  const indent = ' '.repeat(Math.min(stringWidth(label), 4));
  for (const entry of entries) {
    const separator = row === label || row === indent ? ' ' : '  /  ';
    if (row !== label && row !== indent && stringWidth(row + separator + entry) > width) {
      lines.push(row);
      row = indent + entry;
    } else {
      row += separator + entry;
    }
  }
  lines.push(row);
  return lines;
}
