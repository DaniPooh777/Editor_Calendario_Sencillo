/**
 * Regression test for the calendar width next to a multi-column notes panel.
 *
 * Extra notes columns must come out of the page's right edge, never out of the
 * calendar: the grid's first track keeps a measured floor, so a wider panel
 * pushes the layout past the screen instead of shrinking the cells.
 *
 * It is a stylesheet rule with no runtime hook, so the test reads the CSS.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('the calendar track keeps a floor instead of collapsing to zero', () => {
  const rule = /\.calendar-layout\s*\{[^}]*\}/.exec(css);
  assert.ok(rule, 'the .calendar-layout rule exists');
  const columns = /grid-template-columns:\s*([^;]+);/.exec(rule[0]);
  assert.ok(columns, 'the layout declares its grid columns');
  assert.match(
    columns[1],
    /minmax\(\s*var\(--calendar-width/,
    'the calendar column must keep its measured width, so a wider notes panel cannot shrink it',
  );
});

test('the notes title and toolbar stay over the first notes column', () => {
  // With several columns the panel runs past the screen, so a header centred on
  // the whole panel would drift out of sight.
  for (const selector of ['.notes-title', '.notes-toolbar']) {
    const rule = new RegExp(`\\${selector}\\s*\\{[^}]*\\}`).exec(css);
    assert.ok(rule, `${selector} rule exists`);
    assert.match(rule[0], /width:\s*min\(\s*100%,\s*var\(--notes-col-width\)/, `${selector} hugs one column`);
  }
});

test('a stacked window centres the notes title and toolbar again', () => {
  const start = css.lastIndexOf('@media (max-width: 880px)');
  assert.ok(start >= 0, 'the 880px breakpoint exists');
  const block = css.slice(start);
  assert.match(block, /\.notes-title,\s*\n?\s*\.notes-toolbar\s*\{[^}]*width:\s*100%/, 'one column filling the row centres its header');
});

test('the calendar keeps its own height next to the notes panel', () => {
  // The notes are capped to the calendar; the calendar is never stretched to the
  // panel, so both blocks only ever match from the notes side.
  const rule = /\.calendar-layout\s*\{[^}]*\}/.exec(css);
  assert.ok(rule, 'the .calendar-layout rule exists');
  assert.match(rule[0], /align-items:\s*start/);
});
