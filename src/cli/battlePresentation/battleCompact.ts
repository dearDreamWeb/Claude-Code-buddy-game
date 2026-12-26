import stringWidth from 'string-width';
import { t } from '../../i18n/index.js';
import type { BattleRenderFrame, BattleRenderUnit } from '../../types/battle.js';
import { getBattleOutputWidth } from './battleOutput.js';

function percent(current: number, max: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.round(Math.min(100, Math.max(0, current / max * 100)));
}

function formatUnit(unit: BattleRenderUnit): string {
  let text = `${unit.name} ${percent(unit.currentHp, unit.maxHp)}%`;
  if (unit.shield > 0) text += ` ${t('battle.compact.shield', { n: Math.round(unit.shield) })}`;
  if ((unit.maxToughness || 0) > 0) {
    text += ` ${t('battle.compact.toughness', { n: percent(unit.toughness || 0, unit.maxToughness || 0) })}`;
  }
  return text;
}

/** Pack whole unit entries where possible, preserving all HP and Toughness values. */
function packSide(label: string, entries: string[], width: number): string[] {
  const lines: string[] = [];
  let row = label;
  const indent = ' '.repeat(Math.min(stringWidth(label), 4));
  for (const entry of entries.length ? entries : [t('battle.squad.wiped')]) {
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

export function formatCompactFrame(frame: BattleRenderFrame, width = getBattleOutputWidth() - 2): string[] {
  const allies = frame.allies.map(formatUnit);
  const enemies = frame.enemies.map(formatUnit);
  if (frame.reserveCount > 0) enemies.push(t('battle.compact.reserve', { n: frame.reserveCount }));
  return [
    ...packSide(t('battle.compact.allies'), allies, width),
    ...packSide(t('battle.compact.enemies'), enemies, width),
    t('battle.compact.sp', { p: frame.playerSp, pm: frame.maxPlayerSp, e: frame.enemySp, em: frame.maxEnemySp }),
  ];
}

const snapshotTag = /^(?:【(?:时间轴|Timeline|状态|Status|冷却|CD|资源|SP|战况|State|我方战况|Allies|敌方战况|Foes|Foe)】)/u;
const routineTag = /^(?:【(?:能量|Energy|蓄力|Charge|蓄势|Build-up|起手|Ready|终结技激活|终结技施放|终结技喊话|战技喊话|秘技喊话|战斗胜利)】|【(?:战技点·|SP·|行动值·主回合|行动条·主回合|行动值·额外回合|行动条·额外回合|AV·Main|AV·Extra)|\[(?:Ultimate Prime|Ultimate Cast|Ultimate Voice|Skill Voice|Technique Voice|Victory Voice)\])/u;

export function isBattleEndLine(line: string): boolean {
  return /^【(?:战斗结束|Battle End)】/u.test(line.trimStart());
}

/** Only hide recurring presentation noise. New/unknown combat effects remain visible. */
export function compactBattleLogLine(line: string): string | null {
  const trimmed = line.trimStart();
  if (!trimmed || snapshotTag.test(trimmed) || routineTag.test(trimmed)) return null;
  if (/(?:恢复了 \d+ 点 MP（\d+\/\d+）|restores \d+ MP \(\d+\/\d+\))$/u.test(trimmed)) return null;
  if (/^【(?:即将行动|Up next)】/u.test(trimmed)) {
    const boundary = trimmed.indexOf('】') + 1;
    const names = trimmed.slice(boundary).split(' → ');
    return trimmed.slice(0, boundary) + names.slice(0, 3).join(' → ');
  }
  if (/^【(?:技能宣言|Cast)】/u.test(trimmed)) {
    const details = trimmed.search(/[（(][^()（）]*\s\/\s/u);
    return details < 0 ? trimmed : trimmed.slice(0, details).trimEnd();
  }
  return line;
}
