/**
 * App state: single source of truth.
 *
 * Every change is persisted twice: instantly to localStorage (fast cache) and,
 * a moment later, to the local server, which writes datos-calendario.json to
 * disk. On boot the newest of the two wins, so the calendar survives browser
 * privacy wipes, InPrivate windows and origin changes.
 */

import type { EventOverride } from './calendar';

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface CalendarEvent {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Title as HTML (supports bold / italic / underline). */
  title: string;
  /** Free text like "9:00". Optional. */
  time?: string;
  color: string;
  /** When true the event paints the whole cell (e.g. an all-day event). */
  fill?: boolean;
  /** When true the event renders with no background (just the text). */
  noBg?: boolean;
  /** Optional last day (YYYY-MM-DD): the event spans every day in between. */
  endDate?: string;
  /** Optional repetition from `date`: same weekday, same day of the month or yearly. */
  recurrence?: 'semanal' | 'mensual' | 'anual';
  /** Optional last date of the series (YYYY-MM-DD): occurrences stop after it. */
  recurrenceUntil?: string;
  /**
   * Weekdays a weekly series lands on, `isoWeekday` style (0 = Monday … 6 =
   * Sunday). Empty or missing keeps the old rule: the weekday of `date`.
   */
  recurrenceDays?: number[];
  /** Weeks between occurrences of a weekly series; 1 (or missing) = every week. */
  recurrenceInterval?: number;
  /**
   * Total occurrences of the series, counting the first one. Missing or < 1
   * means it repeats forever.
   */
  recurrenceCount?: number;
  /** Per-occurrence exceptions keyed by the occurrence's start day (YYYY-MM-DD). */
  overrides?: Record<string, EventOverride>;
}

export interface AppState {
  year: number;
  monthIndex: number;
  season: 'primavera' | 'verano' | 'otono' | 'invierno';
  /** UI theme; 'oscuro' flips the design tokens via body[data-theme]. */
  theme: 'claro' | 'oscuro';
  /** Current brush color; '' means no color selected. */
  brushColor: string;
  /** Legend categories: one fixed list shared by every month. */
  categories: Category[];
  events: CalendarEvent[];
  /** Rich HTML notes (bold/italic/underline) keyed by "YYYY-MM". */
  notesByMonth: Record<string, string>;
}

const STORAGE_KEY = 'editor-calendario-v1';
/** ISO timestamp of the last localStorage write, used to pick the newest copy. */
const SAVED_AT_KEY = 'editor-calendario-v1-savedAt';
const SERVER_STATE_URL = '/api/state';
/** Trailing debounce for server writes (typing notes fires per keystroke). */
const SERVER_PUSH_DEBOUNCE_MS = 250;

/** Palette shown in the toolbar brush, matching the prototype. */
export const BRUSH_COLORS = [
  '#d9c7a7',
  '#c4a484',
  '#a8b894',
  '#e8d49a',
  '#e8b4a0',
  '#8fb8b8',
] as const;

export function defaultState(): AppState {
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIndex: now.getMonth(),
    season: 'otono',
    theme: 'claro',
    brushColor: BRUSH_COLORS[0],
    categories: [],
    events: [],
    notesByMonth: {},
  };
}

/** True when `value` is a real calendar date in ISO YYYY-MM-DD form. */
function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const roundTrip = new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10);
  return roundTrip === value;
}

/** Colors are palette hex strings like `#a8b894` (3/4/6/8 hex digits). */
function isValidColor(value: unknown): value is string {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

const RECURRENCES = ['semanal', 'mensual', 'anual'] as const;

/** Return a well-shaped override from arbitrary stored data, or null when nothing valid remains. */
function sanitizeOverride(value: unknown): EventOverride | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Partial<EventOverride> & Record<string, unknown>;
  const clean: EventOverride = {};
  if (typeof raw.cancelled === 'boolean') clean.cancelled = raw.cancelled;
  if (typeof raw.fill === 'boolean') clean.fill = raw.fill;
  if (typeof raw.noBg === 'boolean') clean.noBg = raw.noBg;
  if (typeof raw.title === 'string' && raw.title !== '') clean.title = raw.title;
  if (typeof raw.time === 'string') clean.time = raw.time;
  if (isValidColor(raw.color)) clean.color = raw.color;
  if (isIsoDate(raw.endDate)) clean.endDate = raw.endDate;
  return Object.keys(clean).length > 0 ? clean : null;
}

/** Keep only well-shaped per-occurrence exceptions, keyed by a real ISO date. */
function sanitizeOverrides(raw: unknown): Record<string, EventOverride> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const overrides: Record<string, EventOverride> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isIsoDate(key)) continue;
    const override = sanitizeOverride(value);
    if (override) overrides[key] = override;
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

