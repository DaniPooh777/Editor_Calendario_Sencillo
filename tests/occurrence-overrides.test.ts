/**
 * Tests for S8 (T3): per-occurrence overrides stored on an event series.
 *
 * Pure logic only — the dialog and the rendering that consume these overrides
 * are T5. resolveOccurrence() is the resolver the renderer will call per day;
 * normalizeState() must keep well-shaped overrides in the saved file.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occurrenceStartFor, resolveOccurrence } from '../src/calendar.ts';
import { loadState } from '../src/state.ts';

const STORAGE_KEY = 'editor-calendario-v1';

/** Minimal localStorage so loadState() can run outside a browser. */
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (key: string): string | null => (Object.hasOwn(store, key) ? store[key] : null),
  setItem: (key: string, value: string): void => {
    store[key] = String(value);
  },
  removeItem: (key: string): void => {
    delete store[key];
  },
  clear: (): void => {
    for (const key of Object.keys(store)) delete store[key];
  },
};

function loadJson(value: unknown) {
  for (const key of Object.keys(store)) delete store[key];
  store[STORAGE_KEY] = JSON.stringify(value);
  return loadState();
}

/** Weekly Monday series anchored on 2026-03-02 (a Monday), one day each. */
const weeklySpan = {
  date: '2026-03-02',
  title: 'Clase',
  time: '9:00',
  color: '#a8b894',
  recurrence: 'semanal' as const,
};

// --- Rule 1: an override changes only its occurrence. ------------------------

test('an override changes only its occurrence; another week keeps the original', () => {
  const span = {
    ...weeklySpan,
    overrides: { '2026-03-09': { title: 'Cambio', time: '10:30', color: '#e8b4a0', fill: true } },
  };

  // The overridden week resolves with the override fields applied.
  const overridden = resolveOccurrence(span, '2026-03-09');
  assert.ok(overridden);
  assert.equal(overridden.start, '2026-03-09');
  assert.equal(overridden.span.title, 'Cambio');
  assert.equal(overridden.span.time, '10:30');
  assert.equal(overridden.span.color, '#e8b4a0');
  assert.equal(overridden.span.fill, true);

  // Every other occurrence keeps the series' own fields.
  const nextWeek = resolveOccurrence(span, '2026-03-16');
  assert.ok(nextWeek);
  assert.equal(nextWeek.start, '2026-03-16');
  assert.equal(nextWeek.span.title, 'Clase');
  assert.equal(nextWeek.span.time, '9:00');
  assert.equal(nextWeek.span.color, '#a8b894');
  assert.equal(nextWeek.span.fill, undefined);

  // The anchor week is untouched too.
  const anchor = resolveOccurrence(span, '2026-03-02');
  assert.ok(anchor);
  assert.equal(anchor.span.title, 'Clase');
});

// --- Rule 2: cancelled hides only that date. ---------------------------------

test('a cancelled override hides only that date', () => {
  const span = {
    ...weeklySpan,
    overrides: { '2026-03-09': { cancelled: true } },
  };

  assert.equal(resolveOccurrence(span, '2026-03-09'), null);
  assert.equal(occurrenceStartFor(span, '2026-03-09'), '2026-03-09'); // start still exists
  const nextWeek = resolveOccurrence(span, '2026-03-16');
  assert.ok(nextWeek);
  assert.equal(nextWeek.start, '2026-03-16');
  assert.equal(nextWeek.span.title, 'Clase');
});

// --- Rule 3: an overridden endDate extends/shrinks only that occurrence. -----

test('an overridden endDate extends only that occurrence', () => {
  const span = {
    ...weeklySpan,
    overrides: { '2026-03-09': { endDate: '2026-03-11' } },
  };

  // The three days of the extended occurrence all resolve to the same start.
  for (const iso of ['2026-03-09', '2026-03-10', '2026-03-11']) {
    const resolved = resolveOccurrence(span, iso);
    assert.ok(resolved, `expected ${iso} to be covered`);
    assert.equal(resolved.start, '2026-03-09');
    assert.equal(resolved.span.endDate, '2026-03-11');
    assert.equal(resolved.span.title, 'Clase');
  }
  // The next week is a plain one-day occurrence again.
  const nextWeek = resolveOccurrence(span, '2026-03-16');
  assert.ok(nextWeek);
  assert.equal(nextWeek.start, '2026-03-16');
  assert.equal(nextWeek.span.endDate, undefined);
});

test('an overridden endDate shrinks only that occurrence', () => {
  const span = {
    date: '2026-03-02',
    title: 'Viaje',
    endDate: '2026-03-06', // five days
    overrides: { '2026-03-02': { endDate: '2026-03-03' } },
  };

  // Within the shrunk range the override is visible.
  const day1 = resolveOccurrence(span, '2026-03-02');
  assert.ok(day1);
  assert.equal(day1.start, '2026-03-02');
  assert.equal(day1.span.endDate, '2026-03-03');
  const day2 = resolveOccurrence(span, '2026-03-03');
  assert.ok(day2);
  assert.equal(day2.start, '2026-03-02');
  assert.equal(day2.span.endDate, '2026-03-03');
  // Days the base span used to cover are gone for this occurrence.
  assert.equal(resolveOccurrence(span, '2026-03-05'), null);
  assert.equal(resolveOccurrence(span, '2026-03-06'), null);
});

// --- Rule 4: resolveOccurrence never mutates the input. ----------------------

