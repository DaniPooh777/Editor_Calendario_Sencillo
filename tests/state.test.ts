/**
 * Regression tests for the state migrations in src/state.ts.
 *
 * normalizeState() is private on purpose, so these drive it through the public
 * loadState() with a minimal localStorage. What they protect is user data: a
 * wrong migration here does not throw, it quietly drops events or legends.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRUSH_COLORS,
  defaultState,
  flushPendingSave,
  loadState,
  loadStateSmart,
  onSaveStatus,
  saveState,
} from '../src/state.ts';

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

function loadRaw(raw: string | null) {
  for (const key of Object.keys(store)) delete store[key];
  if (raw !== null) store[STORAGE_KEY] = raw;
  return loadState();
}

function loadJson(value: unknown) {
  return loadRaw(JSON.stringify(value));
}

/** "YYYY-MM" of the month the app is booting in. */
function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

type MinimalStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
  clear?: () => void;
};

/** Swap the global localStorage mock for one with custom behavior. */
function installStorage(storage: MinimalStorage): void {
  (globalThis as unknown as { localStorage: unknown }).localStorage = storage;
}

/** Restore the plain in-memory store used by the migration tests above. */
function restorePlainStorage(): void {
  installStorage({
    getItem: (key) => (Object.hasOwn(store, key) ? store[key] : null),
    setItem: (key, value) => {
      store[key] = String(value);
    },
    removeItem: (key) => {
      delete store[key];
    },
    clear: () => {
      for (const k of Object.keys(store)) delete store[k];
    },
  });
}

