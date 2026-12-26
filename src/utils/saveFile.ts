import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const RETRYABLE_RENAME_ERRORS = new Set(['EPERM', 'EACCES', 'EBUSY']);
const RENAME_RETRY_DELAYS = [10, 25, 50, 100, 200];
const retryWait = new Int32Array(new SharedArrayBuffer(4));

function replaceSaveFile(tmpPath: string, savePath: string): void {
  // Windows 上杀毒软件等进程短暂占用存档时，原子重命名可能失败。
  for (const delay of RENAME_RETRY_DELAYS) {
    try {
      fs.renameSync(tmpPath, savePath);
      return;
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error)
          || typeof error.code !== 'string' || !RETRYABLE_RENAME_ERRORS.has(error.code)) throw error;
      Atomics.wait(retryWait, 0, 0, delay);
    }
  }
  fs.renameSync(tmpPath, savePath);
}

/** 先写入同目录的独立临时文件，再原子替换目标存档。 */
export function writeSaveFile(savePath: string, content: string | Buffer): void {
  fs.mkdirSync(path.dirname(savePath), { recursive: true });
  const tmpPath = `${savePath}.${randomUUID()}.tmp`;
  try {
    const fd = fs.openSync(tmpPath, 'wx');
    try {
      fs.writeFileSync(fd, content, 'utf-8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    replaceSaveFile(tmpPath, savePath);
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
}
