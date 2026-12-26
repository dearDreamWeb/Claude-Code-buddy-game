/**
 * 回流补给服务
 */

import { todayStr } from '../utils/time.js';
import { ResourceService } from './ResourceService.js';
import { calcLevelFromExpForPet } from '../core/experience.js';
import type { ResourceAmounts, SaveData } from '../types/game.js';
import { t } from '../i18n/index.js';

const MIN_ABSENT_DAYS = 7;
const MAX_ABSENT_DAYS = 30;

function daysBetween(dateStrA: string | null | undefined, dateStrB: string | null | undefined): number {
  if (!dateStrA || !dateStrB) return 0;
  const a = new Date(dateStrA + 'T00:00:00');
  const b = new Date(dateStrB + 'T00:00:00');
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export class CatchupService {
  static checkEligibility(saveData: SaveData) {
    const lastLogin = saveData.player?.lastLoginDate;
    const today = todayStr();
    const absentDays = daysBetween(lastLogin, today);
    const alreadyClaimed = saveData.lastCatchupDate === today;

    return {
      eligible: absentDays >= MIN_ABSENT_DAYS && !alreadyClaimed,
      absentDays,
    };
  }

  static calculateRewards(absentDays: number, petLevel: number) {
    const days = Math.min(absentDays, MAX_ABSENT_DAYS);
    const levelMult = 1 + Math.floor(petLevel / 50) * 0.2;
    return {
      gold: Math.floor(days * 80 * levelMult),
      food: Math.floor(days * 3),
      trainingTickets: Math.floor(days * 1.5),
      potions: Math.min(days * 2, 30),
      crystals: Math.floor(days * 0.3),
      skillBooks: Math.floor(days * 0.5),
    };
  }

  static claimCatchup(saveData: SaveData) {
    const pet = saveData.pets?.find(p => p.id === saveData.activePetId);
    const level = pet ? calcLevelFromExpForPet(pet).level : 1;
    const { absentDays } = this.checkEligibility(saveData);
    const rewards = this.calculateRewards(absentDays, level);

    return {
      success: true,
      rewards,
      absentDays,
      updatedSaveData: {
        ...saveData,
        player: {
          ...saveData.player,
          resources: ResourceService.add(saveData.player.resources, rewards),
        },
        lastCatchupDate: todayStr(),
      },
    };
  }

  static formatRewards(rewards: ResourceAmounts): string {
    const lines = [];
    if (rewards.gold) lines.push(`💰 ${t('res.gold')} ×${rewards.gold}`);
    if (rewards.food) lines.push(`🍖 ${t('res.food')} ×${rewards.food}`);
    if (rewards.trainingTickets) lines.push(`📋 ${t('res.trainingTickets')} ×${rewards.trainingTickets}`);
    if (rewards.potions) lines.push(`🧪 ${t('res.potions')} ×${rewards.potions}`);
    if (rewards.crystals) lines.push(`💎 ${t('res.crystals')} ×${rewards.crystals}`);
    if (rewards.skillBooks) lines.push(`📖 ${t('res.skillBooks')} ×${rewards.skillBooks}`);
    return lines.join('\n');
  }
}