/** Temporarily replace fetch, restoring the original afterwards. */
async function withFetch(impl: typeof fetch, run: () => Promise<void>): Promise<void> {
  const original = globalThis.fetch;
  (globalThis as unknown as { fetch: typeof fetch }).fetch = impl;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

/** Every field the sanitizer may keep, all of them valid. */
const completeEvent = {
  id: 'e1',
  date: '2026-03-02',
  title: 'Clase',
  color: '#a8b894',
  time: '9:00',
  fill: true,
  noBg: true,
  endDate: '2026-03-05',
  recurrence: 'semanal',
  recurrenceUntil: '2026-06-30',
  recurrenceDays: [0, 3, 6],
  recurrenceInterval: 2,
  recurrenceCount: 4,
};

test('a legacy notes string lands in the month the app boots in', () => {
  const state = loadJson({ notes: 'Repasar apuntes' });
  assert.equal(state.notesByMonth[currentMonthKey()], 'Repasar apuntes');
  assert.equal(Object.keys(state.notesByMonth).length, 1);
});

test('legacy notes never overwrite notes stored for that month', () => {
  const key = currentMonthKey();
  const state = loadJson({ notes: 'viejo', notesByMonth: { [key]: 'nuevo' } });
  assert.equal(state.notesByMonth[key], 'nuevo');
});

test('an empty legacy notes string is not migrated', () => {
  const state = loadJson({ notes: '' });
  assert.equal(Object.keys(state.notesByMonth).length, 0);
});

test('per-month legends merge into the single fixed list', () => {
  // The global list is the oldest format, so it comes first; then each month's
  // own legend, in the order the months were stored.
  const state = loadJson({
    categories: [{ id: 'g', name: 'Global', color: '#000000' }],
    categoriesByMonth: {
      '2026-01': [{ id: 'a', name: 'Enero', color: '#111111' }],
      '2026-02': [
        { id: 'b', name: 'Febrero', color: '#222222' },
        { id: 'g', name: 'Global otra vez', color: '#000000' },
      ],
    },
  });
  assert.deepEqual(state.categories.map((cat) => cat.id), ['g', 'a', 'b']);
});

test('a lone legend id is listed once even when months repeat it', () => {
  const state = loadJson({
    categoriesByMonth: {
      '2026-01': [{ id: 'same', name: 'Uno', color: '#111111' }],
      '2026-02': [{ id: 'same', name: 'Dos', color: '#222222' }],
    },
  });
  assert.equal(state.categories.length, 1);
  assert.equal(state.categories[0].name, 'Uno');
});

test('discarded and migrated keys are gone from a loaded state', () => {
  const state = loadJson({
    notes: 'algo',
    showHolidays: true,
    categoriesByMonth: { '2026-01': [] },
  }) as Record<string, unknown>;
  assert.ok(!('notes' in state));
  assert.ok(!('categoriesByMonth' in state));
  assert.ok(!('showHolidays' in state));
});

test('only the oscuro theme survives as dark', () => {
  assert.equal(loadJson({ theme: 'oscuro' }).theme, 'oscuro');
  assert.equal(loadJson({ theme: 'claro' }).theme, 'claro');
  assert.equal(loadJson({ theme: 'dark' }).theme, 'claro');
  assert.equal(loadJson({}).theme, 'claro');
});

test('an empty brush color survives while a non-string does not', () => {
  // '' means "no colour selected": the brush must stay empty, not reset.
  assert.equal(loadJson({ brushColor: '' }).brushColor, '');
  assert.equal(loadJson({ brushColor: 42 }).brushColor, BRUSH_COLORS[0]);
  assert.equal(loadJson({}).brushColor, BRUSH_COLORS[0]);
});

test('a non-array events field becomes an empty list', () => {
  assert.deepEqual(loadJson({ events: null }).events, []);
  assert.deepEqual(loadJson({ events: { a: 1 } }).events, []);
  assert.equal(loadJson({ events: [{ id: 'e1', date: '2026-03-02', title: 'Hola', color: '#000' }] }).events.length, 1);
});

// --- S7: damaged events are dropped, good ones keep every field. ------------

test('a complete valid event keeps every field, including the new ones', () => {
  const state = loadJson({ events: [completeEvent] });
  assert.deepEqual(state.events, [completeEvent]);
  assert.equal(state.events[0].recurrence, 'semanal');
  assert.equal(state.events[0].recurrenceUntil, '2026-06-30');
});

test('invalid events are dropped without throwing', () => {
  const bad = [
    null,
    42,
    'evento',
    {},
    { title: 'Sin fecha', color: '#fff' },
    { date: '2026-03-02', title: 'Sin color' },
    { date: '2026-03-02', title: '', color: '#fff' },
    { date: '2026-03-02', title: 7, color: '#fff' },
    { date: '2026-3-2', title: 'Fecha corta', color: '#fff' },
    { date: '2026-02-30', title: 'Fecha imposible', color: '#fff' },
    { date: '2026-03-02', title: 'Color raro', color: 'rojo' },
  ];
  assert.deepEqual(loadJson({ events: bad }).events, []);
});

test('optional fields with a wrong shape are dropped but the event survives', () => {
  const state = loadJson({
    events: [
      {
        id: 'e2',
        date: '2026-03-02',
        title: 'Clase',
        color: '#ffffff',
        time: 42,
        endDate: 'no',
        recurrence: 'DIARIA',
        recurrenceUntil: 'mañana',
        recurrenceDays: '0-6',
        recurrenceInterval: 1.5,
        recurrenceCount: 0,
        fill: 'sí',
        noBg: 1,
        recurrenceDays: [7],
      },
    ],
  });
  assert.deepEqual(state.events, [{ id: 'e2', date: '2026-03-02', title: 'Clase', color: '#ffffff' }]);
});

test('recurrenceDays keeps only valid weekdays and empty results are dropped', () => {
  const state = loadJson({
    events: [
      { id: 'a', date: '2026-03-02', title: 'A', color: '#fff', recurrence: 'semanal', recurrenceDays: [0, 1.5, 6, 'x', 3] },
      { id: 'b', date: '2026-03-02', title: 'B', color: '#fff', recurrenceDays: [9] },
    ],
  });
  assert.deepEqual(state.events[0].recurrenceDays, [0, 6, 3]);
  assert.equal(state.events[1].recurrenceDays, undefined);
});

test('a stored month and year survive normalization', () => {
  const state = loadJson({ year: 2024, monthIndex: 2 });
  assert.equal(state.year, 2024);
  assert.equal(state.monthIndex, 2);
});

test('unreadable or absent storage falls back to the default state', () => {
  for (const state of [loadRaw('{esto no es json'), loadRaw('null'), loadRaw(null)]) {
    assert.deepEqual(state.events, []);
    assert.deepEqual(state.categories, []);
    assert.deepEqual(state.notesByMonth, {});
    assert.equal(state.theme, 'claro');
    assert.equal(state.season, 'otono');
  }
});

// --- S6: a blocked storage (private window) must never break the boot. ------

test('a localStorage whose getItem throws falls back to the default state', () => {
  installStorage({
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  });
  try {
    const state = loadState();
    assert.deepEqual(state.events, []);
    assert.deepEqual(state.categories, []);
    assert.equal(state.theme, 'claro');
  } finally {
    restorePlainStorage();
  }
});

test('a blocked storage falls back to the server state on boot', async () => {
  installStorage({
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  });
  try {
    await withFetch(
      (async () => ({
        ok: true,
        json: async () => ({ savedAt: '2026-01-01T00:00:00.000Z', state: { year: 2027, monthIndex: 4 } }),
      })) as typeof fetch,
      async () => {
        const state = await loadStateSmart();
        assert.equal(state.year, 2027);
        assert.equal(state.monthIndex, 4);
        assert.deepEqual(state.events, []);
      },
    );
  } finally {
    restorePlainStorage();
  }
});

// --- S4: save status, flush and retry (transport side). ---------------------

test('saveState survives a blocked storage, flushes and reports guardado', async () => {
  const statuses: string[] = [];
  const off = onSaveStatus((status) => statuses.push(status));
  installStorage({
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  });
  try {
    await withFetch((async () => ({ ok: true })) as typeof fetch, async () => {
      const state = { ...defaultState(), events: [{ id: 'e1', date: '2026-03-02', title: 'Hola', color: '#000000' }] };
      saveState(state);
      await flushPendingSave();
    });
    assert.deepEqual(statuses, ['guardando', 'guardado']);
  } finally {
    off();
    restorePlainStorage();
  }
});

test('a failed server push is retried a bounded number of times and reports error', async () => {
  const statuses: string[] = [];
  const off = onSaveStatus((status) => statuses.push(status));
  let attempts = 0;
  try {
    await withFetch(
      (async () => {
        attempts++;
        throw new Error('server down');
      }) as typeof fetch,
      async () => {
        saveState(defaultState());
        await flushPendingSave();
      },
    );
    assert.equal(attempts, 3);
    assert.deepEqual(statuses, ['guardando', 'error']);
  } finally {
    off();
  }
});
