/**
 * Notes panel columns.
 *
 * The notes panel used to stretch downwards until long notes turned into an
 * endless ribbon of text and pushed the legend off the page. Now it stops at the
 * calendar's own height and the text flows into a column to the right: the panel
 * widens by one column instead of growing down, and there is never a sideways
 * scrollbar inside it.
 *
 * The panel grows outwards, not at the calendar's expense: the calendar keeps
 * the width it has next to a single notes column, and each extra column pushes
 * the row past the right edge of the screen (the page scrolls) instead of
 * shrinking the cells.
 *
 * The sizing lives here, not in CSS, because it depends on measured text: how
 * tall the notes are in one column is only known after layout.
 */

/** CSS custom properties carry the column geometry (see .notes-panel). */
const FALLBACK_COLUMN_WIDTH = 236;
const FALLBACK_COLUMN_GAP = 18;
/** Mirrors the .calendar-layout breakpoint where the panel moves under the grid. */
const STACKED_MAX_WIDTH = 880;
/** Breadth of the calendar/panel gap (see .calendar-layout). */
const FALLBACK_LAYOUT_GAP = 26;
/** CSS custom property that keeps the calendar from being squeezed (see CSS). */
const CALENDAR_WIDTH_PROPERTY = '--calendar-width';
/** Runaway guard only: real notes reach a handful of columns. Past this the
 *  panel grows downwards instead of producing an unbounded row. */
const MAX_COLUMNS = 24;

/**
 * Columns needed to show `contentHeight` px of notes in columns of
 * `columnHeight` px. Any overflow rounds up to a new column, so text is never
 * clipped by a short estimate; an unmeasured area keeps the plain panel.
 */
export function columnsForHeight(contentHeight: number, columnHeight: number): number {
  if (!Number.isFinite(contentHeight) || !Number.isFinite(columnHeight)) return 1;
  if (contentHeight <= 0 || columnHeight <= 0) return 1;
  return Math.max(1, Math.ceil(contentHeight / columnHeight));
}

/**
 * Height the notes may reach before a new column is needed: exactly the
 * calendar's height minus its own chrome, so notes and calendar stay the same
 * block. Room left over at the bottom of the window is not notes room — taking
 * it would make the panel taller than the calendar it sits next to.
 * A missing or unusable measurement returns 0, which keeps the plain panel.
 */
export function notesCapHeight(calendarHeight: number): number {
  if (!Number.isFinite(calendarHeight) || calendarHeight <= 0) return 0;
  return Math.floor(calendarHeight);
}

/**
 * Width the calendar card needs so the notes stay inside it: the card covers
 * whatever the widened row asks for beyond the space it naturally offers, and
 * the page (not the notes) is what scrolls. Unusable measurements leave the card
 * at its natural width.
 */
export function cardWhileNotesGrow(cardWidth: number, layoutWidth: number, rowWidth: number): number {
  if (!Number.isFinite(cardWidth) || !Number.isFinite(layoutWidth) || !Number.isFinite(rowWidth)) {
    return cardWidth;
  }
  const extra = rowWidth - layoutWidth;
  if (extra <= 0) return cardWidth;
  return cardWidth + extra;
}

/** The notes box as the columns were fitted to it, before anything is exported. */
export interface NotesBox {
  height: number;
  width: number;
  columnCount: string;
  columnGap: string;
}

/** Read the box the notes are actually laid out in right now. */
export function readNotesBox(
  area: HTMLElement,
  read: (el: HTMLElement) => Pick<CSSStyleDeclaration, 'columnCount' | 'columnGap'> = (el) =>
    getComputedStyle(el),
): NotesBox {
  const rect = area.getBoundingClientRect();
  const style = read(area);
  return {
    height: Math.round(rect.height),
    width: Math.round(rect.width),
    columnCount: style.columnCount,
    columnGap: style.columnGap,
  };
}

/**
 * Freeze the notes box for the capture clone.
 *
 * Export mode collapses the notes toolbar, so `#notes` (a flex child of the
 * panel) becomes taller inside the clone than the box its columns were fitted
 * to. The clone then refills the columns against a different height and the
 * text breaks where it never broke on screen: a note whose lines straddle the
 * boundary can end up painted over the first line of the next column.
 *
 * html-to-image copies computed styles, so the values are there, but they are
 * inline and lose to nothing: pinning them through the export stylesheet
 * (`!important`, injected by the `fontEmbedCSS` hook, like src/export-font.ts)
 * makes the exported image show the layout the user sees.
 */