test('resolveOccurrence never mutates the input span', () => {
  const span = Object.freeze({
    ...weeklySpan,
    endDate: undefined,
    overrides: Object.freeze({
      '2026-03-09': Object.freeze({ title: 'Cambio', endDate: '2026-03-11', fill: true }),
    }),
  });
  const before = JSON.parse(JSON.stringify(span));

  resolveOccurrence(span, '2026-03-09');
  resolveOccurrence(span, '2026-03-10');
  resolveOccurrence(span, '2026-03-11');
  resolveOccurrence(span, '2026-03-16');

  assert.deepEqual(JSON.parse(JSON.stringify(span)), before);

  // And the returned copy is a different object with the override applied.
  const resolved = resolveOccurrence(span, '2026-03-09');
  assert.ok(resolved);
  assert.notEqual(resolved.span, span);
  assert.equal(resolved.span.title, 'Cambio');
  assert.equal(span.title, 'Clase');
});

// --- Rule 5: normalizeState keeps valid overrides and drops invalid ones. ----

test('normalizeState keeps valid overrides and drops invalid ones', () => {
  const state = loadJson({
    events: [
      {
        id: 'e1',
        date: '2026-03-02',
        title: 'Clase',
        color: '#a8b894',
        recurrence: 'semanal',
        overrides: {
          '2026-03-09': { cancelled: true }, // kept
          '2026-03-16': { title: 'Cambio', time: '10:00', color: '#e8b4a0', fill: true, noBg: false, endDate: '2026-03-17' }, // kept
          '2026-03-23': { fill: 'sí', noBg: 1 }, // wrong shapes -> entry emptied and dropped
          '2026-3-30': { title: 'Fecha corta' }, // invalid key -> dropped
          '2026-02-30': { title: 'Fecha imposible' }, // impossible date key -> dropped
          'no una fecha': { title: 'Sin fecha' }, // invalid key -> dropped
          42: { title: 'Clave numérica' }, // invalid key -> dropped
          '2026-03-30': { title: 7, cancelled: 'sí', color: 'rojo' }, // all values wrong -> dropped
        },
      },
    ],
  });

  const event = state.events[0];
  assert.ok(event);
  const overrides = (event as { overrides?: Record<string, unknown> }).overrides;
  assert.ok(overrides, 'valid overrides must survive');
  assert.deepEqual(Object.keys(overrides).sort(), ['2026-03-09', '2026-03-16']);
  assert.deepEqual(overrides['2026-03-09'], { cancelled: true });
  assert.deepEqual(overrides['2026-03-16'], {
    title: 'Cambio',
    time: '10:00',
    color: '#e8b4a0',
    fill: true,
    noBg: false,
    endDate: '2026-03-17',
  });
});

test('an event with no overrides or only empty/invalid ones carries no overrides field', () => {
  const state = loadJson({
    events: [
      { id: 'a', date: '2026-03-02', title: 'A', color: '#fff' },
      { id: 'b', date: '2026-03-02', title: 'B', color: '#fff', overrides: {} },
      { id: 'c', date: '2026-03-02', title: 'C', color: '#fff', overrides: { '2026-03-09': { title: 7 } } },
      { id: 'd', date: '2026-03-02', title: 'D', color: '#fff', overrides: 'roto' },
    ],
  });
  assert.deepEqual(
    state.events.map((event) => 'overrides' in event),
    [false, false, false, false],
  );
});

// --- Rule 6: an event without overrides behaves exactly as before. -----------

test('an event without overrides behaves exactly as before', () => {
  const span = {
    date: '2026-03-02',
    title: 'Clase',
    recurrence: 'semanal' as const,
    recurrenceCount: 2,
  };

  // occurrenceStartFor keeps its own rules (repeat count included).
  assert.equal(occurrenceStartFor(span, '2026-03-02'), '2026-03-02');
  assert.equal(occurrenceStartFor(span, '2026-03-09'), '2026-03-09');
  assert.equal(occurrenceStartFor(span, '2026-03-16'), null); // beyond the count
  assert.equal(occurrenceStartFor(span, '2026-03-10'), null); // not a Monday start

  // resolveOccurrence agrees with occurrenceStartFor and copies the span.
  for (const iso of ['2026-03-02', '2026-03-09', '2026-03-10', '2026-03-16']) {
    const resolved = resolveOccurrence(span, iso);
    const start = occurrenceStartFor(span, iso);
    assert.equal(resolved === null, start === null, `${iso}`);
    if (resolved && start) {
      assert.equal(resolved.start, start);
      assert.equal(resolved.span.date, start);
      assert.equal(resolved.span.title, 'Clase');
      assert.equal(resolved.span.recurrence, 'semanal');
      assert.equal(resolved.span.recurrenceCount, 2);
    }
  }
});

test('a resolved later occurrence shifts the base endDate with it', () => {
  const span = {
    date: '2026-03-02',
    endDate: '2026-03-04',
    recurrence: 'semanal' as const,
    overrides: { '2026-03-09': { title: 'X' } },
  };
  // Occurrence of the 9th, second day, renamed by the override.
  const withOverride = resolveOccurrence(span, '2026-03-10');
  assert.ok(withOverride);
  assert.equal(withOverride.start, '2026-03-09');
  assert.equal(withOverride.span.date, '2026-03-09');
  assert.equal(withOverride.span.endDate, '2026-03-11');
  assert.ok(withOverride.span.endDate! >= withOverride.span.date);

  // Same shift without any override on that occurrence.
  const plain = resolveOccurrence({ date: '2026-03-02', endDate: '2026-03-04', recurrence: 'semanal' }, '2026-03-10');
  assert.ok(plain);
  assert.equal(plain.span.date, '2026-03-09');
  assert.equal(plain.span.endDate, '2026-03-11');
  assert.equal(span.date, '2026-03-02');
  assert.equal(span.endDate, '2026-03-04');
});
