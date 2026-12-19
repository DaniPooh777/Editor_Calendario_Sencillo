/** Pure calendar date logic. No DOM, no state. */

export interface DayCell {
  /** Local date for this cell. */
  date: Date;
  /** Day of month number. */
  day: number;
  /** True when the cell belongs to the displayed month. */
  inMonth: boolean;
  /** Stable key YYYY-MM-DD (local time, no timezone shifts). */
  iso: string;
}

export const MONTHS_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
] as const;

export const WEEKDAYS_ES = [
  'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo',
] as const;

/** Format a Date as local YYYY-MM-DD (never via toISOString). */
export function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Stable key for a month, e.g. "2026-11". Used to scope notes per month. */
export function monthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

/** Local Date from a YYYY-MM-DD key (never via UTC parsing). */
function parseISO(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Shift an ISO key by whole days. */
export function addDaysISO(iso: string, days: number): string {
  const date = parseISO(iso);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetweenISO(from: string, to: string): number {
  // Midnight to midnight; Math.round absorbs DST days of 23/25 hours.
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000);
}

/** Monday-based weekday of an ISO key: 0 = Monday … 6 = Sunday. */
export function isoWeekday(iso: string): number {
  return (parseISO(iso).getDay() + 6) % 7;
}

/**
 * Map a legacy free-text time ("9:00", "9.00 am", "21:30") to the "HH:MM"
 * value that <input type="time"> accepts. Returns '' when it cannot be mapped.
 */
export function toTimeInputValue(raw: string | undefined): string {
  if (!raw) return '';
  const match = raw.trim().match(/^(\d{1,2})(?:[:.,](\d{1,2}))?\s*([ap])?\.?\s*m?\.?$/i);
  if (!match) return '';
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? '0');
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) {
    if (hours < 1 || hours > 12) return '';
    hours = hours % 12;
    if (meridiem === 'p') hours += 12;
  }
  if (hours > 23 || minutes > 59) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Minimal event shape needed to expand multi-day and recurring events. */
export interface EventSpan {
  date: string;
  /** Display fields, kept optional so a per-occurrence override can replace them. */
  title?: string;
  time?: string;
  color?: string;
  fill?: boolean;
  noBg?: boolean;
  endDate?: string;
  recurrence?: 'semanal' | 'mensual' | 'anual';
  /** Weekdays a weekly series lands on, 0 = Monday … 6 = Sunday. */
  recurrenceDays?: number[];
  /** Weeks between weekly occurrences; 1 or missing = every week. */
  recurrenceInterval?: number;
  /**
   * How many occurrences the series has in total, counting the first one.
   * Missing or < 1 means unlimited.
   */
  recurrenceCount?: number;
  /**
   * Inclusive end date of the series: an occurrence that starts after this
   * day does not exist. A run that starts on or before it plays out whole.
   */
  recurrenceUntil?: string;
  /**
   * Per-occurrence exceptions, keyed by the occurrence's own start day
   * (YYYY-MM-DD, the day occurrenceStartFor returns for it).
   */
  overrides?: Record<string, EventOverride>;
}

/** One occurrence's exception: fields that replace the series' own on that day. */
export interface EventOverride {
  /** The occurrence does not exist at all. */
  cancelled?: boolean;
  title?: string;
  time?: string;
  color?: string;
  fill?: boolean;
  noBg?: boolean;
  /** Replacement last day (YYYY-MM-DD) for this occurrence only. */
  endDate?: string;
}

/** Monday of the week that contains `iso` (0 = Monday weeks). */
function mondayOf(iso: string): string {
  return addDaysISO(iso, -isoWeekday(iso));
}

/** Weekdays a weekly series lands on, ascending, `isoWeekday` style. */
function weeklyDays(span: EventSpan): number[] {
  const picked = span.recurrenceDays;
  if (!picked || picked.length === 0) return [isoWeekday(span.date)];
  return [...picked].sort((a, b) => a - b);
}

/** Does `iso` start a weekly occurrence (weekday pick + week interval)? */
function isWeeklyOccurrence(span: EventSpan, iso: string): boolean {
  if (!weeklyDays(span).includes(isoWeekday(iso))) return false;
  const interval = Math.max(1, Math.floor(span.recurrenceInterval ?? 1));
  if (interval === 1) return true;
  // Every N weeks: count Monday-based weeks from the series' first week.
  const weeks = daysBetweenISO(mondayOf(span.date), mondayOf(iso)) / 7;
  return weeks >= 0 && weeks % interval === 0;
}

/** Does `iso` start an occurrence of the event (respecting recurrence)? */
function isOccurrenceStart(span: EventSpan, iso: string): boolean {
  if (!span.recurrence) return iso === span.date;
  if (span.recurrence === 'semanal') return isWeeklyOccurrence(span, iso);
  if (span.recurrence === 'anual') return iso.slice(4) === span.date.slice(4); // same month and day
  return iso.slice(8) === span.date.slice(8); // mensual: same day of the month
}

