/**
 * Regression tests for the notes-box pin wiring in src/capture.ts (S20).
 *
 * notesExportRules only helps if the live box is measured *before* export mode
 * collapses the notes toolbar, and only if those rules reach the clone through
 * the fontEmbedCSS channel src/export-font.ts already uses. There is no DOM
 * automation in this repo, so the test reads the capture source, like
 * tests/capture-card.test.ts reads CSS.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const capture = readFileSync(new URL('../src/capture.ts', import.meta.url), 'utf8');

test('the notes box is measured before export mode collapses the toolbar', () => {
  const measured = capture.indexOf('readNotesBox(');
  const exportMode = capture.indexOf("classList.add('export-mode')");

  assert.ok(measured >= 0, 'capture measures the notes box');
  assert.ok(exportMode >= 0, 'capture enters export mode');
  assert.ok(measured < exportMode, 'the box is read while the toolbar is still laid out');
});

test('the pinned notes rules travel to the clone beside the font fix', () => {
  const hook = /fontEmbedCSS\s*=\s*\[([\s\S]*?)\]/.exec(capture);

  assert.ok(hook, 'capture builds the stylesheet hook');
  assert.match(hook[1], /notesExportRules\(/, 'the notes pin is part of the hook');
  assert.match(hook[1], /fontFixRules\(/, 'the font fix keeps its place');
  assert.match(capture, /toPng\(\s*node,\s*\{[\s\S]*?fontEmbedCSS,/, 'the hook reaches toPng');
});

test('a missing #notes leaves the capture without notes rules', () => {
  assert.match(capture, /notesArea\s*\?\s*readNotesBox\(notesArea\)\s*:\s*null/, 'the read is guarded');
  assert.match(capture, /notesBox \? notesExportRules\(notesBox\) : ''/, 'no box, no rules');
});
