/**
 * 时间工具函数
 */

import { t, isZh } from '../i18n/index.js';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** 获取当前时间段：morning / afternoon / evening / night */
export function getTimeOfDay(): TimeOfDay {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

/** 获取今天的日期字符串 YYYY-MM-DD */
export function todayStr(ts?: number): string {
  const date = ts === undefined ? new Date() : new Date(ts);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 计算本地日期标签间的日历天数，不受夏令时的 23/25 小时日影响。 */
export function calendarDaysBetween(prevDateStr: string | null | undefined, curDateStr: string | null | undefined): number {
  if (!prevDateStr || !curDateStr) return 0;
  const prev = Date.parse(`${prevDateStr}T00:00:00Z`);
  const cur = Date.parse(`${curDateStr}T00:00:00Z`);
  return Number.isFinite(prev) && Number.isFinite(cur) ? (cur - prev) / 86400000 : 0;
}

/** 判断两个日期字符串是否是连续的两天 */
export function isConsecutiveDay(prevDateStr: string | null | undefined, curDateStr: string | null | undefined): boolean {
  return calendarDaysBetween(prevDateStr, curDateStr) === 1;
}

/** 计算两个时间戳之间的小时数（浮点） */
export function hoursBetween(tsA: number, tsB: number): number {
  return Math.abs(tsB - tsA) / (1000 * 60 * 60);
}

/** 格式化毫秒为 "X小时Y分钟" */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const remainingMinutesAfterDays = totalMinutes % (60 * 24);
  const hours = Math.floor(remainingMinutesAfterDays / 60);
  const minutes = remainingMinutesAfterDays % 60;
  if (days > 0) return `${days}天${hours}小时${minutes}分钟`;
  if (hours > 0) return `${hours}小时${minutes}分钟`;
  return `${minutes}分钟`;
}

/**
 * 与 formatDuration 相同语义，按当前语言选中文或英文片段（供 Boss 冷却、邮件等展示）
 */
export function formatDurationLocalized(ms: number): string {
  if (isZh()) return formatDuration(ms);
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const remainingMinutesAfterDays = totalMinutes % (60 * 24);
  const hours = Math.floor(remainingMinutesAfterDays / 60);
  const minutes = remainingMinutesAfterDays % 60;
  if (days > 0) return t('time.fmt.enD', { d: days, h: hours, m: minutes });
  if (hours > 0) return t('time.fmt.enH', { h: hours, m: minutes });
  return t('time.fmt.enM', { m: minutes });
}

/** 获取当前时间戳 */
export function now(): number {
  return Date.now();
}

/** 获取当天 4 点等固定刷新点的周期起点 */
export function getDailyResetStart(ts = now(), resetHour = 4): number {
  const date = new Date(ts);
  const reset = new Date(date);
  reset.setHours(resetHour, 0, 0, 0);

  if (date.getTime() < reset.getTime()) {
    reset.setDate(reset.getDate() - 1);
  }

  return reset.getTime();
}

/** 获取下一个每日刷新点 */
export function getNextDailyReset(ts = now(), resetHour = 4): number {
  const start = new Date(getDailyResetStart(ts, resetHour));
  start.setDate(start.getDate() + 1);
  return start.getTime();
}

/** 获取每周固定刷新点的周期起点，默认周一凌晨4点 */
export function getWeeklyResetStart(ts = now(), resetWeekday = 1, resetHour = 4): number {
  const date = new Date(ts);
  const reset = new Date(date);
  reset.setHours(resetHour, 0, 0, 0);

  const weekday = reset.getDay();
  const daysSinceResetDay = (weekday - resetWeekday + 7) % 7;
  reset.setDate(reset.getDate() - daysSinceResetDay);

  if (date.getTime() < reset.getTime()) {
    reset.setDate(reset.getDate() - 7);
  }

  return reset.getTime();
}

/** 获取下一个每周刷新点 */
export function getNextWeeklyReset(ts = now(), resetWeekday = 1, resetHour = 4): number {
  const start = new Date(getWeeklyResetStart(ts, resetWeekday, resetHour));
  start.setDate(start.getDate() + 7);
  return start.getTime();
}
