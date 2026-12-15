/** DOM rendering. Reads state, writes DOM. Never mutates state. */

import { getMonthGrid, monthKey, MONTHS_ES, resolveOccurrence, WEEKDAYS_ES, type EventSpan } from './calendar';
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
  el('weekdays').innerHTML = WEEKDAYS_ES.map((d) => `<div class="weekday">${d}</div>`).join('');
}

export function renderBrush(state: AppState): void {
  const container = el('brush-colors');
  const buttons = BRUSH_COLORS.map(
    (color) =>
      `<button type="button" class="brush-swatch${state.brushColor === color ? ' active' : ''}" data-color="${color}" style="background:${color}" title="Pincel ${color}"></button>`,
  ).join('');
  container.innerHTML = buttons;

  const none = document.querySelector<HTMLButtonElement>('.brush-none');
  if (none) none.classList.toggle('active', state.brushColor === '');
}

function eventChip(entry: DayEntry): string {
  const time = entry.ev.time ? `<small>${esc(entry.ev.time)}</small>` : '';
  const style = entry.ev.noBg ? 'style="background:transparent"' : `style="background:${esc(entry.ev.color ?? '')}"`;
  return `<button type="button" class="event-chip${entry.ev.noBg ? ' event-no-bg' : ''}" data-event-id="${esc(entry.id)}" data-occurrence-start="${esc(entry.start)}" draggable="true" ${style} title="Editar: ${esc(stripTags(entry.ev.title ?? ''))}">${entry.ev.title}${time}</button>`;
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

export function renderGrid(state: AppState): void {
  const grid = el('grid');
  const weeks = getMonthGrid(state.year, state.monthIndex);

  grid.innerHTML = weeks
    .map((week) =>
      week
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
          const fillStyle = fillEvent
            ? ` style="background:${fillEvent.ev.noBg ? 'transparent' : esc(fillEvent.ev.color ?? '')}"`
            : '';
          const multiDayStrip = multiDayHtml ? `<div class="cell-allday">${multiDayHtml}</div>` : '';
          return `<div class="${classes.join(' ')}" data-iso="${cell.iso}"${fillStyle}>
            <span class="day-num">${cell.day}</span>
            ${multiDayStrip}
            <div class="cell-events">${eventsHtml}</div>
          </div>`;
        })
        .join(''),
    )
    .join('');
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
        <button type="button" class="legend-delete" data-cat-delete="${esc(cat.id)}" data-export-exclude title="Eliminar">×</button>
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
}

/** Full UI refresh from state. */
export function renderAll(state: AppState): void {
  renderTitle(state);
  renderBrush(state);
  renderGrid(state);
  renderLegend(state);
  renderNotes(state);
  renderDecorations(state.season);
  applySeason(state);
}
