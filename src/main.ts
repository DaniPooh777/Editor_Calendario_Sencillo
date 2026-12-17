/** Entry point: wires UI events to state. State is the only source of truth. */

import './style.css';
import { copyCalendarImage } from './capture';
import { addDaysISO, daysBetweenISO, isoWeekday, monthKey, occurrenceIndex, resolveOccurrence, toISO, toTimeInputValue } from './calendar';
import { focusGridCell, renderAll, renderBrush, renderGrid, renderNotes, renderTitle, setRovingCell, stripTags } from './render';
import { installNotesColumnLayout, scheduleNotesLayout } from './notes-columns';
import {
  BRUSH_COLORS,
  loadState,
  loadStateSmart,
  onSaveStatus,
  saveState,
  uid,
  type AppState,
  type CalendarEvent,
  type Category,
  type SaveStatus,
} from './state';

// Instant placeholder from localStorage so wiring can proceed synchronously;
// it is replaced by the newest copy (disk vs localStorage) right after boot.
// The app stays inert until that resolves, so nobody can edit a stale state.
let state: AppState = loadState();
document.querySelector('.app')?.setAttribute('inert', '');

/** Id of the event being edited in the dialog ('' = creating new). */
let editingEventId = '';
/** Day of the series occurrence that was clicked ('' when creating). */
let editingOccurrenceIso = '';

function commit(): void {
  saveState(state);
  renderAll(state);
  // Notes re-rendered from storage (undo/redo, etc.) get flattened too.
  normalizeRenderedNotes();
}

// ---------------------------------------------------------------------------
// Save status (S4, S18): a floating pill fixed to the bottom-right corner of
// the window — outside the toolbar flow, so showing it never changes the
// toolbar's size — that tells whether the last change reached the disk
// («Guardado» / «Guardando…» / «No se pudo guardar»). Excluded from the
// exported image and announced politely to screen readers.
// ---------------------------------------------------------------------------

const saveStatusEl = document.getElementById('save-status');
const SAVE_STATUS_TEXT: Record<SaveStatus, string> = {
  guardando: 'Guardando…',
  guardado: 'Guardado',
  error: 'No se pudo guardar',
};
onSaveStatus((status) => {
  if (!saveStatusEl) return;
  saveStatusEl.textContent = SAVE_STATUS_TEXT[status];
  saveStatusEl.classList.toggle('save-status-error', status === 'error');
  saveStatusEl.hidden = false;
});

// ---------------------------------------------------------------------------
// Undo/redo for events, legend, notes, season and theme
// (Ctrl+Z undo; Ctrl+Shift+Z and Ctrl+Y redo). Notes keep their native text
// undo while they are being edited; one history step reverts a whole editing
// session (see the notes section below).
// ---------------------------------------------------------------------------

interface UndoSnapshot {
  events: CalendarEvent[];
  categories: Category[];
  notesByMonth: Record<string, string>;
  season: AppState['season'];
  theme: AppState['theme'];
}

const UNDO_LIMIT = 50;
const undoStack: UndoSnapshot[] = [];
const redoStack: UndoSnapshot[] = [];

/** Deep clone of everything Ctrl+Z can revert. */
function snapshotState(): UndoSnapshot {
  return JSON.parse(
    JSON.stringify({
      events: state.events,
      categories: state.categories,
      notesByMonth: state.notesByMonth,
      season: state.season,
      theme: state.theme,
    }),
  ) as UndoSnapshot;
}

/** Snapshot the reversible state before a mutation so Ctrl+Z can revert it. */
function pushUndo(): void {
  undoStack.push(snapshotState());
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  // A new action invalidates every redo.
  redoStack.length = 0;
}

/** Put a snapshot back into the live state and re-render + re-persist. */
function applySnapshot(snapshot: UndoSnapshot): void {
  state.events = JSON.parse(JSON.stringify(snapshot.events)) as CalendarEvent[];
  state.categories = JSON.parse(JSON.stringify(snapshot.categories)) as Category[];
  state.notesByMonth = JSON.parse(JSON.stringify(snapshot.notesByMonth)) as Record<string, string>;
  state.season = snapshot.season;
  state.theme = snapshot.theme;
  commit();
}

function undo(): void {
  const snapshot = undoStack.pop();
  if (!snapshot) return;
  // What undo leaves behind is exactly what redo brings back.
  redoStack.push(snapshotState());
  applySnapshot(snapshot);
}

function redo(): void {
  const snapshot = redoStack.pop();
  if (!snapshot) return;
  undoStack.push(snapshotState());
  applySnapshot(snapshot);
}

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  const target = e.target as HTMLElement | null;
  // Inputs, selects and the notes area keep their own native undo: while the
  // caret is inside them (including any open dialog's fields) the history
  // shortcuts are never intercepted.
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
  e.preventDefault();
  if (key === 'y' || e.shiftKey) redo();
  else undo();
});

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

/** Shared N/C/S toolbar wiring for any contenteditable area. */
const NOTE_SIZE_CLASS: Record<string, string> = {
  pequena: 'note-size-small',
  normal: 'note-size-normal',
  grande: 'note-size-large',
};

/**
 * Apply a text-size preset to the current selection.
 *
 * execCommand('fontSize') only accepts the legacy 1–7 steps, and those carry
 * absolute sizes (step 3 is 16px) that ignore the notes stylesheet — that is
 * why "Normal" used to come out bigger than untouched text. Step 7 is therefore
 * used as a throwaway wrapper and immediately rewritten into a class, so one
 * stylesheet owns size and line-height for every preset.
 */
function applyNoteSizePreset(editable: HTMLElement, preset: string): void {
  const className = NOTE_SIZE_CLASS[preset];
  if (!className) return;
  // Record existing step-7 tags so legacy "very large" text is left alone.
  const before = new Set(Array.from(editable.querySelectorAll('font[size="7"]')));
  if (!document.execCommand('fontSize', false, '7')) return;
  for (const font of Array.from(editable.querySelectorAll('font[size="7"]'))) {
    if (before.has(font)) continue;
    font.removeAttribute('size');
    font.className = className;
  }
}

