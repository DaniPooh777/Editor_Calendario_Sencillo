/**
 * Regression tests for src/notes-columns.ts.
 *
 * The notes panel must grow sideways, never downwards: when the text no longer
 * fits in one column of the calendar's height, a column is added to the right.
 * An extra column is only cosmetic; one column too few would hide text, so the
 * rule always rounds up.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardWhileNotesGrow, columnsForHeight, notesCapHeight } from '../src/notes-columns.ts';

test('notes that fit keep a single column', () => {
  assert.equal(columnsForHeight(320, 600), 1);
});

test('notes that exactly fill the column keep a single column', () => {
  assert.equal(columnsForHeight(600, 600), 1);
});

test('any vertical overflow adds a column to the right', () => {
  assert.equal(columnsForHeight(601, 600), 2);
});

test('each full column of text adds one column', () => {
  assert.equal(columnsForHeight(1200, 600), 2);
  assert.equal(columnsForHeight(1201, 600), 3);
  assert.equal(columnsForHeight(2600, 600), 5);
});

test('an empty or unmeasurable area stays in one column', () => {
  assert.equal(columnsForHeight(0, 600), 1);
  assert.equal(columnsForHeight(Number.NaN, 600), 1);
  assert.equal(columnsForHeight(500, 0), 1);
  assert.equal(columnsForHeight(500, Number.POSITIVE_INFINITY), 1);
});

test('a fractional overflow still rounds up, never down', () => {
  assert.equal(columnsForHeight(600.5, 600), 2);
  assert.equal(columnsForHeight(-1, 600), 1);
  assert.equal(columnsForHeight(600, -1), 1);
  assert.equal(columnsForHeight(Number.POSITIVE_INFINITY, 600), 1);
});

test('the notes are capped by the calendar, not by the window', () => {
  // Homogeneity: a notes block taller than the calendar adds a column; it never
  // grows past the calendar just because the screen has more room.
  assert.equal(notesCapHeight(620), 620);
  assert.equal(notesCapHeight(623.6), 623);
});

test('an unusable calendar measurement keeps the plain panel', () => {
  assert.equal(notesCapHeight(0), 0);
  assert.equal(notesCapHeight(-10), 0);
  assert.equal(notesCapHeight(Number.NaN), 0);
  assert.equal(notesCapHeight(Number.POSITIVE_INFINITY), 0);
});

test('the card grows by exactly what the wider notes row needs', () => {
  // The notes never break out of the calendar card: it widens with them.
  assert.equal(cardWhileNotesGrow(1120, 1114, 1364), 1370);
  assert.equal(cardWhileNotesGrow(1120, 1114, 1114), 1120);
});

test('an unmeasurable row leaves the card at its natural width', () => {
  assert.equal(cardWhileNotesGrow(1120, 1114, Number.NaN), 1120);
  assert.equal(cardWhileNotesGrow(1120, Number.NaN, 1364), 1120);
  assert.equal(cardWhileNotesGrow(1120, 1114, 900), 1120);
});

test('the cap never exceeds the measured calendar height', () => {
  for (const height of [1, 96.4, 385, 481, 481.9, 620.7, 1362]) {
    assert.ok(notesCapHeight(height) <= height);
  }
});

test('the widened card content box contains the whole notes row', () => {
  // The card's own chrome (38px padding + 1px border each side); the row must fit
  // exactly inside what is left, so no notes column pokes out of the card.
  const CARD_CHROME = 78;
  for (const panelWidth of [520, 1028, 2044, 2977, 6108]) {
    const row = 818 + 26 + panelWidth;
    assert.equal(cardWhileNotesGrow(1192, 1114, row) - CARD_CHROME, row);
  }
});
