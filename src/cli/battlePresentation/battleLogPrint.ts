/**
 * 战斗日志终端输出：统一颜色语义，业务层只产出纯文本行
 */

import chalk from 'chalk';
import { BT } from './battleChalkTheme.js';
import { writeBattleOutput } from './battleOutput.js';

// 标签匹配辅助函数
function matchesTag(line: string, zhTag: string | string[], enTag?: string) {
  if (Array.isArray(zhTag)) {
    return zhTag.some(t => line.startsWith(t)) || (enTag && line.startsWith(enTag));
  }
  return line.startsWith(zhTag) || (enTag && line.startsWith(enTag));
}

function matchesAnyTag(line: string, ...tags: (string | RegExp)[]) {
  return tags.some(tag => {
    if (typeof tag === 'string') return line.startsWith(tag);
    if (tag instanceof RegExp) return tag.test(line);
    return false;
  });
}

/**
 * @param {string|string[]} logs
 */
export function printBattleLog(logs: string | string[]) {
  const arr = Array.isArray(logs) ? logs : [logs];
  for (const line of arr) {
    if (line == null) continue;
    const s = `${line}`;
    if (!s.trim()) continue;
    printBattleLine(s);
  }
}

function printUltimateCallout(line: string) {
  const body = line.replace(/^【终结技喊话】/, '').replace(/^\[Ultimate Voice\]/, '').trim();
  writeBattleOutput('');
  writeBattleOutput(BT.ultimateCallout(` ✦✦✦ ${body} ✦✦✦ `));
  writeBattleOutput('');
}

function printVoiceCallout(line: string, labelPattern: RegExp, colorFn: typeof chalk.gray) {
  const body = line.replace(labelPattern, '').trim();
  writeBattleOutput('');
  writeBattleOutput(colorFn(` ✦✦✦ ${body} ✦✦✦ `));
  writeBattleOutput('');
}

