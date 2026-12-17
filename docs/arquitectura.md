# Arquitectura

Esta guía cuenta cómo se conectan las piezas del calendario para que puedas ubicar cualquier cambio rápido. Si recién empezás a tocar el código, mirá antes [Desarrollo](./desarrollo.md).

![Diagrama de arquitectura: el navegador guarda en localStorage y envía el estado con PUT /api/state a server.mjs, que valida y escribe datos-calendario.json rotando las copias .bak-1..3; del navegador salen el PNG y la impresión A4](imagenes/arquitectura.svg)

## Tres piezas y ninguna dependencia de servidor

1. **El navegador** (Vite + TypeScript, sin frameworks): toda la interfaz, la lógica de fechas, las notas, el estado y la exportación.
2. **`server.mjs`** (solo módulos nativos de Node): sirve `dist/` y expone `GET`/`PUT /api/state`.
3. **`datos-calendario.json`** en la carpeta del proyecto: la copia que sobrevive a cualquier limpieza del navegador, más sus tres copias `.bak-1..3`.

No hay base de datos, ni cuentas, ni llamadas a terceros.

## Arranque

1. `src/main.ts` arranca y pide el estado con `loadStateSmart()` ([`src/state.ts:293`](../src/state.ts)).
2. Se leen las dos copias: `localStorage` (con `savedAt`) y el servidor con `GET /api/state` ([`src/state.ts:260`](../src/state.ts)).
3. Gana la más nueva. Si gana `localStorage`, se empuja al disco en el momento para curar la copia vieja; si el navegador bloquea el almacenamiento (ventana privada), la app sigue con el archivo del servidor.
4. `normalizeState()` migra formatos viejos antes de dibujar nada: leyendas por mes que pasan a una sola lista fija, notas viejas que pasan a líneas hermanas con su nivel, etc.
5. Se pinta todo con `renderAll()` ([`src/render.ts:342`](../src/render.ts)) y se aplican estación, tema y decoraciones.

## Estado y guardado

Cada cambio llama a `saveState()` ([`src/state.ts:399`](../src/state.ts)):

- **Inmediato**: escribe en `localStorage` con la marca `savedAt` (clave `editor-calendario-v1`).
- **Diferido 250 ms** (`SERVER_PUSH_DEBOUNCE_MS`, [`src/state.ts:73`](../src/state.ts)): envía `PUT /api/state` con `{ savedAt, state }`.
- **Reintentos acotados**: hasta 3 intentos con espera de 400 ms × intento (`MAX_PUSH_ATTEMPTS`, [`src/state.ts:334`](../src/state.ts)); si todos fallan avisa **«No se pudo guardar»** y olvida la última copia empujada para que el próximo cambio reintente.
- **Al cerrar o esconder la pestaña**: `flushPendingSave()` ([`src/state.ts:390`](../src/state.ts)) manda lo que quedó en la cola.

Del lado del servidor, `handle()` ([`server.mjs:159`](../server.mjs)) atiende `/api/state`:

- `GET` devuelve el archivo tal cual (o `404` con `no-state-yet`).
- `PUT` valida que el cuerpo sea un objeto con `state`, que `state.events` sea una lista de eventos válidos y que no supere 2 MB ([`server.mjs:173`](../server.mjs)). Si algo no cierra responde `400` sin tocar el disco.
- `saveStateToDisk()` ([`server.mjs:124`](../server.mjs)) rota las copias: lo actual pasa a `.bak-1`, `.bak-2` a `.bak-3`, y lo nuevo se escribe en `datos-calendario.json` (escritura atómica con archivo temporal).
- El resto de las rutas sirve `dist/` con guarda contra *path traversal* ([`server.mjs:131`](../server.mjs)).

El cartel de la barra se alimenta de `onSaveStatus()` ([`src/state.ts:316`](../src/state.ts)): «Guardando…», «Guardado» o «No se pudo guardar». El elemento lleva `data-export-exclude`, así que no sale en el PNG ni en la impresión.

## Fechas y repeticiones

`src/calendar.ts` es lógica pura y es donde vive todo lo difícil:

- `getMonthGrid()` ([`src/calendar.ts:320`](../src/calendar.ts)) arma la grilla de lunes a domingo con celdas antes y después del mes.
- `recurrenceLimit()` ([`src/calendar.ts:176`](../src/calendar.ts)) calcula cuántas ocurrencias tiene una serie (tope de veces, `recurrenceUntil` o fin del rango).
- `resolveOccurrence()` ([`src/calendar.ts:287`](../src/calendar.ts)) responde si un evento cae en un día dado y con qué rango, aplicando las **excepciones por fecha**: cada ocurrencia puede cambiar título, hora, color o duración, o estar cancelada, sin tocar el resto de la serie.
- Las series semanales eligen días y cada cuántas semanas; las mensuales caen en el mismo día del mes; las anuales repiten el mismo día y mes.

## Interfaz y render

