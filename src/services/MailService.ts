/**
 * 系统邮箱服务
 */

import { now } from '../utils/time.js';
import { ResourceService } from './ResourceService.js';
import { fillTeamSlots } from './TeamService.js';
import { SYSTEM_MAILS } from './mailCatalog.js';
import type { SystemMail } from './mailCatalog.js';
import type { Inventory, Pet, ResourceAmounts, SaveData } from '../types/game.js';

type MailClaimRewards = Inventory & { pets: Pet[] } & Record<string, number | Inventory['relics'] | Inventory['lightCones'] | Pet[]>;
import { t } from '../i18n/index.js';
import {
  buildInventoryRewards,
  buildPetRewards,
  buildRewardPreview,
  formatMailItemReward,
  formatMailRewardLine,
  mergeInventory,
} from './mailRewardUtils.js';

function getClaimedMap(saveData: SaveData | null | undefined): Record<string, number> {
  return saveData?.mailbox?.claimed || {};
}

function isClaimed(saveData: SaveData, mailId: string): boolean {
  return Boolean(getClaimedMap(saveData)[mailId]);
}

function toViewModel(saveData: SaveData, mail: SystemMail) {
  return {
    ...mail,
    claimed: isClaimed(saveData, mail.id),
    rewardPreview: buildRewardPreview(mail, saveData),
  };
}

function applyMailReward(saveData: SaveData, mail: SystemMail, claimedAt = now()): SaveData & { _mailClaimRewards: MailClaimRewards } {
  const inventoryRewards = buildInventoryRewards(mail);
  const petRewards = buildPetRewards(mail, saveData);
  const nextPets = [...(saveData.pets || []), ...petRewards];

  return {
    ...saveData,
    pets: nextPets,
    team: fillTeamSlots(saveData.team, petRewards.map(pet => pet.id)),
    player: {
      ...saveData.player,
      resources: ResourceService.add(saveData.player.resources, mail.rewards),
    },
    inventory: mergeInventory(saveData.inventory, inventoryRewards),
    mailbox: {
      claimed: {
        ...getClaimedMap(saveData),
        [mail.id]: claimedAt,
      },
    },
    _mailClaimRewards: {
      ...mail.rewards,
      relics: inventoryRewards.relics,
      lightCones: inventoryRewards.lightCones,
      pets: petRewards,
    },
  };
}

export { formatMailItemReward, formatMailRewardLine };

export const MailService = {
  getSystemMails() {
    return [...SYSTEM_MAILS];
  },

  listMails(saveData: SaveData) {
    return SYSTEM_MAILS.map(mail => toViewModel(saveData, mail));
  },

  getUnclaimedCount(saveData: SaveData) {
    return this.listMails(saveData).filter(mail => !mail.claimed).length;
  },

  claimMail(saveData: SaveData, mailId: string) {
    const mail = SYSTEM_MAILS.find(item => item.id === mailId);
    if (!mail) return { success: false as const, message: t('mail.notExist') };
    if (isClaimed(saveData, mailId)) return { success: false as const, message: t('mail.alreadyClaimed') };

    const updatedSaveData = applyMailReward(saveData, mail);
    return {
      success: true as const,
      message: t('mail.claimSuccess', { title: mail.title }),
      rewards: updatedSaveData._mailClaimRewards,
      updatedSaveData: { ...updatedSaveData, _mailClaimRewards: undefined },
    };
  },

  claimAll(saveData: SaveData) {
    const unclaimed = this.listMails(saveData).filter(mail => !mail.claimed);
    if (unclaimed.length === 0) return { success: false as const, message: t('mail.noneAvailable') };

    let updatedSaveData = saveData;
    const items: Inventory & { pets: Pet[] } = { relics: [], lightCones: [], pets: [] };
    const resourceRewards: ResourceAmounts = {};
    const claimedAt = now();

    for (const mail of unclaimed) {
      const claimed = applyMailReward(updatedSaveData, mail, claimedAt);
      updatedSaveData = claimed;
      const { relics, lightCones, pets, ...rewards } = claimed._mailClaimRewards;
      items.relics.push(...relics);
      items.lightCones.push(...lightCones);
      items.pets.push(...pets);
      for (const [key, value] of Object.entries(rewards)) {
        if (typeof value === 'number') resourceRewards[key] = (resourceRewards[key] || 0) + value;
      }
    }

    return {
      success: true as const,
      message: t('mail.claimAllSuccess', { n: unclaimed.length }),
      mails: unclaimed,
      rewards: { ...items, ...resourceRewards } as MailClaimRewards,
      updatedSaveData: { ...updatedSaveData, _mailClaimRewards: undefined },
    };
  },
};
