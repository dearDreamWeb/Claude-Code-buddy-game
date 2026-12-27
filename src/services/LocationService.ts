/**
 * 宠物工具技能：定位与天气
 */

import chalk from 'chalk';
import boxen from 'boxen';
import Table from 'cli-table3';
import { fetchCodeLifeData, fetchCodeLifeDataWithUrl } from './CodeLifeService.js';
import { CODELIFE_BASE_URL } from '../config/codelife.config.js';

export interface LocationInfo extends Record<string, unknown> { id?: string | number }
export interface WeatherInfo {
  status?: string;
  now?: { cond_txt?: string; tmp?: number | string; hum?: number | string; wind_dir?: string; wind_sc?: number | string };
  air_now_city?: { aqi?: number | string; qlty?: string };
  sun?: { rise?: string; set?: string };
  rain?: { txt?: string };
  daily_forecast?: { date?: string; cond_txt_d?: string; tmp_min?: number | string; tmp_max?: number | string; wind_sc?: number | string }[];
}

const LOCATION_FIELDS = [
  ['IP', 'ip'],
  ['国家', 'country'],
  ['省份', 'adm1'],
  ['城市', 'adm2'],
  ['地区', 'name'],
  ['经纬度', 'location'],
  ['时区', 'tz'],
  ['UTC 偏移', 'utcOffset'],
];

export async function fetchLocationInfo() {
  return fetchCodeLifeData<LocationInfo>('location');
}

export async function fetchWeatherInfo(cityId: string | number) {
  const q = new URLSearchParams({ lang: 'cn', location: String(cityId), type: 'city' });
  const url = `${CODELIFE_BASE_URL}/api/getWeather?${q.toString()}`;
  return fetchCodeLifeDataWithUrl<WeatherInfo>('weather', url);
}

export function renderLocationInfo(location: LocationInfo | null | undefined) {
  const table = new Table({
    colWidths: [14, 42],
    wordWrap: true,
    style: {
      head: [],
      border: ['gray'],
    },
  });

  for (const [label, key] of LOCATION_FIELDS) {
    table.push([chalk.cyan(label), String(location?.[key] ?? '—')]);
  }

  const header = boxen(
    [
      chalk.bold.yellow('📍 定位信息'),
      chalk.gray('由宠物工具技能为你查询当前 IP 所在位置'),
    ].join('\n'),
    {
      padding: { top: 0, bottom: 0, left: 2, right: 2 },
      borderStyle: 'round',
      borderColor: 'cyan',
      margin: { top: 1, bottom: 0 },
    }
  );

  return `${header}\n${table.toString()}`;
}

export function renderWeatherInfo(weather: WeatherInfo | null | undefined) {
  if (!weather || weather.status !== 'ok') {
    return chalk.dim('（天气数据异常）');
  }

  const now = weather.now || {};
  const air = weather.air_now_city || {};
  const sun = weather.sun || {};
  const rain = weather.rain?.txt;

  const lines = [];

  lines.push(chalk.bold.cyan('\n── 实况天气 ──'));

  if (rain) lines.push(chalk.dim(`  ${rain}`));

  const live = [
    now.cond_txt ?? '',
    typeof now.tmp === 'number' ? `${now.tmp}°C` : String(now.tmp ?? ''),
    now.hum != null && now.hum !== '' ? `湿度 ${now.hum}%` : '',
    [now.wind_dir, now.wind_sc != null && now.wind_sc !== '' ? `${now.wind_sc} 级` : ''].filter(Boolean).join(' '),
  ].filter(Boolean).join('  ·  ');

  if (live) lines.push(chalk.cyan(`  实况：${live}`));

  if (air.aqi != null || air.qlty) {
    lines.push(`  空气质量：${air.qlty ?? '—'}  AQI ${air.aqi ?? '—'}`);
  }
  if (sun.rise || sun.set) {
    lines.push(chalk.dim(`  日出 ${sun.rise ?? '—'}  ·  日落 ${sun.set ?? '—'}`));
  }

  const daily = Array.isArray(weather.daily_forecast)
    ? weather.daily_forecast.filter(row => row !== null && typeof row === 'object' && !Array.isArray(row))
    : [];
  if (Array.isArray(daily) && daily.length > 0) {
    lines.push('');
    const ft = new Table({
      head: ['日期', '白天', '气温', '风'],
      colWidths: [14, 16, 16, 14],
      wordWrap: false,
      style: { head: ['cyan'], border: ['gray'] },
    });
    for (const d of daily) {
      ft.push([
        String(d.date ?? ''),
        String(d.cond_txt_d ?? ''),
        `${d.tmp_min ?? '—'} ~ ${d.tmp_max ?? '—'}°C`,
        String(d.wind_sc ?? ''),
      ]);
    }
    lines.push(ft.toString());
  }

  return lines.join('\n');
}

