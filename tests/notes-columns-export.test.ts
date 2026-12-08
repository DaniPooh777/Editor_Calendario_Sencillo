import assert from 'node:assert/strict';
import { test } from 'node:test';

import { notesExportRules, readNotesBox } from '../src/notes-columns.ts';

/**
 * The capture clone lays the notes out again from the styles html-to-image
 * copies. Export mode collapses the notes toolbar, so the flex notes area
 * becomes 36px taller inside the clone than the box its columns were fitted to
 * and the text breaks somewhere the user never saw. These rules freeze the
 * box measured on screen.
 */

test('freezes height, width and column geometry of a multi-column notes box', () => {
  const rules = notesExportRules({ height: 385, width: 490, columnCount: '2', columnGap: '18px' });

  assert.equal(
    rules,
    '#notes{height:385px !important;flex:0 0 385px !important;width:490px !important;' +
      'column-count:2 !important;column-gap:18px !important}' +
      '#notes :not(img):not(svg):not(video):not(canvas){height:auto !important;block-size:auto !important}',
  );
});

test('notes blocks size themselves so a split block cannot be frozen mid-column', () => {
  const rules = notesExportRules({ height: 385, width: 490, columnCount: '2', columnGap: '18px' });

  // html-to-image copies each block's live `height`; a block split between
  // columns reports a fragmented value, and pinned it paints the leftover line
  // over the next block ("de Redes" drawn on top of "- Martes 15").
  assert.match(rules, /height:auto !important/);
  assert.match(rules, /block-size:auto !important/);
  assert.ok(!/^#notes :not/.test(rules.split('}')[0]), 'the pinned #notes height is untouched');
  assert.match(rules, /:not\(img\):not\(svg\):not\(video\):not\(canvas\)/, 'media keeps its height');
});

test('a single column keeps its own width and gets no column declarations', () => {
  const rules = notesExportRules({ height: 385, width: 240, columnCount: 'auto', columnGap: 'normal' });

  assert.ok(rules.startsWith('#notes{height:385px !important;flex:0 0 385px !important;width:240px !important}'));
  const box = rules.slice(0, rules.indexOf('}') + 1);
  assert.ok(!box.includes('column-count'), 'no column count to freeze');
  assert.ok(!box.includes('column-gap'), 'no column gap to freeze');
});

test('an unmeasured area emits no rules instead of a zero-height box', () => {
  assert.equal(notesExportRules({ height: 0, width: 0, columnCount: 'auto', columnGap: 'normal' }), '');
  assert.equal(notesExportRules({ height: Number.NaN, width: Number.NaN, columnCount: '2', columnGap: '18px' }), '');
});

test('the measured box reads the values the live notes area is laid out with', () => {
  const style = { columnCount: '2', columnGap: '18px' };
  const area = {
    getBoundingClientRect: () => ({ height: 385.4, width: 490.2 }),
    computedStyle: style,
  };

  const box = readNotesBox(area as unknown as HTMLElement, () => style);

  assert.deepEqual(box, { height: 385, width: 490, columnCount: '2', columnGap: '18px' });
});
