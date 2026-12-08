/**
 * Regression test for the notes panel width on the stacked layout.
 *
 * Below 880px the calendar and the notes stack, and the panel must fill the row
 * and grow downwards again. The column layout gives the panel a fixed 270px
 * width (one notes column), so the stacked breakpoint has to undo it — without
 * that, the panel stays a narrow strip on phones and small windows.
 *
 * It is a stylesheet rule with no runtime hook, so the test reads the CSS.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

/** Body of every `@media (max-width: 880px)` block, braces included. */
function stackedBreakpoints(): string[] {
  const blocks: string[] = [];
  let start = css.indexOf('@media (max-width: 880px)');
  assert.ok(start >= 0, 'the 880px breakpoint exists');
  while (start >= 0) {
    let depth = 0;
    for (let i = css.indexOf('{', start); i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          blocks.push(css.slice(start, i + 1));
          start = css.indexOf('@media (max-width: 880px)', i);
          break;
        }
      }
    }
    if (depth !== 0) break;
  }
  return blocks;
}

test('a stacked window restores the notes panel to the row width', () => {
  const reset = stackedBreakpoints().find((block) =>
    /\.notes-panel\s*\{[^}]*width:\s*(auto|100%)/.test(block),
  );
  assert.ok(reset, 'the stacked layout must not keep the fixed 270px notes column');
  // Order inside the stylesheet is what makes it win over the 270px rule above.
  assert.ok(
    css.indexOf(reset) > css.indexOf('.notes-panel {'),
    'the stacked width reset must come after the base notes panel rule',
  );
});
