import assert from 'node:assert/strict';
import type inquirer from 'inquirer';

export interface MockQuestion {
  name: string;
  default?: unknown;
  choices: { name: string; value: string | number | boolean | null; disabled?: boolean | string }[];
}

/** Tests provide canned answers without constructing Inquirer's interactive UI. */
export function mockPrompt(handler: (questions: MockQuestion[]) => Promise<Record<string, unknown>> | Record<string, unknown>): typeof inquirer.prompt {
  return handler as unknown as typeof inquirer.prompt;
}

/** Battle rendering delays complete immediately in deterministic tests. */
export const immediateTimeout = ((callback: () => void) => queueMicrotask(callback)) as unknown as typeof globalThis.setTimeout;

export function assertPresent<T>(value: T | null | undefined): T {
  assert.ok(value != null);
  return value;
}
