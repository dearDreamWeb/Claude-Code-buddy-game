import { createRequire } from 'module';

const require = createRequire(import.meta.url);

export interface PackageMetadata {
  name: string;
  version: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
  features?: string[];
  bugfixes?: string[];
}

export interface Changelog {
  versions: ChangelogEntry[];
}

const PACKAGE_FALLBACK: PackageMetadata = {
  name: 'wangmiao-pet-game',
  version: '1.0.72',
};

const CHANGELOG_FALLBACK: Changelog = {
  versions: [],
};

function tryRequire<T>(candidates: readonly string[], fallback: T): T {
  for (const candidate of candidates) {
    try {
      // 候选路径指向源码或发布包中具有对应结构的 JSON 文件。
      return require(candidate) as T;
    } catch {
      // Try next candidate.
    }
  }

  return fallback;
}

export function loadPackageJson(): PackageMetadata {
  return tryRequire([
    './package.json',
    '../package.json',
    '../../package.json',
  ], PACKAGE_FALLBACK);
}

export function loadChangelogJson(): Changelog {
  return tryRequire([
    './changelog.json',
    '../config/changelog.json',
    './config/changelog.json',
    '../../src/config/changelog.json',
  ], CHANGELOG_FALLBACK);
}
