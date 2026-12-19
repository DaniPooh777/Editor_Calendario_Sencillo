/**
 * Regression tests for the drag & drop move helpers (S21).
 *
 * Pins the rules a dragged event obeys: moving the whole series carries every
 * date the series owns (anchor, end, until, weekdays, exception keys), a
 * one-off event keeps its length, and moving a single occurrence shifts the
 * block from the occurrence's own start — never from whichever day of the
 * block was grabbed.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDaysISO, daysBetweenISO, moveWholeSpan, movedOccurrenceRange, occurrenceStartFor } from '../src/calendar.ts';

test('moving a whole series shifts anchor, end, until, weekdays and overrides', () => {
  const span = {
    date: '2026-03-04',
    endDate: '2026-03-06',
    recurrence: 'semanal' as const,
    recurrenceDays: [2, 4],
    recurrenceUntil: '2026-03-25',
    overrides: { '2026-03-18': { title: 'Cambio' } },
  };
  moveWholeSpan(span, 7);
  assert.equal(span.date, '2026-03-11');
  assert.equal(span.endDate, '2026-03-13');
  assert.equal(span.recurrenceUntil, '2026-04-01');
  assert.deepEqual(span.recurrenceDays, [2, 4]);
  assert.deepEqual(Object.keys(span.overrides), ['2026-03-25']);
});

test('a series with an until date keeps its occurrences after the whole series moves', () => {
  const span = { date: '2026-03-04', recurrence: 'semanal' as const, recurrenceUntil: '2026-03-25' };
  moveWholeSpan(span, 7);
  // The last occurrence moved a week forward with the series instead of being cut off.
  assert.equal(occurrenceStartFor(span, '2026-04-01'), '2026-04-01');
  // And the series no longer starts on its old anchor day.
  assert.equal(occurrenceStartFor(span, '2026-03-04'), null);
});

test('a one-off event moves whole: date and endDate shift by the delta', () => {
  const span = { date: '2026-03-10', endDate: '2026-03-12' };
  moveWholeSpan(span, 7);
  assert.equal(span.date, '2026-03-17');
  assert.equal(span.endDate, '2026-03-19');
  assert.equal('recurrenceUntil' in span, false);
});

test('moving one occurrence from a middle day keeps the whole block length', () => {
  // Occurrence 10–12 March, grabbed on the 11th and dropped on the 20th (delta 9).
  const moved = movedOccurrenceRange('2026-03-10', '2026-03-12', 9);
  assert.deepEqual(moved, { date: '2026-03-19', endDate: '2026-03-21' });
});

test('moving a single-day occurrence lands on the drop day', () => {
  assert.deepEqual(movedOccurrenceRange('2026-03-10', undefined, 9), {
    date: '2026-03-19',
    endDate: undefined,
  });
});

test('a weekly series with picked days and until keeps its dates under negative and positive deltas', () => {
  for (const delta of [-4, 3, 7]) {
    const span = { date: '2026-03-08', recurrence: 'semanal' as const, recurrenceDays: [2, 6], recurrenceUntil: '2026-04-12' };
    moveWholeSpan(span, delta);
    assert.equal(span.recurrenceUntil, addDaysISO('2026-04-12', delta));
    assert.equal(occurrenceStartFor(span, addDaysISO('2026-03-08', delta)), addDaysISO('2026-03-08', delta));
    assert.equal(occurrenceStartFor(span, addDaysISO('2026-04-12', delta)), addDaysISO('2026-04-12', delta));
  }
});

test('a continuation-day occurrence move shifts from its own start for negative deltas too', () => {
  const delta = daysBetweenISO('2026-03-12', '2026-03-01');
  assert.deepEqual(movedOccurrenceRange('2026-03-11', '2026-03-13', delta), {
    date: '2026-02-28',
    endDate: '2026-03-02',
  });
});

test('a one-off drag with a negative delta keeps its length', () => {
  const span = { date: '2026-03-10', endDate: '2026-03-12' };
  moveWholeSpan(span, -10);
  assert.equal(span.date, '2026-02-28');
  assert.equal(span.endDate, '2026-03-02');
});