/**
 * Return a well-shaped CalendarEvent from arbitrary stored data, or null when
 * the event is unusable (broken title, date or color). Optional fields with a
 * wrong shape are dropped individually so one bad extra never discards a
 * good event.
 */
function sanitizeEvent(raw: unknown): CalendarEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ev = raw as Partial<CalendarEvent> & Record<string, unknown>;

  if (typeof ev.title !== 'string' || ev.title === '') return null;
  if (!isIsoDate(ev.date)) return null;
  if (!isValidColor(ev.color)) return null;

  const clean: CalendarEvent = {
    id: typeof ev.id === 'string' && ev.id !== '' ? ev.id : uid(),
    date: ev.date,
    title: ev.title,
    color: ev.color,
  };
  if (typeof ev.time === 'string' && ev.time !== '') clean.time = ev.time;
  if (ev.fill === true) clean.fill = true;
  if (ev.noBg === true) clean.noBg = true;
  if (isIsoDate(ev.endDate)) clean.endDate = ev.endDate;
  if (typeof ev.recurrence === 'string' && (RECURRENCES as readonly string[]).includes(ev.recurrence)) {
    clean.recurrence = ev.recurrence as (typeof RECURRENCES)[number];
  }
  if (isIsoDate(ev.recurrenceUntil)) clean.recurrenceUntil = ev.recurrenceUntil;
  if (Array.isArray(ev.recurrenceDays)) {
    const days = (ev.recurrenceDays as unknown[]).filter(
      (day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6,
    );
    if (days.length > 0) clean.recurrenceDays = days;
  }
  if (isPositiveInt(ev.recurrenceInterval)) clean.recurrenceInterval = ev.recurrenceInterval;
  if (isPositiveInt(ev.recurrenceCount)) clean.recurrenceCount = ev.recurrenceCount;
  const overrides = sanitizeOverrides(ev.overrides);
  if (overrides) clean.overrides = overrides;
  return clean;
}

/**
 * Merge any stored shape (including legacy formats) into a full AppState.
 * Damaged data never throws: invalid events are dropped, the rest survives.
 */
function normalizeState(parsed: Partial<AppState> & {
  notes?: unknown;
  categories?: unknown;
  categoriesByMonth?: unknown;
}): AppState {
  const base = defaultState();

  // Merge per-month legends (old format) into the single fixed list.
  const seenIds = new Set<string>();
  const categories: Category[] = [];
  const addCategories = (list: unknown): void => {
    if (!Array.isArray(list)) return;
    for (const cat of list as Category[]) {
      if (cat && typeof cat.id === 'string' && !seenIds.has(cat.id)) {
        seenIds.add(cat.id);
        categories.push(cat);
      }
    }
  };
  // Legacy global list first (oldest), then the per-month ones it replaced.
  addCategories(parsed.categories);
  if (parsed.categoriesByMonth && typeof parsed.categoriesByMonth === 'object' && !Array.isArray(parsed.categoriesByMonth)) {
    for (const value of Object.values(parsed.categoriesByMonth as Record<string, unknown>)) {
      addCategories(value);
    }
  }
  addCategories((parsed as AppState).categories);

  const notesByMonth: Record<string, string> =
    parsed.notesByMonth && typeof parsed.notesByMonth === 'object' && !Array.isArray(parsed.notesByMonth)
      ? { ...(parsed.notesByMonth as Record<string, string>) }
      : {};

  const now = new Date();
  const legacyKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Migrate legacy single-notes string into the month it is viewed in.
  if (typeof parsed.notes === 'string' && parsed.notes !== '') {
    notesByMonth[legacyKey] ??= parsed.notes;
  }

  const merged = {
    ...base,
    ...parsed,
    categories,
    events: Array.isArray(parsed.events)
      ? parsed.events.map(sanitizeEvent).filter((event): event is CalendarEvent => event !== null)
      : [],
    notesByMonth,
    brushColor: typeof parsed.brushColor === 'string' ? parsed.brushColor : base.brushColor,
    theme: parsed.theme === 'oscuro' ? 'oscuro' : 'claro',
  } as AppState & { notes?: unknown; categoriesByMonth?: unknown; showHolidays?: unknown };
  delete merged.notes;
  delete merged.categoriesByMonth;
  // Left over from the discarded preloaded-holidays feature.
  delete merged.showHolidays;
  return merged;
}

/** Synchronous fallback: whatever localStorage holds (or the default state). */
export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