- `src/main.ts` ([`src/main.ts:1`](../src/main.ts)) cablea todo lo interactivo: crear/editar/duplicar/borrar eventos, el diálogo y sus campos de repetición, la pregunta «¿Solo esta fecha o todas las de la serie?», el arrastre de eventos (con la variante de serie), el teclado en la grilla, la barra, las notas, el historial de deshacer/rehacer y el modo oscuro.
- `src/render.ts` pinta título, días, pincel, casillas, leyenda y notas. `readableInk()` ([`src/render.ts:38`](../src/render.ts)) elige texto claro u oscuro según la luminancia del fondo.
- `src/style.css` tiene las variables de cada estación, las reglas de tema oscuro, `prefers-reduced-motion` ([`src/style.css:1189`](../src/style.css)) y las reglas `@media print` ([`src/style.css:1208`](../src/style.css)).
- `src/decorations.ts` genera las decoraciones SVG de cada estación (`renderDecorations()`, [`src/decorations.ts:134`](../src/decorations.ts)).

## Notas en columnas

`src/notes-columns.ts` mide el texto real para repartirlo como un periódico:

- `columnsForHeight()` ([`src/notes-columns.ts:37`](../src/notes-columns.ts)) calcula cuántas columnas hacen falta para que las notas nunca superen la altura del calendario.
- `notesCapHeight()` ([`src/notes-columns.ts:50`](../src/notes-columns.ts)) fija ese tope según la altura de la tarjeta.
- `layoutNotesColumns()` ([`src/notes-columns.ts:178`](../src/notes-columns.ts)) reparte los renglones en columnas y `scheduleNotesLayout()` ([`src/notes-columns.ts:321`](../src/notes-columns.ts)) lo agenda tras cada cambio.
- `notesExportRules()` ([`src/notes-columns.ts:108`](../src/notes-columns.ts)) reproduce esa geometría en el PNG exportado.

El editor de notas mantiene cada línea como `div` hermano con `data-indent` (hasta 3 niveles): los helpers `normalizeNoteLines()` y `demoteEmptyNoteLine()` ([`src/main.ts:1114`](../src/main.ts), [`src/main.ts:1193`](../src/main.ts)) implementan las reglas de `Enter` y de vaciar una línea.

## Captura PNG e impresión

- `src/capture.ts` → `copyCalendarImage()` ([`src/capture.ts:13`](../src/capture.ts)): activa el modo exportación (oculta lo que lleva `data-export-exclude`), mide las notas, genera el PNG con `html-to-image` y lo copia al portapapeles; si el navegador lo bloquea, lo descarga.
- `src/export-font.ts` sella el tamaño de letra de cada elemento (`stampFontSizes()`, [`src/export-font.ts:38`](../src/export-font.ts)) y pasa una hoja de estilos con `fontEmbedCSS` para que el clon mida igual que la pantalla y los cortes de línea no cambien.
- **Impresión**: no hay código de impresión; todo es CSS en `src/style.css` (`@media print`, [`src/style.css:1208`](../src/style.css)). Oculta barra y decoraciones, y deja la hoja 1 para el mes con la leyenda al pie y las siguientes para las notas en columnas.

## Mapa del código

| Archivo | Responsabilidad | Puntos clave |
|---------|-----------------|--------------|
| `index.html` | Marcado base: barra, diálogo, panel de notas | `data-export-exclude`, `aria-live` del guardado |
| `server.mjs` | Servidor local, validación y copias | `handle()` :159, `saveStateToDisk()` :124, `serveStatic()` :131 |
| `src/main.ts` | Interfaz, diálogo, teclado, historial | `pushUndo()` :93, `openEditDialog()` :466, `moveSingleOccurrence()` :852, `normalizeNoteLines()` :1114 |
| `src/calendar.ts` | Fechas, grilla y repeticiones (pura) | `recurrenceLimit()` :176, `resolveOccurrence()` :287, `getMonthGrid()` :320 |
| `src/state.ts` | Estado, migraciones y persistencia | `loadStateSmart()` :293, `pushToServer()` :343, `saveState()` :399 |
| `src/render.ts` | Dibujo de casillas, leyenda y notas | `readableInk()` :38, `renderGrid()` :180, `renderAll()` :342 |
| `src/notes-columns.ts` | Columnas de notas por medición | `columnsForHeight()` :37, `layoutNotesColumns()` :178 |
| `src/capture.ts` | Exportación PNG | `copyCalendarImage()` :13 |
| `src/export-font.ts` | Métricas de letra del PNG | `stampFontSizes()` :38, `fontFixRules()` :28 |
| `src/decorations.ts` | Decoraciones por estación | `renderDecorations()` :134 |
| `src/style.css` | Temas, contraste e impresión | `prefers-reduced-motion` :1189, `@media print` :1208 |

## Flujos típicos

- **Crear o editar un evento**: `main.ts` valida los campos, guarda en el estado (con *snapshot* previo para deshacer), `commit()` persiste y repinta; `saveState()` empuja al disco.
- **Arrastrar un evento repetido**: al soltar se guarda el movimiento pendiente y se pregunta «¿Mover solo esta fecha o todas las de la serie?». «Solo esta fecha» cancela la ocurrencia original y crea una copia sin repetición en el destino; «Todas las de la serie» desplaza el ancla, el `endDate` y las claves de excepción por el mismo delta.
- **Copiar el mes**: `copyCalendarImage()` arma el PNG limpio con las columnas de notas y lo deja en el portapapeles.
- **Imprimir**: `Ctrl+P` dispara las reglas `@media print`; sin JavaScript de por medio salen dos hojas A4 horizontales.