function wireFormatToolbar(toolbar: HTMLElement, editable: HTMLElement, onPersist: () => void): void {
  // Keep the text selection alive when a format button is pressed. Selects are
  // excluded: they need their native mousedown to open the dropdown.
  toolbar.addEventListener('mousedown', (e) => {
    if ((e.target as HTMLElement).closest('select')) return;
    e.preventDefault();
  });
  toolbar.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
    if (!btn?.dataset.cmd) return;
    const sel = document.getSelection();
    if (!editable.contains(sel?.anchorNode ?? null)) {
      editable.focus();
    }
    document.execCommand(btn.dataset.cmd);
    onPersist();
  });

  // Font-size presets (Pequeña/Normal/Grande). Clicking the select blurs the
  // editable, so the selection is snapshotted on mousedown and restored before
  // the preset is applied to it.
  const sizeSelect = toolbar.querySelector<HTMLSelectElement>('.notes-font-size');
  if (sizeSelect) {
    let savedRange: Range | null = null;
    sizeSelect.addEventListener('mousedown', () => {
      const sel = document.getSelection();
      if (sel?.rangeCount && editable.contains(sel.anchorNode)) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
    });
    sizeSelect.addEventListener('change', () => {
      const value = sizeSelect.value;
      sizeSelect.selectedIndex = 0; // back to the "Tamaño" placeholder
      if (!value) return;
      const sel = document.getSelection();
      if (savedRange && sel) {
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
      if (!editable.contains(sel?.anchorNode ?? null)) {
        editable.focus();
        if (savedRange && sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
      }
      applyNoteSizePreset(editable, value);
      onPersist();
    });
  }
}

// ---------------------------------------------------------------------------
// Toolbar: season, brush, copy button
// ---------------------------------------------------------------------------

el<HTMLSelectElement>('season-select').addEventListener('change', (e) => {
  pushUndo();
  state.season = (e.target as HTMLSelectElement).value as AppState['season'];
  commit();
});

el<HTMLButtonElement>('theme-toggle').addEventListener('click', () => {
  pushUndo();
  state.theme = state.theme === 'oscuro' ? 'claro' : 'oscuro';
  commit();
});

function setBrush(color: string): void {
  state.brushColor = color;
  saveState(state);
  renderBrush(state);
}

document.querySelector('.brush')?.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-color]');
  if (!target) return;
  setBrush(target.dataset.color ?? '');
});

const copyBtn = el<HTMLButtonElement>('copy-btn');
const copyLabel = el('copy-btn-label');
// S12: the copy result is announced to screen readers from its own polite
// live region (independent of the T5 save status).
const copyStatusEl = document.getElementById('copy-status');
copyBtn.addEventListener('click', async () => {
  copyBtn.disabled = true;
  copyLabel.textContent = 'Copiando…';
  if (copyStatusEl) copyStatusEl.textContent = 'Copiando…';
  try {
    const mode = await copyCalendarImage();
    const done = mode === 'clipboard' ? '¡Copiado!' : 'Imagen descargada';
    copyLabel.textContent = done;
    if (copyStatusEl) copyStatusEl.textContent = done;
  } catch (err) {
    console.error(err);
    copyLabel.textContent = 'Error al copiar';
    if (copyStatusEl) copyStatusEl.textContent = 'Error al copiar';
  } finally {
    window.setTimeout(() => {
      copyLabel.textContent = 'Copiar Calendario';
      copyBtn.disabled = false;
    }, 2000);
  }
});

// ---------------------------------------------------------------------------
// Month navigation
// ---------------------------------------------------------------------------

function changeMonth(delta: number): void {
  const next = new Date(state.year, state.monthIndex + delta, 1);
  state.year = next.getFullYear();
  state.monthIndex = next.getMonth();
  saveState(state);
  renderTitle(state);
  renderGrid(state);
  // Notes are per month, so swap them with the grid. The legend is fixed and
  // shared by every month, so it stays as is. (force: the caret may still sit
  // inside the notes area.)
  renderNotes(state, true);
  // S23: whatever came back from storage is shown flat and saved flat.
  normalizeRenderedNotes();
}

el('prev-month').addEventListener('click', () => changeMonth(-1));
el('next-month').addEventListener('click', () => changeMonth(1));

// ---------------------------------------------------------------------------
// Event dialog (create / edit / delete)
// ---------------------------------------------------------------------------

const eventDialog = el<HTMLDialogElement>('event-dialog');
const eventForm = el<HTMLFormElement>('event-form');
const eventIso = el<HTMLInputElement>('event-iso');
const eventId = el<HTMLInputElement>('event-id');
const eventStart = el<HTMLInputElement>('eventStart');
const eventTime = el<HTMLInputElement>('event-time');
const eventEnd = el<HTMLInputElement>('event-end');
const eventRecurrence = el<HTMLSelectElement>('event-recurrence');
const eventDaysField = el<HTMLDivElement>('event-weekly');
const eventInterval = el<HTMLInputElement>('event-interval');
const eventCountField = el<HTMLDivElement>('event-count-field');
const eventCount = el<HTMLInputElement>('event-count');
const eventUntilField = el<HTMLDivElement>('event-until-field');
const eventUntil = el<HTMLInputElement>('eventUntil');
const eventDayInputs = Array.from(
  document.querySelectorAll<HTMLInputElement>('#event-days input[type="checkbox"]'),
);
const eventColor = el<HTMLInputElement>('event-color');
const eventFill = el<HTMLInputElement>('event-fill');
const eventNoBg = el<HTMLInputElement>('event-nobg');
const eventTitle = el<HTMLInputElement>('event-title');
const eventDelete = el<HTMLButtonElement>('event-delete');
const eventDuplicate = el<HTMLButtonElement>('event-duplicate');
const eventError = el<HTMLDivElement>('event-error');
const eventHeading = el('event-dialog-heading');
const eventScopeField = el<HTMLDivElement>('event-scope-field');
const eventScopeInputs = Array.from(
  document.querySelectorAll<HTMLInputElement>('input[name="event-scope"]'),
);

/** S1: show an inline validation error and keep the dialog open. */
function showEventError(message: string): void {
  eventError.textContent = message;
  eventError.hidden = false;
}

function clearEventError(): void {
  eventError.hidden = true;
}

// Fixing either date hides the stale error right away.
eventStart.addEventListener('change', clearEventError);
eventEnd.addEventListener('change', clearEventError);