/** Disk copy served by server.mjs, or null when unreachable/absent. */
export async function fetchServerState(): Promise<{ savedAt: string; state: AppState } | null> {
  try {
    const res = await fetch(SERVER_STATE_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (data && typeof data === 'object' && 'state' in data && typeof (data as { state: unknown }).state === 'object' && (data as { state: unknown }).state !== null) {
      const envelope = data as { savedAt?: unknown; state: Parameters<typeof normalizeState>[0] };
      return {
        savedAt: typeof envelope.savedAt === 'string' ? envelope.savedAt : '',
        state: normalizeState(envelope.state),
      };
    }
    // Legacy: a raw state object stored directly, without the envelope.
    return { savedAt: '', state: normalizeState(data as Parameters<typeof normalizeState>[0]) };
  } catch {
    return null;
  }
}

/** Read one localStorage entry, or null when storage is blocked (private mode). */
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Boot-time load: use whichever copy is newest, disk or localStorage.
 * When localStorage wins, the disk copy is healed immediately so a later
 * browser wipe cannot resurrect a stale file.
 */
export async function loadStateSmart(): Promise<AppState> {
  const server = await fetchServerState();
  const rawLocal = readStorage(STORAGE_KEY);
  const localSavedAt = readStorage(SAVED_AT_KEY) ?? '';

  if (!server) return loadState();
  if (rawLocal === null || server.savedAt >= localSavedAt) return server.state;

  // localStorage is newer: keep it and push it to disk right away.
  const state = loadState();
  void pushToServer(JSON.stringify(state), localSavedAt);
  return state;
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let lastPushedJson = '';

/** What the save is doing right now; the UI renders «Guardado» / «No se pudo guardar». */
export type SaveStatus = 'guardando' | 'guardado' | 'error';

const statusListeners = new Set<(status: SaveStatus) => void>();

/** Subscribe to save progress. Returns the unsubscribe function. */
export function onSaveStatus(cb: (status: SaveStatus) => void): () => void {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

function notifySaveStatus(status: SaveStatus): void {
  for (const cb of [...statusListeners]) {
    try {
      cb(status);
    } catch {
      // A broken listener must never stop the save itself.
    }
  }
}

/** A failed PUT is retried this many times (bounded, with a small backoff). */
const MAX_PUSH_ATTEMPTS = 3;
const PUSH_RETRY_BACKOFF_MS = 400;

let inFlightPush: Promise<void> = Promise.resolve();

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function pushToServer(json: string, savedAt: string): Promise<void> {
  if (json === lastPushedJson) return Promise.resolve();
  lastPushedJson = json;
  const attempt = async (): Promise<void> => {
    for (let tries = 1; tries <= MAX_PUSH_ATTEMPTS; tries++) {
      try {
        const res = await fetch(SERVER_STATE_URL, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          // Re-parse so the file always holds a well-formed { savedAt, state }.
          body: JSON.stringify({ savedAt, state: JSON.parse(json) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        notifySaveStatus('guardado');
        return;
      } catch {
        if (tries === MAX_PUSH_ATTEMPTS) {
          // Server down or dev mode without the API: forget this copy so a
          // later save retries, and let the UI show «No se pudo guardar».
          lastPushedJson = '';
          notifySaveStatus('error');
          return;
        }
        await delay(PUSH_RETRY_BACKOFF_MS * tries);
      }
    }
  };
  inFlightPush = attempt();
  return inFlightPush;
}

let pendingPush: { json: string; savedAt: string } | null = null;

function scheduleServerPush(json: string, savedAt: string): void {
  if (json === lastPushedJson) return;
  pendingPush = { json, savedAt };
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pendingPush = null;
    void pushToServer(json, savedAt);
  }, SERVER_PUSH_DEBOUNCE_MS);
}

/**
 * Send any pending debounced save right now (used when the tab is being
 * closed or hidden) and wait for the in-flight push to settle.
 */
export async function flushPendingSave(): Promise<void> {
  clearTimeout(pushTimer);
  const pending = pendingPush;
  pendingPush = null;
  if (pending) void pushToServer(pending.json, pending.savedAt);
  await inFlightPush;
}

/** Persist a change: instantly to localStorage, shortly after to disk. */
export function saveState(state: AppState): void {
  const json = JSON.stringify(state);
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, json);
    localStorage.setItem(SAVED_AT_KEY, savedAt);
  } catch {
    // Private mode / quota: the server push below becomes the only copy.
  }
  notifySaveStatus('guardando');
  scheduleServerPush(json, savedAt);
}

// A change may still be pending when the tab goes away: send it before the
// page is discarded instead of losing it to the debounce.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const flushNow = (): void => {
    void flushPendingSave();
  };
  window.addEventListener('pagehide', flushNow);
  window.addEventListener('beforeunload', flushNow);
}

/** Stable-enough unique id for events and categories. */
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
