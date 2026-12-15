/** DOM rendering. Reads state, writes DOM. Never mutates state. */

import { getMonthGrid, monthKey, MONTHS_ES, resolveOccurrence, toISO, WEEKDAYS_ES, type DayCell, type EventSpan } from './calendar';
import { renderDecorations } from './decorations';
import { scheduleNotesLayout } from './notes-columns';
import { BRUSH_COLORS, type AppState } from './state';

/** Escape user text before inserting as HTML. */
export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

/** Plain text of an HTML title (for tooltips/attributes). */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Ink tokens matching --ink in each theme (see :root / body[data-theme='oscuro']). */
const INK_DARK = '#3b382f';
const INK_LIGHT = '#ede4d3';

/**
 * S3: readable text color for a painted background, chosen by the background's
 * relative luminance (WCAG): dark text on light colors, light text on dark
 * colors. A pastel paint keeps dark ink even in dark mode, where --ink alone
 * would flip to near-white over the same pastel. The ink with the higher WCAG
 * contrast wins, so mid-tone colors get whichever ink reads better. Returns ''
 * for anything that is not a #rgb/#rrggbb hex color, leaving the text inherited.
 */
export function readableInk(hex: string): string {
  const match = /^#(?:([0-9a-f]{3})|([0-9a-f]{6}))$/i.exec(hex.trim());
  if (!match) return '';
  const expanded = match[1] ? [...match[1]].map((c) => c + c).join('') : match[2];
  const background = relativeLuminance(expanded);
  const dark = relativeLuminance(INK_DARK.slice(1));
  const light = relativeLuminance(INK_LIGHT.slice(1));
  return (background + 0.05) / (dark + 0.05) >= (light + 0.05) / (background + 0.05)
    ? INK_DARK
    : INK_LIGHT;
}