// Switching the scope swaps the date fields to the terms of that scope.
for (const input of eventScopeInputs) {
  input.addEventListener('change', syncScopeDateFields);
}

/** Weekday of the dialog's start day (0 = Monday … 6 = Sunday). */
function dialogStartWeekday(): number {
  return isoWeekday(eventIso.value || toISO(new Date()));
}

/** Picked weekdays, ascending; [] means "the weekday of the start day". */
function checkedRecurrenceDays(): number[] {
  return eventDayInputs
    .filter((input) => input.checked)
    .map((input) => Number(input.value))
    .sort((a, b) => a - b);
}

function setRecurrenceDays(days: number[]): void {
  for (const input of eventDayInputs) input.checked = days.includes(Number(input.value));
}

/** S8 scope of the next edit/delete on a series: one day or the whole series. */
function occurrenceScope(): 'single' | 'series' {
  return eventScopeInputs.find((input) => input.checked)?.value === 'single' ? 'single' : 'series';
}

function resetOccurrenceScope(): void {
  const series = eventScopeInputs.find((input) => input.value === 'series');
  if (series) series.checked = true;
}

/**
 * S8: "Fecha de inicio" and "Hasta" mean a different day in each scope. For
 * «Todas las de la serie» they hold the series' anchor (today's semantics);
 * for «Solo esta fecha» they hold the clicked occurrence's own start and last
 * day, so the exception written for it lands on the right dates. A field the
 * user has typed into keeps its value: the swap only fills untouched fields.
 */
let seriesStart = '';
let seriesEnd = '';
let occurrenceStartIso = '';
let occurrenceEnd = '';
const scopeTouched = new Set<HTMLInputElement>();

function syncScopeDateFields(): void {
  if (eventScopeField.hidden) return;
  const single = occurrenceScope() === 'single';
  if (!scopeTouched.has(eventStart)) eventStart.value = single ? occurrenceStartIso : seriesStart;
  if (!scopeTouched.has(eventEnd)) eventEnd.value = single ? occurrenceEnd : seriesEnd;
}

for (const input of [eventStart, eventEnd]) {
  input.addEventListener('input', () => scopeTouched.add(input));
}

/**
 * The weekday and week-interval toggles only make sense for a weekly series;
 * the repeat count applies to any series. Prefilling keeps a freshly switched
 * "Cada semana" equal to the old rule: the start weekday.
 */
function syncRecurrenceFields(prefillWhenEmpty: boolean): void {
  const weekly = eventRecurrence.value === 'semanal';
  eventDaysField.hidden = !weekly;
  eventCountField.hidden = eventRecurrence.value === '';
  // "Hasta (fecha)" only makes sense for a series; without repetition there is
  // nothing to cut off.
  eventUntilField.hidden = eventRecurrence.value === '';
  if (weekly && prefillWhenEmpty && checkedRecurrenceDays().length === 0) {
    setRecurrenceDays([dialogStartWeekday()]);
  }
}

eventRecurrence.addEventListener('change', () => syncRecurrenceFields(true));

/** Extra fields copied by the Duplicar action; the day stays the clicked one. */
interface EventPrefill {
  title: string;
  time?: string;
  color: string;
  fill?: boolean;
  noBg?: boolean;
}

function openCreateDialog(iso: string, prefill?: EventPrefill): void {
  editingEventId = '';
  editingOccurrenceIso = '';
  eventForm.reset();
  clearEventError();
  eventTitle.value = prefill ? stripTags(prefill.title) : '';
  eventTime.value = prefill ? toTimeInputValue(prefill.time) : '';
  eventIso.value = iso;
  // The start field is editable even when creating: it pre-fills with the
  // clicked day, and changing it moves the new event there.
  eventStart.value = iso;
  eventId.value = '';
  eventHeading.textContent = 'Nuevo evento';
  eventColor.value = prefill ? prefill.color : (state.brushColor || BRUSH_COLORS[0]);
  eventFill.checked = prefill ? prefill.fill === true : false;
  // Brush ✕ (no colour) means "no background": pre-check the noBg box.
  eventNoBg.checked = prefill ? prefill.noBg === true : state.brushColor === '';
  eventEnd.value = '';
  eventRecurrence.value = '';
  eventInterval.value = '1';
  eventCount.value = '';
  eventUntil.value = '';
  setRecurrenceDays([]);
  syncRecurrenceFields(false);
  eventScopeField.hidden = true;
  resetOccurrenceScope();
  eventDelete.hidden = true;
  eventDuplicate.hidden = true;
  eventDialog.showModal();
  eventTitle.focus();
}

function openEditDialog(ev: CalendarEvent, occurrenceIso: string): void {
  editingEventId = ev.id;
  editingOccurrenceIso = occurrenceIso;
  clearEventError();
  eventIso.value = ev.date;
  eventId.value = ev.id;
  // The dialog is prefilled with the occurrence as the grid draws it: a
  // per-date override (or the shifted occurrence of a series) replaces the
  // series' own fields on that day.
  const view = ev.recurrence ? resolveOccurrence(ev, occurrenceIso)?.span : undefined;
  const shown = view ?? ev;
  // Titles are plain text now; strip tags left over from rich-title data.
  eventTitle.value = stripTags(shown.title ?? '');
  // The time field is a native hour/minute picker, so legacy free-text values
  // ("9:00") are normalised to the "HH:MM" it accepts.
  eventTime.value = toTimeInputValue(shown.time);
  eventColor.value = shown.color ?? ev.color;
  eventFill.checked = shown.fill === true;
  eventNoBg.checked = shown.noBg === true;
  // Both scope readings of the date fields are kept at hand; the visible ones
  // follow the selected radio.
  seriesStart = ev.date;
  seriesEnd = ev.endDate ?? '';
  occurrenceStartIso = occurrenceIso;
  occurrenceEnd = shown.endDate ?? '';
  eventRecurrence.value = ev.recurrence ?? '';
  // Series saved before the weekday picker fall back to the start weekday.
  setRecurrenceDays(ev.recurrenceDays ?? []);
  eventInterval.value = String(ev.recurrenceInterval ?? 1);
  eventCount.value = ev.recurrenceCount ? String(ev.recurrenceCount) : '';
  eventUntil.value = ev.recurrenceUntil ?? '';
  syncRecurrenceFields(true);
  // S8: for a series the dialog asks whether the change hits one date or all
  // of them; a one-off event has nothing to ask.
  eventScopeField.hidden = !ev.recurrence;
  resetOccurrenceScope();
  scopeTouched.clear();
  eventStart.value = seriesStart;
  eventEnd.value = seriesEnd;
  eventHeading.textContent = 'Editar evento';
  eventDelete.hidden = false;
  eventDuplicate.hidden = false;
  eventDialog.showModal();
  eventTitle.focus();
}

eventForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = eventTitle.value.trim();
  if (!title) {
    eventTitle.focus();
    return;
  }
  // The start can be moved right here (the field pre-fills with the clicked
  // day); everything downstream anchors to it.
  const startIso = eventStart.value || eventIso.value;
  eventIso.value = startIso;
  // "Hasta" earlier than the start is an input mistake: report it instead of
  // silently dropping the range, and keep the dialog open for correction
  // (nothing is saved and no undo entry is pushed).
  if (eventEnd.value && eventEnd.value < startIso) {
    showEventError('La fecha final no puede ser anterior a la fecha de inicio.');
    return;
  }
  clearEventError();
  const time = eventTime.value.trim();
  // A valid "Hasta" is strictly after the start (YYYY-MM-DD compares
  // lexicographically). A single-day event leaves endDate undefined.
  const endDate = eventEnd.value && eventEnd.value > startIso ? eventEnd.value : undefined;
  const recurrence = (eventRecurrence.value || undefined) as CalendarEvent['recurrence'];
  // Picked weekdays only apply to a weekly series; an empty pick keeps the
  // start weekday, which is what "Cada semana" always meant.
  const pickedDays = recurrence === 'semanal' ? checkedRecurrenceDays() : [];
  const recurrenceDays = pickedDays.length ? pickedDays : undefined;
  // "Cada N semanas": clamped to 1–52 and dropped when it is just every week.
  const rawInterval = Math.floor(Number(eventInterval.value));
  const interval = Number.isFinite(rawInterval) ? Math.min(52, Math.max(1, rawInterval)) : 1;
  const recurrenceInterval = recurrence === 'semanal' && interval > 1 ? interval : undefined;
  // "Repetir (veces)": empty or nonsense means the series never ends.
  const rawCount = Math.floor(Number(eventCount.value));
  const total = Number.isFinite(rawCount) && rawCount >= 1 ? Math.min(999, rawCount) : 0;
  const recurrenceCount = recurrence && total ? total : undefined;
  // "Hasta (fecha)": an optional end date for the series. Empty, or set on an
  // event without repetition, clears it.
  const recurrenceUntil = recurrence && eventUntil.value ? eventUntil.value : undefined;

  pushUndo();
  if (editingEventId) {
    const ev = state.events.find((x) => x.id === editingEventId);
    if (ev) {
      if (ev.recurrence && occurrenceScope() === 'single') {
        // S8: one date only. The exception is stored under the clicked
        // occurrence's own start day and the series fields stay untouched —
        // including the start date, which cannot move a single occurrence.
        const overrides = ev.overrides ?? (ev.overrides = {});
        overrides[editingOccurrenceIso] = {
          title,
          time: time || undefined,
          color: eventColor.value,
          fill: eventFill.checked ? true : undefined,
          noBg: eventNoBg.checked ? true : undefined,
          endDate,
        };
      } else {
        ev.title = title;
        ev.time = time || undefined;
        ev.color = eventColor.value;
        ev.fill = eventFill.checked ? true : undefined;
        ev.noBg = eventNoBg.checked ? true : undefined;
        ev.date = startIso;
        ev.endDate = endDate;
        ev.recurrence = recurrence;
        ev.recurrenceDays = recurrenceDays;
        ev.recurrenceInterval = recurrenceInterval;
        ev.recurrenceCount = recurrenceCount;
        ev.recurrenceUntil = recurrenceUntil;
      }
    }
  } else {
    state.events.push({
      id: uid(),
      date: startIso,
      title,
      time: time || undefined,
      color: eventColor.value,
      fill: eventFill.checked ? true : undefined,
      noBg: eventNoBg.checked ? true : undefined,
      endDate,
      recurrence,
      recurrenceDays,
      recurrenceInterval,
      recurrenceCount,
      recurrenceUntil,
    });
  }

  eventDialog.close();
  commit();
});

eventDelete.addEventListener('click', () => {
  const ev = state.events.find((x) => x.id === editingEventId);
  if (!ev) return;
  pushUndo();
  // S8: deleting one occurrence of a series stores a cancellation exception
  // for that date; the rest of the series keeps happening.
  if (ev.recurrence && occurrenceScope() === 'single' && editingOccurrenceIso) {
    const overrides = ev.overrides ?? (ev.overrides = {});
    overrides[editingOccurrenceIso] = { cancelled: true };
    eventDialog.close();
    commit();
    return;
  }
  // Deleting a repeated occurrence removes it and every later one, never the
  // earlier ones: the series is cut right before the clicked occurrence.
  // Clicking the first occurrence (or a one-off event) deletes the whole event.
  const cutIndex = ev.recurrence && editingOccurrenceIso
    ? occurrenceIndex(ev, editingOccurrenceIso)
    : 0;
  if (cutIndex > 1) {
    ev.recurrenceCount = cutIndex - 1;
  } else {
    state.events = state.events.filter((x) => x.id !== editingEventId);
  }
  eventDialog.close();
  commit();
});

el('event-cancel').addEventListener('click', () => eventDialog.close());

/**
 * S13: close edit mode and reopen the create dialog pre-filled with title,
 * time, colour and flags, anchored to the same day so the user picks another
 * one. The duplicate only becomes a real event (with a fresh id) when that
 * create form is submitted; the original is never touched.
 */
function duplicateEditingEvent(): void {
  const ev = state.events.find((x) => x.id === editingEventId);
  if (!ev) return;
  // For a series, duplicate from the occurrence that was clicked.
  const dayIso = editingOccurrenceIso || ev.date;
  eventDialog.close();
  openCreateDialog(dayIso, {
    title: ev.title,
    time: ev.time,
    color: ev.color,
    fill: ev.fill,
    noBg: ev.noBg,
  });
}

