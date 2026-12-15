/**
 * Regression test for a widened calendar card (extra notes columns).
 *
 * The card grows past its 1240px column when the notes need more columns, and
 * it must stay horizontally centered in the window instead of sticking out to
 * the right. That is a stylesheet rule with no runtime hook, so the test reads
 * the CSS: the outer column spans the window and centres its children, and the
 * card's 1192px cap is a max-width (never a fixed width) so the widened inline
 * width can lift it.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} rule exists`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('the app column spans the window and centres the card', () => {
  const app = ruleBody('.app');
  assert.match(app, /display:\s*flex/, 'the app is a flex column');
  assert.match(app, /flex-direction:\s*column/, 'the card is a flex item on the column axis');
  assert.match(app, /align-items:\s*(safe\s+)?center/, 'children are centered horizontally');
  assert.doesNotMatch(app, /max-width:/, 'the centering box must be the window, not a box the card overflows');
  assert.doesNotMatch(app, /margin:\s*0\s+auto/, 'centering no longer relies on auto margins of a capped box');
});

test('the card and toolbar keep their column width through a max-width cap', () => {
  for (const selector of ['.toolbar', '.capture-area']) {
    const body = ruleBody(selector);
    assert.match(body, /width:\s*100%/, `${selector} fills the column by default`);
    assert.match(body, /max-width:\s*1192px/, `${selector} caps at the 1240px column (minus padding)`);
  }
});