/** WCAG relative luminance of a #rrggbb body (no '#'). */
function relativeLuminance(hexBody: string): number {
  const linear = (pair: string) => {
    const value = Number.parseInt(pair, 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linear(hexBody.slice(0, 2)) +
    0.7152 * linear(hexBody.slice(2, 4)) +
    0.0722 * linear(hexBody.slice(4, 6))
  );
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

export function renderTitle(state: AppState): void {
  el('month-name').textContent = MONTHS_ES[state.monthIndex];
  el('year-num').textContent = String(state.year);
}

export function renderWeekdays(): void {
  const row = el('weekdays');
  // S10: the header is the grid's first row; each name is a column header.
  row.setAttribute('role', 'row');
  row.innerHTML = WEEKDAYS_ES.map((d) => `<div class="weekday" role="columnheader">${d}</div>`).join('');
}

/** Spanish names for the brush swatches (S12): the color alone says nothing. */
const BRUSH_COLOR_NAMES: Record<string, string> = {
  '#d9c7a7': 'beige',
  '#c4a484': 'marrón claro',
  '#a8b894': 'verde suave',
  '#e8d49a': 'amarillo suave',
  '#e8b4a0': 'salmón',
  '#8fb8b8': 'azul verdoso',
};

export function renderBrush(state: AppState): void {
  const container = el('brush-colors');
  const buttons = BRUSH_COLORS.map(
    (color) =>
      `<button type="button" class="brush-swatch${state.brushColor === color ? ' active' : ''}" data-color="${color}" style="background:${color}" title="Pincel ${BRUSH_COLOR_NAMES[color] ?? color}" aria-label="Pincel ${BRUSH_COLOR_NAMES[color] ?? color}" aria-pressed="${state.brushColor === color ? 'true' : 'false'}"></button>`,
  ).join('');
  container.innerHTML = buttons;

  const none = document.querySelector<HTMLButtonElement>('.brush-none');
  if (none) {
    none.classList.toggle('active', state.brushColor === '');
    none.setAttribute('aria-pressed', state.brushColor === '' ? 'true' : 'false');
  }
}

function eventChip(entry: DayEntry): string {
  const time = entry.ev.time ? `<small>${esc(entry.ev.time)}</small>` : '';
  const color = entry.ev.color ?? '';
  // S3: a colored chip picks its own text ink from its own background; a no-bg
  // chip stays transparent and inherits the ink of whatever sits under it.
  const ink = entry.ev.noBg || !color ? '' : `color:${readableInk(color)}`;
  const style = [entry.ev.noBg ? 'background:transparent' : `background:${esc(color)}`, ink]
    .filter(Boolean)
    .join(';');
  const styleAttr = style ? ` style="${style}"` : '';
  return `<button type="button" class="event-chip${entry.ev.noBg ? ' event-no-bg' : ''}" data-event-id="${esc(entry.id)}" data-occurrence-start="${esc(entry.start)}" draggable="true"${styleAttr} title="Editar: ${esc(stripTags(entry.ev.title ?? ''))}">${entry.ev.title}${time}</button>`;
}

/** Whole-cell (all-day) event: transparent label over the painted cell. */
function fillLabel(entry: DayEntry): string {
  const time = entry.ev.time ? `<small>${esc(entry.ev.time)}</small>` : '';
  return `<button type="button" class="fill-label" data-event-id="${esc(entry.id)}" data-occurrence-start="${esc(entry.start)}" draggable="true" title="Editar: ${esc(stripTags(entry.ev.title ?? ''))}">${entry.ev.title}${time}</button>`;
}

/** Later day of a multi-day event: a slim bar, still clickable to edit. */
function continuationBar(entry: DayEntry): string {
  const style = entry.ev.noBg ? 'style="background:transparent"' : `style="background:${esc(entry.ev.color ?? '')}"`;
  return `<span class="event-continuation${entry.ev.noBg ? ' event-no-bg' : ''}" data-event-id="${esc(entry.id)}" data-occurrence-start="${esc(entry.start)}" draggable="true" ${style} title="Continúa: ${esc(stripTags(entry.ev.title ?? ''))}"></span>`;
}

function renderEntry(entry: DayEntry): string {
  if (entry.kind === 'middle') return continuationBar(entry);
  return entry.ev.fill ? fillLabel(entry) : eventChip(entry);
}

/** One day's view of an event: the effective occurrence fields to draw. */
interface DayEntry {
  /** Real event id (the chip's edit/drag target). */
  id: string;
  /** The occurrence's own start day: the per-date override key. */
  start: string;
  /** Fields as they must appear on this day (override applied). */
  ev: EventSpan;
  kind: 'start' | 'middle';
  /** True when the occurrence spans several days (endDate after its start). */
  multiDay: boolean;
}

/**
 * S10 roving tabindex: the one cell with tabindex="0" that Tab reaches (the
 * rest stay -1). It starts on today's cell —or the month's first day— and
 * follows keyboard navigation and clicks.
 */
let rovingIso = '';

/** Move the roving tabindex to a cell and focus it (grid key handler). */
export function focusGridCell(cell: HTMLElement): void {
  rovingIso = cell.dataset.iso ?? '';
  setRovingTabindex(el('grid'), rovingIso);
  cell.focus();
}

function setRovingTabindex(grid: HTMLElement, iso: string): void {
  for (const node of grid.querySelectorAll<HTMLElement>('[data-iso]')) {
    node.tabIndex = node.dataset.iso === iso ? 0 : -1;
  }
}

/** Fallback anchor: today when the month shows it, else the month's day 1. */
function defaultRovingIso(weeks: DayCell[][]): string {
  const today = toISO(new Date());
  for (const week of weeks) {
    for (const cell of week) {
      if (cell.iso === today) return today;
    }
  }
  return weeks[0]?.find((cell) => cell.inMonth)?.iso ?? weeks[0]?.[0]?.iso ?? '';
}

export function renderGrid(state: AppState): void {
  const grid = el('grid');
  const weeks = getMonthGrid(state.year, state.monthIndex);

  // Focus must survive the rebuild: remember what the keyboard user was on
  // (a cell or a chip inside one) and hand the focus back after the swap.
  const active = document.activeElement;
  const activeIso =
    active instanceof HTMLElement && grid.contains(active)
      ? (active.closest('[data-iso]') as HTMLElement | null)?.dataset.iso ?? ''
      : '';

  grid.innerHTML = weeks
    .map((week) =>
      // S10 grid semantics: each week is a row; display:contents keeps the
      // cells laid out by the grid container itself (see .grid-row).
      `<div class="grid-row" role="row">${week
        .map((cell) => {
          // Every event covering this day: multi-day ranges and recurring
          // series included. The run's first day gets the chip/fill label,
          // later days get a continuation bar.
          const dayEntries: DayEntry[] = [];
          for (const ev of state.events) {
            // The day is drawn from the resolved occurrence: a per-date
            // override (changed fields or cancelled) is what the grid shows.
            const occurrence = resolveOccurrence(ev, cell.iso);
            if (!occurrence) continue;
            dayEntries.push({
              id: ev.id,
              start: occurrence.start,
              ev: occurrence.span,
              kind: occurrence.start === cell.iso ? 'start' : 'middle',
              multiDay:
                occurrence.span.endDate !== undefined && occurrence.span.endDate > occurrence.span.date,
            });
          }

          // Multi-day events get their own strip pinned to the top of the cell,
          // above the rest, so the bars form a continuous line across days.
          const multiDayHtml = dayEntries
            .filter((entry) => entry.multiDay)
            .map(renderEntry)
            .join('');

          // Whole-cell (all-day) events always render on top of regular chips
          // inside the centred group, regardless of creation order.
          const fillEvent = dayEntries.find((entry) => entry.kind === 'start' && entry.ev.fill);
          const eventsHtml = dayEntries
            .filter((entry) => !entry.multiDay)
            .sort((a, b) => Number(b.ev.fill ?? false) - Number(a.ev.fill ?? false))
            .map(renderEntry)
            .join('');

          const classes = ['cell'];
          if (!cell.inMonth) classes.push('other-month');
          if (fillEvent) classes.push('cell-filled');
          // S3: the painted cell carries the readable ink inline, so its day
          // number and fill label inherit it; a noBg fill stays transparent
          // and inherits the theme ink.
          const fillInk = fillEvent && !fillEvent.ev.noBg ? readableInk(fillEvent.ev.color ?? '') : '';
          const fillStyle = fillEvent
            ? ` style="background:${fillEvent.ev.noBg ? 'transparent' : esc(fillEvent.ev.color ?? '')}${fillInk ? `;color:${fillInk}` : ''}"`
            : '';
          const multiDayStrip = multiDayHtml ? `<div class="cell-allday">${multiDayHtml}</div>` : '';
          // S10: readable name for screen readers — full date + event count.
          const eventCount = dayEntries.length;
          const countLabel =
            eventCount === 0
              ? ''
              : eventCount === 1
                ? ', 1 evento'
                : `, ${eventCount} eventos`;
          const ariaLabel = `${cell.day} de ${MONTHS_ES[state.monthIndex].toLowerCase()}${countLabel}`;
          return `<div class="${classes.join(' ')}" data-iso="${cell.iso}" role="gridcell" aria-label="${esc(ariaLabel)}"${fillStyle}>
            <span class="day-num">${cell.day}</span>
            ${multiDayStrip}
            <div class="cell-events">${eventsHtml}</div>
          </div>`;
        })
        .join('')}</div>`,
    )
    .join('');

  // S10: exactly one cell is tabbable, and a keyboard user keeps their place
  // through re-renders (month change, dialog close, drag & drop, …).
  const cells = Array.from(grid.querySelectorAll<HTMLElement>('[data-iso]'));
  const targetIso =
    (activeIso && cells.some((c) => c.dataset.iso === activeIso) && activeIso) ||
    (rovingIso && cells.some((c) => c.dataset.iso === rovingIso) && rovingIso) ||
    defaultRovingIso(weeks);
  if (targetIso) {
    setRovingTabindex(grid, targetIso);
    rovingIso = targetIso;
    if (activeIso) {
      cells.find((c) => c.dataset.iso === activeIso)?.focus();
    }
  }
}

/** Legend categories are scoped to the displayed month. */
export function renderLegend(state: AppState): void {
  const container = el('legend-items');
  const categories = state.categories ?? [];
  if (categories.length === 0) {
    container.innerHTML = '<span class="legend-empty">Sin categorías todavía</span>';
    return;
  }
  container.innerHTML = categories
    .map(
      (cat) => `<div class="legend-item" data-cat-id="${esc(cat.id)}" title="Clic en el nombre para editar · Con el pincel, clic en el cuadrito de color">
        <span class="legend-swatch" style="background:${esc(cat.color)}"></span>
        <span class="legend-name">${esc(cat.name)}</span>
        <button type="button" class="legend-delete" data-cat-delete="${esc(cat.id)}" data-export-exclude title="Eliminar" aria-label="Eliminar categoría">×</button>
      </div>`,
    )
    .join('');
}

/** Old notes carry <font size> steps; step 3 renders 16px, bigger than the
 *  default. Map them onto the preset classes so the stylesheet owns size and
 *  line-height for text that was styled before the presets existed. */
const LEGACY_NOTE_SIZE_CLASS: Record<string, string> = {
  '1': 'note-size-small',
  '3': 'note-size-normal',
  '5': 'note-size-large',
  '7': 'note-size-large', // "Muy grande" is retired; keep it as the large step
};

function normalizeNoteSizes(notes: HTMLElement): void {
  for (const font of Array.from(notes.querySelectorAll('font[size]'))) {
    const className = LEGACY_NOTE_SIZE_CLASS[font.getAttribute('size') ?? ''];
    if (!className) continue;
    font.removeAttribute('size');
    font.classList.add(className);
  }
}

/** Notes store rich HTML per month; keep focus while the user types. */
export function renderNotes(state: AppState, force = false): void {
  const notes = el<HTMLElement>('notes');
  if (force || document.activeElement !== notes) {
    notes.innerHTML = state.notesByMonth[monthKey(state.year, state.monthIndex)] ?? '';
    normalizeNoteSizes(notes);
  }
  // A different month means different notes: re-decide how many columns they
  // need, even when the calendar keeps the same height.
  scheduleNotesLayout();
}

export function applySeason(state: AppState): void {
  document.body.dataset.season = state.season;
  document.body.dataset.theme = state.theme;
  const select = el<HTMLSelectElement>('season-select');
  if (select.value !== state.season) select.value = state.season;
  const themeBtn = el<HTMLButtonElement>('theme-toggle');
  const dark = state.theme === 'oscuro';
  themeBtn.textContent = dark ? '☀️' : '🌙';
  themeBtn.title = dark ? 'Modo claro' : 'Modo oscuro';
  themeBtn.setAttribute('aria-label', themeBtn.title);
}

/** Full UI refresh from state. */
export function renderAll(state: AppState): void {
  renderTitle(state);
  renderBrush(state);
  // The weekday header row exists to sit over the grid columns (roles per
  // S10); it was generated but never rendered until now.
  renderWeekdays();
  renderGrid(state);
  renderLegend(state);
  renderNotes(state);
  renderDecorations(state.season);
  applySeason(state);
}

/** Give the roving tabindex to a clicked cell (mouse users too). */
export function setRovingCell(iso: string): void {
  rovingIso = iso;
  setRovingTabindex(el('grid'), iso);
}