eventDuplicate.addEventListener('click', duplicateEditingEvent);

// Ctrl+D inside the edit dialog duplicates like the button (the browser's
// bookmark shortcut is suppressed while the dialog is open).
document.addEventListener('keydown', (e) => {
  if (!eventDialog.open || !editingEventId) return;
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'd') return;
  e.preventDefault();
  duplicateEditingEvent();
});

// Cell and chip clicks (delegated on the grid).
const gridEl = el('grid');

gridEl.addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-event-id]');
  if (chip) {
    const ev = state.events.find((x) => x.id === chip.dataset.eventId);
    if (ev) {
      const cellIso = chip.closest<HTMLElement>('[data-iso]')?.dataset.iso ?? '';
      // The chip itself carries the occurrence's start day (the override key);
      // falling back to a fresh resolve keeps continuation bars consistent.
      const occurrenceIso =
        chip.dataset.occurrenceStart ?? resolveOccurrence(ev, cellIso)?.start ?? ev.date;
      setRovingCell(cellIso);
      openEditDialog(ev, occurrenceIso);
    }
    return;
  }
  const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-iso]');
  if (cell?.dataset.iso) {
    setRovingCell(cell.dataset.iso);
    openCreateDialog(cell.dataset.iso);
  }
});

// ---------------------------------------------------------------------------
// S10: keyboard operation of the month grid. The roving tabindex lives in
// render.ts (it must survive renderGrid rebuilds); arrows move within the
// grid — clamped to it — and Enter opens the create dialog for the day.
// ---------------------------------------------------------------------------

const GRID_ARROW_DELTAS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7, // one week up
  ArrowDown: 7, // one week down
};

gridEl.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement;
  // Only when the cell itself is focused: an event chip keeps Enter for its
  // own edit dialog and the arrows for its native behaviour.
  if (!target.dataset.iso || target !== target.closest('[data-iso]')) return;

  if (e.key === 'Enter') {
    e.preventDefault();
    openCreateDialog(target.dataset.iso);
    return;
  }

  const cells = Array.from(gridEl.querySelectorAll<HTMLElement>('[data-iso]'));
  const index = cells.indexOf(target);
  if (index < 0) return;

  let next: number;
  if (e.key === 'Home' || e.key === 'End') {
    // Start / end of the current week row.
    const column = index % 7;
    next = e.key === 'Home' ? index - column : index + (6 - column);
  } else {
    const delta = GRID_ARROW_DELTAS[e.key];
    if (delta === undefined) return;
    next = index + delta;
  }
  // Moving off the edge stays inside the grid (clamp).
  next = Math.min(cells.length - 1, Math.max(0, next));
  const cell = cells[next];
  if (!cell || cell === target) return;
  e.preventDefault();
  focusGridCell(cell);
});

// Drag & drop: grab a chip (or a continuation bar) and drop it on another
// day. A range keeps its length: the whole block shifts by the same delta.
let draggedEventId = '';
let draggedFromIso = '';

gridEl.addEventListener('dragstart', (e) => {
  const item = (e.target as HTMLElement).closest<HTMLElement>('[data-event-id]');
  if (!item?.dataset.eventId) {
    e.preventDefault();
    return;
  }
  draggedEventId = item.dataset.eventId;
  draggedFromIso = item.closest<HTMLElement>('[data-iso]')?.dataset.iso ?? '';
  item.classList.add('dragging');
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedEventId);
  }
});

gridEl.addEventListener('dragend', () => {
  draggedEventId = '';
  draggedFromIso = '';
  gridEl.querySelectorAll('.dragging, .drop-target').forEach((node) => {
    node.classList.remove('dragging', 'drop-target');
  });
});

gridEl.addEventListener('dragover', (e) => {
  const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-iso]');
  if (!cell || !draggedEventId) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  cell.classList.add('drop-target');
});

gridEl.addEventListener('dragleave', (e) => {
  const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-iso]');
  if (!cell) return;
  // Ignore transitions between descendants of the same cell.
  const related = e.relatedTarget as Node | null;
  if (related && cell.contains(related)) return;
  cell.classList.remove('drop-target');
});

gridEl.addEventListener('drop', (e) => {
  const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-iso]');
  if (!cell?.dataset.iso || !draggedEventId) return;
  e.preventDefault();
  cell.classList.remove('drop-target');
  const ev = state.events.find((x) => x.id === draggedEventId);
  const fromIso = draggedFromIso;
  const delta = fromIso ? daysBetweenISO(fromIso, cell.dataset.iso) : 0;
  draggedEventId = '';
  draggedFromIso = '';
  if (!ev || delta === 0) return;
  // S21: a repeating event asks first — one date or the whole series? A
  // one-off event keeps moving straight away, exactly as before.
  if (ev.recurrence) {
    openMoveDialog({ eventId: ev.id, fromIso, toIso: cell.dataset.iso, delta });
    return;
  }
  moveWholeEvent(ev, delta);
});

// ---------------------------------------------------------------------------
// S21: moving a repeating event asks «¿Mover solo esta fecha o todas las de
// la serie?» before anything moves. The dialog is a small modal reusing the
// app's dialog chrome; every way out other than the two move buttons
// (Cancelar, Escape, click on the backdrop) closes it without any change.
// ---------------------------------------------------------------------------

const moveDialog = el<HTMLDialogElement>('move-dialog');

/** The drop waiting for the user's answer; null while no dialog is open. */
let pendingMove: { eventId: string; fromIso: string; toIso: string; delta: number } | null = null;

function openMoveDialog(pending: NonNullable<typeof pendingMove>): void {
  pendingMove = pending;
  moveDialog.showModal();
}

/**
 * Move the whole series by the drag's day delta (the pre-S21 behaviour), plus
 * the per-date exceptions: their override keys are shifted by the same delta
 * so each exception keeps travelling with its own occurrence of the series.
 */