export function notesExportRules(box: NotesBox): string {
  // Without a usable height there is nothing to freeze: leave the clone as
  // html-to-image laid it out rather than pinning half a box.
  if (!Number.isFinite(box.height) || box.height <= 0) return '';

  const declarations: string[] = [`height:${box.height}px !important`, `flex:0 0 ${box.height}px !important`];
  if (Number.isFinite(box.width) && box.width > 0) {
    declarations.push(`width:${box.width}px !important`);
  }
  if (box.columnCount && box.columnCount !== 'auto') {
    declarations.push(`column-count:${box.columnCount} !important`);
  }
  if (box.columnGap && box.columnGap !== 'normal') {
    declarations.push(`column-gap:${box.columnGap} !important`);
  }
  // Every block inside the notes is content-sized, but html-to-image copies the
  // `height` it computed live, and a block split between columns reports the
  // height of its fragments — not the box the clone will build. Pinned, that
  // value stops one line from being placed: the leftover line of the block is
  // then painted at the top of the next column, over the block that follows it
  // (the sheet showed "de Redes" drawn on top of "- Martes 15"). Letting the
  // blocks size themselves makes the clone fragment the text exactly like the
  // screen does. Media keeps its height.
  const resetHeights =
    '#notes :not(img):not(svg):not(video):not(canvas){height:auto !important;block-size:auto !important}';
  return `#notes{${declarations.join(';')}}${resetHeights}`;
}

function customPx(style: CSSStyleDeclaration, property: string, fallback: number): number {
  const value = Number.parseFloat(style.getPropertyValue(property));
  return Number.isFinite(value) ? value : fallback;
}

function boxPx(style: CSSStyleDeclaration, ...properties: string[]): number {
  return properties.reduce(
    (total, property) => total + (Number.parseFloat(style.getPropertyValue(property) || '0') || 0),
    0,
  );
}

/** Offscreen twin of the notes area, used to measure the text of a column. */
let probe: HTMLDivElement | null = null;

function notesProbe(): HTMLDivElement {
  if (probe?.isConnected) return probe;
  probe = document.createElement('div');
  probe.className = 'notes-area notes-probe';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);
  return probe;
}

function areaWidthFor(columns: number, columnWidth: number, gap: number): number {
  return columns * columnWidth + (columns - 1) * gap;
}

/** Back to the plain panel: its own width, growing downwards. */
function clearColumnLayout(panel: HTMLElement, area: HTMLElement): void {
  panel.style.width = '';
  panel.style.height = '';
  area.style.width = '';
  area.style.minHeight = '';
  area.style.columnCount = '';
  area.style.columnGap = '';
}

/**
 * Cap the panel to the calendar's height and add columns to the right while the
 * notes need them, widening the calendar card so they stay inside it.
 */
