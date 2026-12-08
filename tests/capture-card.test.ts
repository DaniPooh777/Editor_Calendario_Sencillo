/**
 * Regression tests for the calendar card around the notes panel.
 *
 * The card must not clip: a notes column that outgrows it would disappear
 * silently instead of being visible and scrollable. It also must keep its
 * rounded look, which is why the seasonal decorations clip themselves.
 *
 * It is stylesheet rules with no runtime hook, so the test reads the CSS.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

/** Body of the first rule for `selector`. */
function rule(selector: string): string {
  const found = new RegExp(`\\${selector}\\s*\\{[^}]*\\}`).exec(css);
  assert.ok(found, `${selector} rule exists`);
  return found[0];
}

test('the card does not clip the notes columns away', () => {
  const card = rule('.capture-area');
  assert.doesNotMatch(card, /overflow:\s*hidden/);
  assert.match(card, /overflow:\s*visible/);
});

test('the seasonal decorations still clip themselves to the card', () => {
  const decor = rule('.season-decor');
  assert.match(decor, /overflow:\s*hidden/);
  assert.match(decor, /inset:\s*0/);
  assert.match(decor, /border-radius:\s*inherit/);
});

test('a notes panel capped to the calendar never shows its own scrollbar', () => {
  assert.match(rule('.notes-panel'), /overflow:\s*hidden/);
});