/**
 * Start day of the occurrence that covers `iso`, or null when the event does
 * not reach that day. A covering occurrence can only start within the event's
 * own run length, so the lookback is bounded by the duration — not by the
 * repeat period — and a recurring range is drawn complete on every day it
 * covers, however long it runs.
 */
function occurrenceStartRaw(span: EventSpan, iso: string): string | null {
  const duration = span.endDate && span.endDate > span.date ? daysBetweenISO(span.date, span.endDate) : 0;
  if (!span.recurrence) {
    return iso >= span.date && iso <= addDaysISO(span.date, duration) ? span.date : null;
  }
  for (let back = 0; back <= duration; back++) {
    const start = addDaysISO(iso, -back);
    if (start < span.date) return null; // the earliest start of the series stays span.date
    if (isOccurrenceStart(span, start)) return start;
  }
  return null;
}

/** Hard cap on occurrences, or 0 when the series has no limit. */
export function recurrenceLimit(span: EventSpan): number {
  if (!span.recurrence) return 0;
  const count = Math.floor(span.recurrenceCount ?? 0);
  return count >= 1 ? Math.min(999, count) : 0;
}

/**
 * 1-based position of `startIso` inside its series. Used for the repeat count
 * and for truncating a series when one of its occurrences is deleted.
 */
export function occurrenceIndex(span: EventSpan, startIso: string): number {
  if (!span.recurrence) return 1;

  if (span.recurrence === 'anual') {
    // Years where the month+day does not exist (29 February) are skipped, so
    // they must not consume a slot: count real occurrences from the anchor.
    const [startYear, startMonth] = span.date.split('-').map(Number);
    const endYear = Number(startIso.slice(0, 4));
    const day = Number(span.date.slice(8));
    let index = 0;
    for (let year = startYear; year <= endYear; year++) {
      if (day <= new Date(year, startMonth, 0).getDate()) index++; // 0 = last day of that month
    }
    return index;
  }

  if (span.recurrence === 'mensual') {
    // Months where the day does not exist are skipped, so they must not
    // consume a slot: count real occurrences from the anchor month.
    const [startYear, startMonth] = span.date.split('-').map(Number);
    const [endYear, endMonth] = startIso.split('-').map(Number);
    const months = (endYear - startYear) * 12 + (endMonth - startMonth);
    const day = Number(span.date.slice(8));
    let index = 0;
    for (let i = 0; i <= months; i++) {
      const year = startYear + Math.floor((startMonth - 1 + i) / 12);
      const month = (startMonth - 1 + i) % 12;
      if (day <= new Date(year, month + 1, 0).getDate()) index++; // 0 = last day
    }
    return index;
  }

  const days = weeklyDays(span);
  const interval = Math.max(1, Math.floor(span.recurrenceInterval ?? 1));
  const weeks = daysBetweenISO(mondayOf(span.date), mondayOf(startIso)) / 7;
  // The anchor week only holds the picked days from the anchor day onwards.
  const firstWeekDays = days.filter((day) => day >= isoWeekday(span.date));
  // Occurrences before this week: every full active week, plus the anchor one.
  const before = weeks === 0
    ? 0
    : firstWeekDays.length + (Math.ceil(weeks / interval) - 1) * days.length;
  const weekDays = weeks === 0 ? firstWeekDays : days;
  return before + weekDays.indexOf(isoWeekday(startIso)) + 1;
}

/**
 * Start day of the occurrence that covers `iso`, or null when the event does
 * not reach that day, the series already used up its repeat count, or the
 * occurrence starts after the series' until date.
 */
export function occurrenceStartFor(span: EventSpan, iso: string): string | null {
  const start = occurrenceStartRaw(span, iso);
  if (!start) return null;
  if (span.recurrenceUntil && start > span.recurrenceUntil) return null;
  const limit = recurrenceLimit(span);
  if (limit && occurrenceIndex(span, start) > limit) return null;
  return start;
}

/** Copy of `span` moved to an occurrence start, with a base endDate shifted by the same days. */
function moveToOccurrence(span: EventSpan, start: string): EventSpan {
  const moved: EventSpan = { ...span, date: start };
  if (span.endDate) {
    const shift = daysBetweenISO(span.date, start);
    if (shift > 0) moved.endDate = addDaysISO(span.endDate, shift);
  }
  return moved;
}

/**
 * Copy of `span` for one occurrence, with the override's fields applied and
 * `date` moved to the occurrence's own start day. Returns null when the
 * overridden endDate no longer covers `iso`. Never mutates `span`.
 */