export function printBattleLine(line: string) {
  const trimmed = line.trimStart();

  // 回合标题
  if ((line.includes('── 第') && line.includes('回合')) || /^──\s*Turn\s+\d+/i.test(line)) {
    writeBattleOutput(`\n${chalk.bold.cyan(line)}`);
    return;
  }

  // 行动标题
  if (trimmed.match(/^──\s*(行动|Action)\s*#/)) {
    writeBattleOutput(`\n${BT.headerBar(trimmed)}`);
    return;
  }

  // 战斗结束
  if (matchesTag(line, '【战斗结束】', '【Battle End】')) {
    const win = (line.includes('获胜') && !line.includes('敌方获胜'))
      || (line.startsWith('【Battle End】') && !/Foes win|Enemies win/i.test(line) && (line.includes('Allies win') || !/vs\.|战成|draw/i.test(line) && /wins[,.，]/.test(line)));
    const draw = line.includes('平局') || /战成平局|,\s*draw|Draw\b.*actions/i.test(line);
    writeBattleOutput(draw ? chalk.bold.yellow(line) : win ? BT.win(line) : BT.lose(line));
    return;
  }

  // 插队终结技
  if (matchesAnyTag(line, '【行动值·插队终结技】', '【行动条·插队终结技】', '【AV·Queue Ult')) {
    writeBattleOutput(BT.ultInterrupt(`⚡ ${line}`));
    return;
  }

  // 追击和再动
  if (matchesAnyTag(line, '【行动值·追击补位】', '【行动值·再动补位】', '【行动条·追击补位】', '【行动条·再动补位】', '【AV·Follow-up', '【AV·Re-act')) {
    writeBattleOutput(BT.followUp(`↯ ${line}`));
    return;
  }

  // 拉条
  if (matchesTag(line, '【拉条】', '【Advance】')) {
    writeBattleOutput(BT.timelineHead(`▲ ${line}`));
    return;
  }

  // 推条
  if (matchesTag(line, '【推条】', '【Delay】')) {
    writeBattleOutput(BT.timeline(`▼ ${line}`));
    return;
  }

  // 行动值
  if (matchesAnyTag(line, '【行动值·', '【行动条·', /^【AV·(?!Queue Ult)/)) {
    writeBattleOutput(BT.timeline(line));
    return;
  }

  // 时间轴
  if (matchesTag(line, '【时间轴】', '【Timeline】')) {
    writeBattleOutput(BT.timeline(`⏱ ${line}`));
    return;
  }

  // 即将行动
  if (matchesTag(line, '【即将行动】', '【Up next】')) {
    writeBattleOutput(BT.timelineHead(`⏭ ${line}`));
    return;
  }

  // 我方战况
  if (matchesTag(line, '【我方战况】', '【Allies】')) {
    writeBattleOutput(BT.allyDim(`  ${line}`));
    return;
  }

  // 敌方战况
  if (matchesAnyTag(line, '【敌方战况】', '【Foe】', '【Foes】')) {
    writeBattleOutput(BT.enemyDim(`  ${line}`));
    return;
  }

  // 资源
  if (matchesTag(line, '【资源】', '【SP】')) {
    writeBattleOutput(BT.sp(`  ${line}`));
    return;
  }

  // 战况
  if (matchesTag(line, '【战况】', '【State】')) {
    writeBattleOutput(BT.resource(`  ${line}`));
    return;
  }

  // 我方行动
  if (matchesTag(line, '【我方行动】', '【Ally Action】')) {
    writeBattleOutput(BT.allyName(`▶ ${line}`));
    return;
  }

  // 敌方行动
  if (matchesTag(line, '【敌方行动】', '【Foe Action】')) {
    writeBattleOutput(BT.enemyName(`◀ ${line}`));
    return;
  }

  // 回合结束
  if (line === '【回合结束】' || line === '【Round End】') {
    writeBattleOutput(BT.phase(line));
    return;
  }

  // 先手判定
  if (matchesTag(line, '【先手判定】', '【Initiative】')) {
    writeBattleOutput(BT.energy(`⇄ ${line}`));
    return;
  }

  // 蓄力
  if (matchesTag(line, '【蓄力】', '【Charge】')) {
    writeBattleOutput(BT.ultimate(`  ★ ${line}`));
    return;
  }

  // 终结技激活
  if (matchesTag(line, '【终结技激活】', '【Ultimate Prime】')) {
    printVoiceCallout(line, /^【终结技激活】|^\[Ultimate Prime\]/, BT.ultimatePrime);
    return;
  }

  // 终结技施放
  if (matchesTag(line, '【终结技施放】', '【Ultimate Cast】')) {
    printVoiceCallout(line, /^【终结技施放】|^\[Ultimate Cast\]/, BT.ultimateCallout);
    return;
  }

  // 终结技喊话
  if (matchesTag(line, '【终结技喊话】', '[Ultimate Voice]')) {
    printUltimateCallout(line);
    return;
  }

  // 战技喊话
  if (matchesTag(line, '【战技喊话】', '[Skill Voice]')) {
    printVoiceCallout(line, /^【战技喊话】|^\[Skill Voice\]/, BT.skillVoice);
    return;
  }

  // 秘技喊话
  if (matchesTag(line, '【秘技喊话】', '[Technique Voice]')) {
    printVoiceCallout(line, /^【秘技喊话】|^\[Technique Voice\]/, BT.techniqueVoice);
    return;
  }

  // 战斗胜利
  if (matchesTag(line, '【战斗胜利】', '[Victory Voice]')) {
    printVoiceCallout(line, /^【战斗胜利】|^\[Victory Voice\]/, BT.victoryVoice);
    return;
  }

  // 蓄势
  if (matchesTag(line, '【蓄势】', '【Build-up】')) {
    writeBattleOutput(BT.skillActive(`  ◆ ${line}`));
    return;
  }
  if (line.startsWith('【起手】') || line.startsWith('【Ready】')) {
    writeBattleOutput(BT.buff(`  ◇ ${line}`));
    return;
  }
  if (line.startsWith('【技能宣言】') || line.startsWith('【Cast】')) {
    writeBattleOutput(BT.skillName(`  ➤ ${line}`));
    return;
  }
  if (line.startsWith('【状态】') || line.startsWith('【Status】')) {
    writeBattleOutput(BT.debuff(`  ${line}`));
    return;
  }
  if (line.startsWith('【冷却】') || line.startsWith('【CD】')) {
    writeBattleOutput(BT.resource(`  ${line}`));
    return;
  }
  if (line.startsWith('【韧性】') || line.startsWith('【Tgh】')) {
    writeBattleOutput(BT.toughness(`  ${line}`));
    return;
  }
  if (line.startsWith('【击破】') || line.startsWith('【击破·') || line.startsWith('【Break】')) {
    writeBattleOutput(BT.breakWeak(`  ✧ ${line}`));
    return;
  }
  if (line.startsWith('【韧性恢复】')) {
    writeBattleOutput(BT.toughness(`  ${line}`));
    return;
  }
  if (line.startsWith('【DoT')) {
    writeBattleOutput(BT.dot(`  ${line}`));
    return;
  }
  if (line.startsWith('【引爆】') || line.startsWith('【Detonate】')) {
    writeBattleOutput(BT.dot(`  💥 ${line}`));
    return;
  }
  if (line.startsWith('【能量】') || line.startsWith('【Energy】')) {
    writeBattleOutput(BT.energy(`  ${line}`));
    return;
  }
  if (line.startsWith('【战技点·') || line.startsWith('【SP·')) {
    writeBattleOutput(BT.sp(`  ${line}`));
    return;
  }
  if (line.startsWith('【秘技') || line.startsWith('[Technique]') || /^\[Tech·/.test(line)) {
    writeBattleOutput(BT.talent(`  ${line}`));
    return;
  }
  if (line.startsWith('【遣将】') || line.startsWith('【湍流】') || line.startsWith('【Command】')) {
    writeBattleOutput(chalk.hex('#AAA').italic(`  ${line}`));
    return;
  }
  if (line.startsWith('【忆灵】') || line.startsWith('【神君】') || (line.startsWith('【') && line.includes('Lightning Lord'))) {
    writeBattleOutput(BT.summonTag(`  ${line}`));
    return;
  }
  if (line.startsWith('【敌方召唤】')) {
    writeBattleOutput(BT.enemyDim(`  ${line}`));
    return;
  }
  if (line.startsWith('↺')) {
    writeBattleOutput(BT.enemyDim(line));
    return;
  }
  if (line.startsWith('☠')) {
    writeBattleOutput(BT.lose(`  ${line}`));
    return;
  }

  if (line.includes('【追加攻击·神君】') || (line.includes('【Add-on: Lord】'))) {
    writeBattleOutput(BT.summon(`  ${line}`));
    return;
  }
  if (line.includes('暴击') || line.includes('【暴击') || line.includes('CRIT') || line.includes('【CRIT')) {
    writeBattleOutput(BT.crit(`  ${line}`));
    return;
  }
  if (line.includes('克制！') || line.includes('【克制') || line.includes('【ADVT')) {
    writeBattleOutput(BT.breakWeak(`  ${line}`));
    return;
  }
  if (line.includes('被克制') || line.includes('【DISADVT')) {
    writeBattleOutput(BT.debuff(`  ${line}`));
    return;
  }
  if ((line.includes('恢复了') && line.includes('生命值')) || (line.includes('restores') && line.includes('HP'))) {
    writeBattleOutput(BT.heal(`  ${line}`));
    return;
  }
  if ((line.includes('护盾') && (line.includes('获得') || line.includes('吸收'))) || (line.includes('Shld') && (line.includes('gains') || line.includes('absorbs')))) {
    writeBattleOutput(BT.shield(`  ${line}`));
    return;
  }
  if (line.includes('提升了') || line.includes('降低了') || line.includes('increased') || line.includes('reduced')) {
    writeBattleOutput(line.includes('降低') || line.includes('reduced') ? BT.debuff(`  ${line}`) : BT.buff(`  ${line}`));
    return;
  }
  if ((line.includes('恢复了') && line.includes('MP')) || (line.includes('restores') && line.includes('MP'))) {
    writeBattleOutput(BT.energy(`  ${line}`));
    return;
  }
  if ((line.includes('造成') && line.includes('伤害')) || (line.includes('deals') && line.includes('damage'))) {
    writeBattleOutput(BT.damage(`  ⚔ ${line}`));
    return;
  }
  if ((line.includes('倒下了') || line.toLowerCase().includes('fallen')) && !line.startsWith('☠')) {
    writeBattleOutput(BT.lose(`  ☠ ${line}`));
    return;
  }
  if (line.includes('战斗超时') || line.includes('timed out') && line.toLowerCase().includes('battle')) {
    writeBattleOutput(chalk.bold.yellow(line));
    return;
  }
  if (line.match(/使用.*(炎狱|海啸|神圣裁决|暗影湮灭|神话爆发|地狱火暴|虚空崩塌|绝对零度|混沌新星|时间停止)/)) {
    writeBattleOutput(BT.ultimate(` ★ ${line}`));
    return;
  }

  if (line.startsWith('【流派·')) {
    const isWeak = line.includes('击破') || line.includes('Break');
    writeBattleOutput(isWeak ? BT.breakWeak(`  ${line}`) : BT.buff(`  ${line}`));
    return;
  }

  writeBattleOutput(chalk.white(`  ${line}`));
}