function moveWholeEvent(ev: CalendarEvent, delta: number): void {
  pushUndo();
  ev.date = addDaysISO(ev.date, delta);
  if (ev.endDate) ev.endDate = addDaysISO(ev.endDate, delta);
  // A picked-day series follows the drag too: shifting the anchor by N days
  // without shifting the weekdays would move the start out of its own series.
  if (ev.recurrenceDays?.length) {
    ev.recurrenceDays = ev.recurrenceDays.map((day) => (((day + delta) % 7) + 7) % 7).sort((a, b) => a - b);
  }
  if (ev.overrides) {
    const moved: CalendarEvent['overrides'] = {};
    for (const [key, value] of Object.entries(ev.overrides)) {
      moved[addDaysISO(key, delta)] = value;
    }
    ev.overrides = moved;
  }
  commit();
}

/**
 * Move only the dragged occurrence: the series stays untouched, that date is
 * hidden with a cancelled exception, and a new non-recurring event appears on
 * the drop day carrying the occurrence's effective fields. undo reverts both
 * halves together (one snapshot before the whole move).
 */
function moveSingleOccurrence(ev: CalendarEvent, fromIso: string, toIso: string, delta: number): void {
  // The occurrence as the grid draws it on the dragged day (exceptions applied).
  const resolved = resolveOccurrence(ev, fromIso);
  if (!resolved) return;
  pushUndo();
  const overrides = ev.overrides ?? (ev.overrides = {});
  overrides[resolved.start] = { ...(overrides[resolved.start] ?? {}), cancelled: true };
  const span = resolved.span;
  // A multi-day occurrence keeps its length: the last day shifts by the same
  // delta as the start day (the drop day).
  const endDate = span.endDate && span.endDate > resolved.start ? addDaysISO(span.endDate, delta) : undefined;
  state.events.push({
    id: uid(),
    date: toIso,
    title: span.title ?? ev.title,
    time: span.time,
    color: span.color ?? ev.color,
    fill: span.fill === true ? true : undefined,
    noBg: span.noBg === true ? true : undefined,
    endDate,
    // No recurrence and no overrides: the copy is a plain one-off event.
  });
  commit();
}

function applyPendingMove(mode: 'single' | 'series'): void {
  const pending = pendingMove;
  moveDialog.close();
  if (!pending) return;
  const ev = state.events.find((x) => x.id === pending.eventId);
  if (!ev) return;
  if (mode === 'single') moveSingleOccurrence(ev, pending.fromIso, pending.toIso, pending.delta);
  else moveWholeEvent(ev, pending.delta);
}

document.getElementById('move-single')?.addEventListener('click', () => applyPendingMove('single'));
document.getElementById('move-series')?.addEventListener('click', () => applyPendingMove('series'));
document.getElementById('move-cancel')?.addEventListener('click', () => moveDialog.close());

// Escape (dialog cancel) and any other close path forget the pending drop:
// nothing has been changed yet, so closing is all it takes to cancel.
moveDialog.addEventListener('close', () => {
  pendingMove = null;
});

// A click on the dialog itself is a click on the backdrop (the form fills the
// dialog, padding included) — cancelling too.
moveDialog.addEventListener('click', (e) => {
  if (e.target === moveDialog) moveDialog.close();
});

// ---------------------------------------------------------------------------
// Categories (legend)
// ---------------------------------------------------------------------------

const categoryDialog = el<HTMLDialogElement>('category-dialog');
const categoryForm = el<HTMLFormElement>('category-form');
const categoryName = el<HTMLInputElement>('category-name');
const categoryColor = el<HTMLInputElement>('category-color');
const categoryHeading = el('category-dialog-heading');
let editingCategoryId = '';

el('add-category').addEventListener('click', () => {
  editingCategoryId = '';
  categoryForm.reset();
  categoryColor.value = state.brushColor || BRUSH_COLORS[2];
  categoryHeading.textContent = 'Nueva categoría';
  categoryDialog.showModal();
  categoryName.focus();
});

function openEditCategoryDialog(cat: Category): void {
  editingCategoryId = cat.id;
  categoryName.value = cat.name;
  categoryColor.value = cat.color;
  categoryHeading.textContent = 'Editar categoría';
  categoryDialog.showModal();
  categoryName.focus();
}

categoryForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = categoryName.value.trim();
  if (!name) return;
  pushUndo();
  if (editingCategoryId) {
    const cat = state.categories.find((c) => c.id === editingCategoryId);
    if (cat) {
      cat.name = name;
      cat.color = categoryColor.value;
    }
  } else {
    state.categories.push({ id: uid(), name, color: categoryColor.value });
  }
  categoryDialog.close();
  commit();
});

el('category-cancel').addEventListener('click', () => categoryDialog.close());

el('legend-items').addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const deleteBtn = target.closest<HTMLElement>('[data-cat-delete]');
  if (deleteBtn?.dataset.catDelete) {
    pushUndo();
    state.categories = state.categories.filter((c) => c.id !== deleteBtn.dataset.catDelete);
    commit();
    return;
  }

  const item = target.closest<HTMLElement>('[data-cat-id]');
  if (!item?.dataset.catId) return;
  const cat = state.categories.find((c) => c.id === item.dataset.catId);
  if (!cat) return;

  // Click the colour swatch with a brush colour → recolour.
  if (target.closest('.legend-swatch') && state.brushColor) {
    pushUndo();
    cat.color = state.brushColor;
    commit();
    return;
  }

  // Anywhere else (including the name) → edit the category.
  openEditCategoryDialog(cat);
});

// ---------------------------------------------------------------------------
// Notes (rich HTML per month: bold / italic / underline)
// ---------------------------------------------------------------------------

const notesEl = el<HTMLElement>('notes');

function persistNotes(): void {
  // S23: keep #notes flat (and legacy nesting out of what gets stored).
  normalizeNoteLines();
  state.notesByMonth[monthKey(state.year, state.monthIndex)] = notesEl.innerHTML;
  saveState(state);
  // Longer (or shorter) text may need another column beside the current one.
  scheduleNotesLayout();
}

notesEl.addEventListener('input', persistNotes);

// S11: one history entry per notes editing session, not per keystroke. The
// value is captured when the notes area gains focus; on blur the whole
// session becomes a single undo step (with the pre-session notes) if the
// text actually changed. While the caret stays inside, Ctrl+Z keeps the
// contenteditable's native undo.
let notesSessionActive = false;
let notesValueAtFocus = '';

notesEl.addEventListener('focus', () => {
  notesSessionActive = true;
  notesValueAtFocus = notesEl.innerHTML;
});

