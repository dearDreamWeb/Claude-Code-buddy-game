import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import inquirer from 'inquirer';
import { showSettingsMenu } from '../src/cli/menus/settingsMenu.js';
import { PET_TEMPLATES } from '../src/config/pets.config.js';
import { createPet, createPlayer, createSaveDataFromPets } from '../src/models/SaveData.js';
import { mockPrompt } from './testHelpers.js';

test('checking and installing an update can invoke npm on the host platform', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-update-test-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const marker = path.join(dir, 'installed.txt');
  const windows = process.platform === 'win32';
  const npmPath = path.join(dir, windows ? 'npm.cmd' : 'npm');
  const script = windows
    ? '@echo off\r\nif "%1"=="view" (\r\n  echo "99.0.0"\r\n  exit /b 0\r\n)\r\nif "%1"=="list" exit /b 1\r\nif "%1"=="install" echo %* > "%BUDDY_UPDATE_TEST_MARKER%"\r\n'
    : '#!/bin/sh\ncase "$1" in\n  view) echo \'"99.0.0"\';;\n  list) exit 1;;\n  install) echo "$*" > "$BUDDY_UPDATE_TEST_MARKER";;\nesac\n';
  fs.writeFileSync(npmPath, script, { mode: 0o755 });

  const oldPath = process.env.PATH;
  const oldMarker = process.env.BUDDY_UPDATE_TEST_MARKER;
  const oldPrompt = inquirer.prompt;
  const choices = ['update', true, '', 'back'];
  process.env.PATH = `${dir}${path.delimiter}${oldPath || ''}`;
  process.env.BUDDY_UPDATE_TEST_MARKER = marker;
  inquirer.prompt = mockPrompt(([question]) => {
    assert.ok(choices.length, `Unexpected prompt: ${question.name}`);
    return { [question.name]: choices.shift() };
  });
  try {
    const pet = createPet(PET_TEMPLATES.rabbit, 'QA', 'common', 'calm');
    await showSettingsMenu(createSaveDataFromPets(createPlayer('QA'), [pet]));
    assert.equal(choices.length, 0);
    assert.match(fs.readFileSync(marker, 'utf8'), /install\s+wangmiao-pet-game@latest/);
  } finally {
    inquirer.prompt = oldPrompt;
    if (oldPath === undefined) delete process.env.PATH;
    else process.env.PATH = oldPath;
    if (oldMarker === undefined) delete process.env.BUDDY_UPDATE_TEST_MARKER;
    else process.env.BUDDY_UPDATE_TEST_MARKER = oldMarker;
  }
});
