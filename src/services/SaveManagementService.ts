/**
 * 存档管理服务：备份 / 恢复 / 导出
 */

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'node:crypto';
import { getDataDir, ensureDataDir } from '../utils/path.js';
import { decryptSave, encryptSave } from '../utils/saveCrypto.js';
import { normalizeSaveData } from '../models/SaveData.js';
import { writeSaveFile } from '../utils/saveFile.js';
import { t } from '../i18n/index.js';

import type { SaveData } from '../types/game.js';

function operationFailed(error: unknown) {
  return { success: false as const, message: t('svc.save.ioFailed', {
    error: error instanceof Error ? error.message : String(error),
  }) };
}

export class SaveManagementService {
  static createBackup(savePath: string) {
    try {
      if (!fs.existsSync(savePath)) {
        return { success: false as const, message: t('svc.save.noSave') };
      }
      ensureDataDir();
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = path.join(getDataDir(), `save.backup-${ts}-${randomUUID()}.json`);
      fs.copyFileSync(savePath, backupPath, fs.constants.COPYFILE_EXCL);
      return { success: true as const, backupPath };
    } catch (error) {
      return operationFailed(error);
    }
  }

  static listBackups() {
    const dir = getDataDir();
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.startsWith('save.backup-') && entry.name.endsWith('.json'))
      .map(entry => entry.name)
      .sort()
      .reverse()
      .map(f => {
        const fullPath = path.join(dir, f);
        const stat = fs.statSync(fullPath);
        const match = f.match(/^save\.backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
        const createdAt = match
          ? new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4]}.${match[5]}Z`)
          : stat.mtime;
        return {
          filename: f,
          path: fullPath,
          timestamp: (Number.isNaN(createdAt.getTime()) ? stat.mtime : createdAt).toLocaleString('sv-SE', { hour12: false }),
          size: Math.round(stat.size / 1024) + ' KB',
        };
      });
  }

  static restoreBackup(backupPath: string, savePath: string) {
    try {
      if (!fs.existsSync(backupPath)) {
        return { success: false as const, message: t('svc.save.backupNotExist') };
      }
      const raw = fs.readFileSync(backupPath, 'utf-8');
      const { data } = decryptSave(raw);
      if (!data) {
        return { success: false as const, message: t('svc.save.backupParseFail') };
      }
      const normalized = normalizeSaveData(data);
      if (!normalized) {
        return { success: false as const, message: t('svc.save.backupInvalid') };
      }
      // 先备份当前档，备份失败时保留当前存档。
      if (fs.existsSync(savePath)) {
        const backup = this.createBackup(savePath);
        if (!backup.success) return backup;
      }
      writeSaveFile(savePath, encryptSave(normalized));
      return { success: true as const, saveData: normalized };
    } catch (error) {
      return operationFailed(error);
    }
  }

  static exportSave(savePath: string) {
    try {
      if (!fs.existsSync(savePath)) {
        return { success: false as const, message: t('svc.save.noSaveExport') };
      }
      const raw = fs.readFileSync(savePath, 'utf-8');
      const { data } = decryptSave(raw);
      if (!data) {
        return { success: false as const, message: t('svc.save.exportParseFail') };
      }
      const exportPath = path.join(getDataDir(), 'save-export.json');
      writeSaveFile(exportPath, JSON.stringify(data, null, 2));
      return { success: true as const, exportPath };
    } catch (error) {
      return operationFailed(error);
    }
  }

  static getSaveInfo(saveData: SaveData | null | undefined) {
    if (!saveData) return null;
    const player = saveData.player;
    const pets = saveData.pets || [];
    const created = player?.createdAt ? new Date(player?.createdAt).toLocaleDateString() : t('svc.save.unknown');
    return {
      version: saveData.saveVersion || '?',
      playerName: player?.name || t('svc.save.unknown'),
      createdAt: created,
      petCount: pets.length,
      totalLoginDays: player?.totalLoginDays || 0,
    };
  }
}