notesEl.addEventListener('blur', () => {
  if (!notesSessionActive) return;
  notesSessionActive = false;
  if (notesEl.innerHTML === notesValueAtFocus) return;
  // Everything else is snapshotted as it is now; only this month's notes go
  // back to what they were when the session started.
  const snapshot = snapshotState();
  snapshot.notesByMonth = {
    ...snapshot.notesByMonth,
    [monthKey(state.year, state.monthIndex)]: notesValueAtFocus,
  };
  undoStack.push(snapshot);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack.length = 0;
});

// Top-level line div inside #notes that contains the caret (or null).
function currentNoteLine(): HTMLElement | null {
  let node: Node | null = document.getSelection()?.anchorNode ?? null;
  while (node && node !== notesEl) {
    if (node.parentNode === notesEl && node.nodeType === Node.ELEMENT_NODE) {
      return node as HTMLElement;
    }
    node = node.parentNode;
  }
  return null;
}

// S23: every indent level stays inside 0..3, both for Tab / Shift+Tab and
// for whatever a stored note or a browser quirk may carry.
function noteLevelOf(line: HTMLElement): number {
  const parsed = Number(line.dataset.indent ?? '0');
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(3, Math.trunc(parsed)));
}

// A line counts as empty for Backspace when nothing remains besides the
// leading dash and space ("- " alone, or nothing at all). The S22 emptiness
// below is stricter: there the dash still counts as content, so a line is
// only demoted once its dash is gone too.
function noteLineIsEmpty(line: HTMLElement): boolean {
  return (line.textContent ?? '').replace(/^[ \u00A0]*-[ \u00A0]*/, '').trim() === '';
}

// S22 rule: an emptied line takes the previous non-empty line's level when
// that is shallower, or one level up otherwise (never below 0). Returns the
// new level, or null when the line already sits at its target level.
function demotedNoteLevel(line: HTMLElement): number | null {
  const level = noteLevelOf(line);
  let prev = line.previousElementSibling;
  while (prev && (prev.textContent ?? '').trim() === '') {
    prev = prev.previousElementSibling;
  }
  const prevLevel = prev instanceof HTMLElement ? noteLevelOf(prev) : 0;
  const next = prevLevel < level ? prevLevel : Math.max(0, level - 1);
  return next === level ? null : next;
}

// Put the caret at the end of a line, right after its dash + space.
function placeCaretAtLineEnd(line: HTMLElement): void {
  const sel = document.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(line);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

// S23: #notes stays FLAT. Every line is a direct child of #notes with its
// own data-indent clamped to 0..3, and a div never sits inside another line
// div, so the [data-indent] margins can no longer pile up through nesting.
// Notes stored with nested divs (the old Enter bug) are rebuilt as top-level
// siblings in document order, each keeping its own level, so they display
// at their intended levels and are re-saved flat. Runs after Enter, after
// every notes render/load and before persisting. Returns whether the DOM
// changed, so callers only re-save when something was actually normalized.
function flattenNoteLine(container: HTMLElement): HTMLElement[] {
  // Turns one line div that still holds nested line divs into the ordered
  // list of sibling line divs that replaces it: inline content between the
  // nested divs forms its own line at the container's level, and every
  // nested div keeps its own (clamped) level.
  const level = noteLevelOf(container);
  const lines: HTMLElement[] = [];
  let inline: Node[] = [];
  const flushInline = (): void => {
    if (inline.length === 0) return;
    const line = document.createElement('div');
    if (level > 0) line.dataset.indent = String(level);
    for (const node of inline) line.appendChild(node);
    inline = [];
    lines.push(line);
  };
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'DIV') {
      flushInline();
      lines.push(...flattenNoteLine(node as HTMLElement));
    } else {
      inline.push(node);
    }
  }
  flushInline();
  return lines;
}

function normalizeNoteLines(): boolean {
  let changed = false;
  const sel = document.getSelection();
  const caret =
    sel && sel.rangeCount > 0 && notesEl.contains(sel.anchorNode)
      ? { node: sel.anchorNode as Node, offset: sel.anchorOffset }
      : null;

  for (const child of Array.from(notesEl.children)) {
    if (child.tagName !== 'DIV' || !(child as Element).querySelector('div')) continue;
    const lines = flattenNoteLine(child as HTMLElement);
    for (const line of lines) notesEl.insertBefore(line, child);
    child.remove();
    changed = true;
  }

  // Clamp every top level to 0..3 (legacy notes may carry bigger values).
  for (const child of Array.from(notesEl.children)) {
    if (child.tagName !== 'DIV') continue;
    const line = child as HTMLElement;
    const level = noteLevelOf(line);
    if (level === 0) {
      if (line.hasAttribute('data-indent')) {
        line.removeAttribute('data-indent');
        changed = true;
      }
    } else if (line.dataset.indent !== String(level)) {
      line.dataset.indent = String(level);
      changed = true;
    }
  }

  if (changed && caret) {
    if (caret.node.isConnected && notesEl.contains(caret.node)) {
      // Line divs are moved (never cloned), so the caret's own node
      // survives: put the selection back exactly where it was.
      const max =
        caret.node.nodeType === Node.TEXT_NODE
          ? (caret.node as Text).length
          : caret.node.childNodes.length;
      const range = document.createRange();
      range.setStart(caret.node, Math.min(caret.offset, max));
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
    } else {
      // The caret sat inside a wrapper that only held nested divs and was
      // dropped: fall back to the end of the first flattened line.
      const first = notesEl.querySelector('div');
      if (first) placeCaretAtLineEnd(first);
    }
  }
  return changed;
}

// After notes come back from storage (boot, month change, undo): flatten any
// legacy nesting in the DOM and re-save it flat once.
function normalizeRenderedNotes(): void {
  if (normalizeNoteLines()) persistNotes();
}