export function layoutNotesColumns(): void {
  const panel = document.querySelector<HTMLElement>('.notes-panel');
  const area = document.getElementById('notes');
  const gridWrap = document.querySelector<HTMLElement>('.grid-wrap');
  const layout = document.querySelector<HTMLElement>('.calendar-layout');
  const card = document.getElementById('capture-area');
  if (!panel || !area || !gridWrap || !layout) return;

  // Every pass starts from the natural panel and card, so the measurements below
  // always describe the same thing (a previous column layout would lie about
  // widths, and a widened card would feed its own width into the next pass).
  clearColumnLayout(panel, area);
  layout.style.removeProperty(CALENDAR_WIDTH_PROPERTY);
  if (card) {
    card.style.width = '';
    // Back under the stylesheet's 1192px column cap.
    card.style.maxWidth = '';
  }

  // Stacked layout (narrow window): the panel sits under the grid and grows
  // downwards again, exactly as before columns existed.
  if (window.matchMedia(`(max-width: ${STACKED_MAX_WIDTH}px)`).matches) return;

  const calendarHeight = Math.round(gridWrap.getBoundingClientRect().height);
  if (calendarHeight <= 0) return;

  const layoutGap = customPx(getComputedStyle(layout), 'column-gap', FALLBACK_LAYOUT_GAP);

  // The calendar keeps the width it gets next to a single notes column. From
  // here on its column has a floor, so a widened panel pushes the row outwards
  // instead of taking width away from the cells.
  const naturalPanelWidth = panel.getBoundingClientRect().width;
  const naturalLayoutWidth = layout.clientWidth;
  const naturalCardWidth = card ? Math.round(card.getBoundingClientRect().width) : 0;
  const calendarFloor = Math.floor(naturalLayoutWidth - naturalPanelWidth - layoutGap);
  if (calendarFloor > 0) {
    layout.style.setProperty(CALENDAR_WIDTH_PROPERTY, `${calendarFloor}px`);
  }

  const panelStyle = getComputedStyle(panel);
  const columnWidth = customPx(panelStyle, '--notes-col-width', FALLBACK_COLUMN_WIDTH);
  const gap = customPx(panelStyle, '--notes-col-gap', FALLBACK_COLUMN_GAP);
  const panelExtra = boxPx(panelStyle, 'padding-left', 'padding-right', 'border-left-width', 'border-right-width');

  // The cap is the calendar's height: notes taller than the calendar get a new
  // column, so both blocks keep the same height and read as one pair.
  const capHeight = notesCapHeight(calendarHeight);
  if (capHeight <= 0) return;
  panel.style.height = `${capHeight}px`;
  // The area must not push the panel taller than the cap.
  area.style.minHeight = '0';

  const areaStyle = getComputedStyle(area);
  const paddingY = boxPx(areaStyle, 'padding-top', 'padding-bottom');
  const paddingX = boxPx(areaStyle, 'padding-left', 'padding-right');
  const columnHeight = Math.floor(area.clientHeight - paddingY);
  // A calendar shorter than the panel's own chrome leaves no room for text; the
  // plain panel is still correct there.
  if (columnHeight <= 0) return;
  const naturalWidth = area.clientWidth - paddingX;

  // Real ink counts, not markup: a lone "<div><br></div>" is still empty.
  const empty = (area.textContent ?? '').trim() === '';
  const measure = (width: number): number => {
    if (empty || width <= 0) return 0;
    const twin = notesProbe();
    twin.style.width = `${width}px`;
    twin.innerHTML = area.innerHTML;
    return twin.getBoundingClientRect().height;
  };

  let contentHeight = measure(naturalWidth);
  let columns = 1;
  if (contentHeight > columnHeight) {
    // Extra columns are narrower than the natural panel: measure again with the
    // width they will really have before deciding how many are needed.
    contentHeight = measure(columnWidth - paddingX);
    columns = columnsForHeight(contentHeight, columnHeight);
  }

  // Past this many columns the row would be absurdly wide: the last resort is a
  // taller panel, never a squeezed calendar or text hidden behind a clip.
  const maxColumns = MAX_COLUMNS;
  if (columns > maxColumns) columns = maxColumns;

  const apply = (columnCount: number, panelHeight: number): void => {
    if (columnCount === 1) {
      // One column keeps the panel's own width, and the card its own width too.
      clearColumnLayout(panel, area);
      panel.style.height = `${Math.round(panelHeight)}px`;
      area.style.minHeight = '0';
      return;
    }
    const areaWidth = Math.round(areaWidthFor(columnCount, columnWidth, gap));
    const panelWidth = Math.round(areaWidth + panelExtra);
    area.style.width = `${areaWidth}px`;
    area.style.columnCount = String(columnCount);
    area.style.columnGap = `${gap}px`;
    panel.style.width = `${panelWidth}px`;
    panel.style.height = `${Math.round(panelHeight)}px`;
    // The card covers the widened row, so the notes never stick out of it: the
    // page (not the notes) scrolls, and the exported image keeps the columns.
    if (card) {
      const rowWidth = calendarFloor + layoutGap + panelWidth;
      const width = Math.round(cardWhileNotesGrow(naturalCardWidth, naturalLayoutWidth, rowWidth));
      const widened = width > naturalCardWidth;
      card.style.width = widened ? `${width}px` : '';
      // A widened card must be allowed past the 1192px column cap, or the
      // max-width would clamp it back and leave the notes sticking out.
      card.style.maxWidth = widened ? 'none' : '';
    }
  };

  // The panel is exactly as tall as the calendar, never taller: text that does
  // not fit in one column goes into the next one (see apply).
  const panelHeight = capHeight;

  apply(columns, panelHeight);
  // The estimate assumes no space is wasted at the end of a column. Let the
  // browser confirm: an overflowing column is text the user cannot see, so add
  // columns until the ones in use really hold everything.
  while (columns < maxColumns && area.scrollWidth > area.clientWidth + 1) {
    columns += 1;
    apply(columns, panelHeight);
  }
  // Runaway guard: only absurd content (more columns than MAX_COLUMNS, or a word
  // wider than a whole column) gives up and lets the panel grow downwards.
  let finalHeight = panelHeight;
  let guard = 0;
  while (area.scrollWidth > area.clientWidth + 1 && guard < 120) {
    guard += 1;
    finalHeight += 48;
    apply(columns, finalHeight);
  }
}

let scheduled = false;

/**
 * Coalesce layout passes: typing, resizes and every content change land on the
 * next tick. A plain timer (not requestAnimationFrame) keeps the pass from being
 * left pending when the tab is not painting.
 */
export function scheduleNotesLayout(): void {
  if (scheduled) return;
  scheduled = true;
  window.setTimeout(() => {
    scheduled = false;
    layoutNotesColumns();
  }, 0);
}

/**
 * Wire the observers that can change how many columns the notes need: the
 * calendar resizing (row count, window size) and the text itself.
 */
export function installNotesColumnLayout(): void {
  const area = document.getElementById('notes');
  const gridWrap = document.querySelector<HTMLElement>('.grid-wrap');
  if (!area || !gridWrap) return;

  area.addEventListener('input', scheduleNotesLayout);
  // Any content change (typing, paste, a month switch, a text preset) changes
  // how many columns the notes need; watching the node catches them all.
  new MutationObserver(scheduleNotesLayout).observe(area, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  new ResizeObserver(scheduleNotesLayout).observe(gridWrap);
  // Text metrics settle late (webfonts, zoom): re-measure once they do, or a
  // note measured while the fonts were still loading would be clipped.
  document.fonts?.ready.then(scheduleNotesLayout).catch(() => undefined);
  window.addEventListener('resize', scheduleNotesLayout);
  scheduleNotesLayout();
}
