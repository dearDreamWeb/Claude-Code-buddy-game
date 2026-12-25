import {
  createLightCone,
  createRelic,
  getLCPassiveDesc,
  LC_TEMPLATES,
  RELIC_SETS,
  RELIC_SLOTS,
  SLOT_NAMES,
  STAT_NAMES,
  getRelicSetName,
} from '../logic/Equipment.js';
import { getAllPetTemplates } from '../config/pets.config.js';
import { RARITY_RATES, PERSONALITIES, RARITY_NAMES } from '../config/game.config.js';
import { ELEMENT_NAMES } from '../config/elements.config.js';
import { weightedRandom, pickRandom } from '../utils/random.js';
import { createPet } from '../models/SaveData.js';
import { TEAM_SIZE } from './TeamService.js';
import type { SystemMail } from './mailCatalog.js';
import type { Inventory, LightCone, Pet, Relic, SaveData } from '../types/game.js';

export type MailRewardPreview =
  | { type: 'resource'; key: string; amount: number }
  | { type: 'relic_set'; setId: string; stars: number; count: number }
  | { type: 'light_cone'; templateId: string; name: string; stars: number; superimposition: number }
  | { type: 'pets'; count: number }
  | { type: 'pets_full' }
  | { type: 'pet_detail'; name: string; rarity: string; element: string };

const rarityRates: Record<string, number> = RARITY_RATES;
const rarityNames: Record<string, string> = RARITY_NAMES;
const elementNames: Record<string, string> = ELEMENT_NAMES;

type MailItemReward = Relic | LightCone | Pet;
function isRelic(item: MailItemReward): item is Relic {
  return Boolean(item.id && item.slot);
}
function isLightCone(item: MailItemReward): item is LightCone {
  return Boolean(item.templateId);
}

function pushRelicBundle(relics: Relic[], relicSetId: string, relicStars?: number): void {
  const stars = relicStars ?? 5;
  for (const slot of RELIC_SLOTS) {
    relics.push(createRelic(slot, relicSetId, stars));
  }
}

export function buildInventoryRewards(mail: SystemMail | null | undefined): Inventory {
  const itemRewards = mail?.itemRewards || {};
  const relics: Relic[] = [];
  const lightCones: LightCone[] = [];

  if (itemRewards.relicSetId) {
    pushRelicBundle(relics, itemRewards.relicSetId, itemRewards.relicStars);
  }
  if (itemRewards.lightConeTemplateId) {
    lightCones.push(createLightCone(itemRewards.lightConeTemplateId, itemRewards.lightConeSuperimposition || 1));
  }

  if (Array.isArray(itemRewards.relicBundles)) {
    for (const b of itemRewards.relicBundles) {
      if (b?.relicSetId) pushRelicBundle(relics, b.relicSetId, b.relicStars);
    }
  }
  if (Array.isArray(itemRewards.lightConeGrants)) {
    for (const g of itemRewards.lightConeGrants) {
      if (g?.templateId) {
        lightCones.push(createLightCone(g.templateId, g.superimposition ?? 1));
      }
    }
  }

  return { relics, lightCones };
}

function generateRandomPet(existingSpeciesIds: string[] = []): Pet {
  const allTemplates = getAllPetTemplates();
  const candidates = allTemplates.filter(t => !existingSpeciesIds.includes(t.id));
  const template = pickRandom(candidates.length > 0 ? candidates : allTemplates);
  const rarities = Object.keys(RARITY_RATES);
  const weights = rarities.map(r => rarityRates[r]);
  if (!template) throw new Error('No pet templates available for mail rewards');
  return createPet(template, template.name, weightedRandom(rarities, weights) ?? 'common', pickRandom(PERSONALITIES) ?? 'calm');
}

export function buildPetRewards(mail: SystemMail | null | undefined, saveData: SaveData): Pet[] {
  if (!mail?.petRewards?.fillTeam) return [];
  const currentCount = saveData.pets?.length || 0;
  const needed = Math.max(0, TEAM_SIZE - currentCount);
  if (needed === 0) return [];

  const existingSpeciesIds = (saveData.pets || []).map(p => p.speciesId);
  const newPets: Pet[] = [];
  for (let i = 0; i < needed; i++) {
    newPets.push(generateRandomPet([...existingSpeciesIds, ...newPets.map(p => p.speciesId)]));
  }
  return newPets;
}