// Tab / Shift+Tab indent the current line inside the notes only; outside the
// notes this listener never fires, so native focus navigation stays intact.
// Enter (S23) starts a new dashed item as a SIBLING of the current line — a
// direct child of #notes carrying the same level, capped at 3: it never
// nests a div inside another one and never climbs a level on its own, so
// pressing Enter after Tab no longer walks down forever. The split itself is
// execCommand (insertParagraph), so native undo keeps working; the level and
// the "- " marker of the new line are fixed right after the split, with a
// plain DOM insertion as fallback if execCommand produces nothing usable.
// S22: when the line under the caret is empty (all its content deleted,
// including the dash), its level goes back to the previous non-empty line's
// level when that is shallower, or one level up otherwise (never below 0), so
// the next item is written at the outer level without Shift+Tab. Non-empty
// lines keep their level, and Tab / Shift+Tab still work as before.
// The rule applies once per emptying: the input event demotes the line that
// just became empty, and the selectionchange handler must not drop it another
// level when the caret then settles on (or revisits) that same empty line.
let lastDemotedLine: HTMLElement | null = null;
function demoteEmptyNoteLine(): void {
  const line = currentNoteLine();
  if (!line || (line.textContent ?? '').trim() !== '') {
    if (line && lastDemotedLine === line) lastDemotedLine = null;
    return;
  }
  if (lastDemotedLine === line) return;
  lastDemotedLine = line;
  const next = demotedNoteLevel(line);
  if (next === null) return;
  if (next === 0) delete line.dataset.indent;
  else line.dataset.indent = String(next);
  persistNotes();
}

notesEl.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault(); // never move focus out of the contenteditable
    const line = currentNoteLine();
    if (!line) return;
    // Clamped to 0..3: Tab beyond the cap changes nothing (S23).
    const next = Math.max(0, Math.min(3, noteLevelOf(line) + (e.shiftKey ? -1 : 1)));
    if (next === 0) delete line.dataset.indent;
    else line.dataset.indent = String(next);
    persistNotes();
    return;
  }
  if (e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault();
  const sourceLine = currentNoteLine();
  const level = sourceLine ? noteLevelOf(sourceLine) : 0;
  if (notesEl.childElementCount === 0 && (notesEl.textContent ?? '') === '') {
    // Empty notes: there is no line to split and nothing to nest into, so the
    // first dashed line is inserted directly (same as before the split-based
    // approach, without Chrome's extra placeholder line).
    const attr = level > 0 ? ` data-indent="${level}"` : '';
    document.execCommand('insertHTML', false, `<div${attr}>-&nbsp;</div>`);
    const line = notesEl.lastElementChild;
    if (line instanceof HTMLElement) placeCaretAtLineEnd(line);
    persistNotes();
    return;
  }
  const htmlBefore = notesEl.innerHTML;
  document.execCommand('defaultParagraphSeparator', false, 'div');
  document.execCommand('insertParagraph');
  // A legacy nested source line becomes flat first, so the line the caret
  // landed on is (or will be) a direct child of #notes.
  normalizeNoteLines();
  if (notesEl.innerHTML === htmlBefore) {
    // execCommand produced nothing usable (uncommon browser): insert the
    // sibling line directly with plain DOM + Range/Selection.
    const line = document.createElement('div');
    if (level > 0) line.dataset.indent = String(level);
    line.innerHTML = '-&nbsp;';
    if (sourceLine?.parentElement) {
      sourceLine.parentElement.insertBefore(line, sourceLine.nextSibling);
    } else {
      notesEl.appendChild(line);
    }
    normalizeNoteLines();
    placeCaretAtLineEnd(line);
  } else {
    const line = currentNoteLine();
    if (line) {
      // Same level as the line Enter was pressed on: never inherit deeper,
      // never climb on its own.
      if (level > 0) line.dataset.indent = String(level);
      else delete line.dataset.indent;
      // A mid-line split leaves the rest of the text on the new line (the
      // caret lands at its start): put the dash marker in front of it; an
      // end-of-line split leaves the line empty and gets the same "- "
      // start as every notes line. insertHTML (not insertText, which
      // normalizes the nbsp away) with inline content can never nest a div.
      if (!(line.textContent ?? '').startsWith('-')) {
        document.execCommand('insertHTML', false, '-&nbsp;');
      }
    }
  }
  persistNotes();
});

// S22 triggers: while deleting the text (the input event fires after the
// deletion leaves the line empty) and whenever the caret lands on a line
// that is already empty.
notesEl.addEventListener('input', () => demoteEmptyNoteLine());
// S23: Backspace on a line that is empty besides its dash+space must not let
// the browser merge it into the previous line — that made the line (and the
// caret) jump away. At level > 0 the merge is prevented and the line demotes
// in place (S22 rule): the line element and the caret stay where they are,
// right after the dash, ready for the next item. At level 0 Backspace keeps
// the native behavior: the remaining characters are deleted and, once the
// line is empty, it merges with the previous one as always.
notesEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Backspace') return;
  const sel = document.getSelection();
  if (!sel?.isCollapsed) return; // deleting a selection: native behavior
  const line = currentNoteLine();
  if (!line || !noteLineIsEmpty(line)) return;
  if (noteLevelOf(line) === 0) return;
  e.preventDefault();
  const next = demotedNoteLevel(line);
  if (next === null) return;
  if (next === 0) delete line.dataset.indent;
  else line.dataset.indent = String(next);
  // A line emptied without its dash gets the marker back, so the caret has
  // somewhere visible to sit.
  if ((line.textContent ?? '').trim() === '') line.innerHTML = '-&nbsp;';
  placeCaretAtLineEnd(line);
  persistNotes();
});
document.addEventListener('selectionchange', () => {
  const sel = document.getSelection();
  if (!sel?.isCollapsed || !notesEl.contains(sel.anchorNode ?? null)) return;
  demoteEmptyNoteLine();
});

wireFormatToolbar(el('notes-toolbar'), notesEl, persistNotes);

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

renderAll(state);
// S23: even the quick localStorage copy is shown flat (and saved flat if it
// carried legacy nesting).
normalizeRenderedNotes();
// The notes panel is capped to the calendar height and grows in columns to the
// right instead of downwards (see src/notes-columns.ts).
installNotesColumnLayout();

// Swap in the newest copy (disk vs localStorage) once the server answers,
// then unlock the UI. Until then the app is inert: no edits against stale data.
void (async () => {
  try {
    state = await loadStateSmart();
    renderAll(state);
    normalizeRenderedNotes();
  } finally {
    document.querySelector('.app')?.removeAttribute('inert');
  }
})();
