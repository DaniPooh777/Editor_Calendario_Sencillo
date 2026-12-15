/**
 * Tests for the automatic backup rotation in server.mjs.
 *
 * rotateBackups() is driven directly against files in a temporary directory:
 * the repo's real datos-calendario.json is never touched.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rotateBackups } from '../server.mjs';

function scratchDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'calendario-backups-'));
}

test('rotating an absent file creates no backups', async () => {
  const dir = await scratchDir();
  try {
    await rotateBackups(join(dir, 'datos-calendario.json'));
    assert.deepEqual(await readdir(dir), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('each save keeps the previous version in bak-1 and at most 3 backups exist', async () => {
  const dir = await scratchDir();
  const file = join(dir, 'datos-calendario.json');
  const bak = (n: number): string => `${file}.bak-${n}`;
  try {
    // Simulate 5 saves the way saveStateToDisk does: rotate, then write.
    for (let save = 1; save <= 5; save++) {
      await rotateBackups(file);
      await writeFile(file, `save ${save}`, 'utf8');
    }
    assert.deepEqual((await readdir(dir)).sort(), [
      'datos-calendario.json',
      'datos-calendario.json.bak-1',
      'datos-calendario.json.bak-2',
      'datos-calendario.json.bak-3',
    ]);
    assert.equal(await readFile(file, 'utf8'), 'save 5');
    assert.equal(await readFile(bak(1), 'utf8'), 'save 4');
    assert.equal(await readFile(bak(2), 'utf8'), 'save 3');
    assert.equal(await readFile(bak(3), 'utf8'), 'save 2');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('an incomplete backup chain is filled in without gaps or overwrites', async () => {
  const dir = await scratchDir();
  const file = join(dir, 'datos-calendario.json');
  try {
    // Only bak-2 exists from an earlier run; the current file rotates over it.
    await writeFile(`${file}.bak-2`, 'muy viejo', 'utf8');
    await writeFile(file, 'actual', 'utf8');
    await rotateBackups(file);
    await writeFile(file, 'nuevo', 'utf8');
    assert.equal(await readFile(`${file}.bak-1`, 'utf8'), 'actual');
    assert.equal(await readFile(`${file}.bak-3`, 'utf8'), 'muy viejo');
    assert.ok(!existsSync(`${file}.bak-2`));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