export function mergeInventory(inventory: Inventory | null | undefined, rewards: Partial<Inventory> = {}): Inventory {
  return {
    relics: [...(inventory?.relics || []), ...(rewards.relics || [])],
    lightCones: [...(inventory?.lightCones || []), ...(rewards.lightCones || [])],
  };
}

export function buildRewardPreview(mail: SystemMail, saveData: SaveData): MailRewardPreview[] {
  const preview: MailRewardPreview[] = Object.entries(mail.rewards || {})
    .filter(([, value]) => value)
    .map(([key, amount]) => ({ type: 'resource' as const, key, amount }));

  const itemRewards = mail.itemRewards || {};
  if (itemRewards.relicSetId) {
    preview.push({ type: 'relic_set', setId: itemRewards.relicSetId, stars: itemRewards.relicStars || 5, count: RELIC_SLOTS.length });
  }
  if (itemRewards.lightConeTemplateId) {
    const tpl = LC_TEMPLATES[itemRewards.lightConeTemplateId];
    if (tpl) preview.push({ type: 'light_cone', templateId: tpl.id, name: tpl.name, stars: tpl.stars, superimposition: itemRewards.lightConeSuperimposition || 1 });
  }
  if (Array.isArray(itemRewards.relicBundles)) {
    for (const b of itemRewards.relicBundles) {
      if (b?.relicSetId) {
        preview.push({ type: 'relic_set', setId: b.relicSetId, stars: b.relicStars || 5, count: RELIC_SLOTS.length });
      }
    }
  }
  if (Array.isArray(itemRewards.lightConeGrants)) {
    for (const g of itemRewards.lightConeGrants) {
      const tpl = g?.templateId ? LC_TEMPLATES[g.templateId] : null;
      if (tpl) {
        preview.push({ type: 'light_cone', templateId: tpl.id, name: tpl.name, stars: tpl.stars, superimposition: g.superimposition ?? 1 });
      }
    }
  }
  if (mail.petRewards?.fillTeam) {
    const needed = Math.max(0, TEAM_SIZE - (saveData.pets?.length || 0));
    preview.push(needed > 0 ? { type: 'pets', count: needed } : { type: 'pets_full' });
  }
  return preview;
}

export function formatMailRewardLine(item: MailRewardPreview | null | undefined): string {
  if (!item) return '';
  if (item.type === 'resource') return `${item.key}:${item.amount}`;
  if (item.type === 'relic_set') return `${item.stars}星 ${getRelicSetName(item.setId)} 一套（${item.count}件）`;
  if (item.type === 'light_cone') {
    const passive = getLCPassiveDesc({ templateId: item.templateId, superimposition: item.superimposition || 1 });
    return `${item.stars}星 ${item.name}${passive ? ` · ${passive}` : ''}`;
  }
  if (item.type === 'pets') return `随机宠物 ×${item.count}（补齐编队至 4 只）`;
  if (item.type === 'pets_full') return '编队已满，无需补齐';
  if (item.type === 'pet_detail') return `🐾 ${item.name}（${rarityNames[item.rarity] || item.rarity} · ${elementNames[item.element] || item.element}）`;
  return '';
}

export function formatMailItemReward(item: MailItemReward | null | undefined): string {
  if (!item) return '';
  if (isRelic(item)) {
    return `${item.stars}星 ${getRelicSetName(item.setId)} · ${SLOT_NAMES[item.slot]} · ${STAT_NAMES[item.mainStat?.key] || item.mainStat?.key}`;
  }
  if (isLightCone(item)) {
    const passive = getLCPassiveDesc(item);
    return `${item.stars}星 ${item.name}${passive ? ` · ${passive}` : ''}`;
  }
  if (item.speciesId) {
    return `🐾 ${item.name}（${rarityNames[item.rarity] || item.rarity} · ${elementNames[item.element] || item.element}）`;
  }
  return '';
}