function resolveWithOverride(span: EventSpan, start: string, iso: string, override: EventOverride): EventSpan | null {
  const resolved: EventSpan = moveToOccurrence(span, start);
  if (override.title !== undefined) resolved.title = override.title;
  if (override.time !== undefined) resolved.time = override.time;
  if (override.color !== undefined) resolved.color = override.color;
  if (override.fill !== undefined) resolved.fill = override.fill;
  if (override.noBg !== undefined) resolved.noBg = override.noBg;
  if (override.endDate !== undefined) {
    resolved.endDate = override.endDate;
    // Shrunken (or malformed) endDate: the occurrence no longer reaches `iso`.
    if (iso > addDaysISO(start, daysBetweenISO(start, override.endDate))) return null;
  }
  return resolved;
}

/**
 * Resolve the event as it must appear on `iso`, exceptions included.
 *
 * The occurrence is found with occurrenceStartFor; an override stored for its
 * start day then replaces the fields it names, hides the day entirely when it
 * is cancelled, and may shrink the occurrence's endDate. An override endDate
 * can also extend an occurrence past the series' own range, so when the plain
 * lookup misses, override entries with their own endDate are consulted (their
 * key must still be a real occurrence start of the series). The input span is
 * never mutated; the returned span is a fresh copy whose `date` is the
 * occurrence's start day.
 */
export function resolveOccurrence(span: EventSpan, iso: string): { start: string; span: EventSpan } | null {
  const start = occurrenceStartFor(span, iso);
  if (start) {
    const override = span.overrides?.[start];
    if (!override) return { start, span: moveToOccurrence(span, start) };
    if (override.cancelled) return null;
    const resolved = resolveWithOverride(span, start, iso, override);
    return resolved ? { start, span: resolved } : null;
  }

  // Extension fallback: an override's endDate may reach days the base range
  // does not cover, which occurrenceStartFor can never find by itself.
  const overrides = span.overrides;
  if (!overrides) return null;
  let extended: string | null = null;
  for (const key of Object.keys(overrides)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key > iso) continue;
    const override = overrides[key];
    if (override.cancelled || override.endDate === undefined || override.endDate < iso) continue;
    if (occurrenceStartFor(span, key) !== key) continue; // key must start a real occurrence
    if (extended === null || key > extended) extended = key;
  }
  if (!extended) return null;
  const resolved = resolveWithOverride(span, extended, iso, overrides[extended]);
  return resolved ? { start: extended, span: resolved } : null;
}

/**
 * Whole-series drag: shift every date the series owns by the same day delta —
 * anchor, end date, until date, picked weekdays and the per-date override keys
 * — so the series keeps its shape, its exceptions and its cut-off date when it
 * is dropped somewhere else. Mutates `span`.
 */
export function moveWholeSpan(span: EventSpan, delta: number): void {
  span.date = addDaysISO(span.date, delta);
  if (span.endDate) span.endDate = addDaysISO(span.endDate, delta);
  if (span.recurrenceUntil) span.recurrenceUntil = addDaysISO(span.recurrenceUntil, delta);
  if (span.recurrenceDays?.length) {
    span.recurrenceDays = span.recurrenceDays
      .map((day) => (((day + delta) % 7) + 7) % 7)
      .sort((a, b) => a - b);
  }
  if (span.overrides) {
    const moved: Record<string, EventOverride> = {};
    for (const [key, value] of Object.entries(span.overrides)) {
      moved[addDaysISO(key, delta)] = value;
    }
    span.overrides = moved;
  }
}

/**
 * Dates of the plain event created when one occurrence is moved on its own:
 * the block keeps its length and shifts by the drag's delta counted from the
 * occurrence's own start — grabbing a continuation day moves the whole block
 * instead of turning that middle day into the new start.
 */
export function movedOccurrenceRange(
  start: string,
  endDate: string | undefined,
  delta: number,
): { date: string; endDate?: string } {
  return {
    date: addDaysISO(start, delta),
    endDate: endDate && endDate > start ? addDaysISO(endDate, delta) : undefined,
  };
}

/**
 * Build the Monday-first grid for a month.
 * Returns 4, 5 or 6 weeks of 7 DayCells, including leading/trailing
 * days from neighbouring months. Four weeks happens only when the month is
 * exactly 28 days long and starts on a Monday (February 2021, for example).
 */
export function getMonthGrid(year: number, monthIndex: number): DayCell[][] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // getDay(): 0=Sun..6=Sat → offset with Monday as first column.
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const weeks: DayCell[][] = [];
  const cursor = new Date(year, monthIndex, 1 - startOffset);

  for (let i = 0; i < totalCells; i++) {
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push({
      date: new Date(cursor),
      day: cursor.getDate(),
      inMonth: cursor.getMonth() === monthIndex,
      iso: toISO(cursor),
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return weeks;
}
