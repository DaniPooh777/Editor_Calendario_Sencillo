# Agent instructions

Editor Calendario Sencillo is a local-first calendar web app: vanilla TypeScript + Vite UI, and a zero-dependency Node server that serves `dist/` and persists state to `datos-calendario.json`.

## Commands

| Command | Purpose |
|---------|---------|
| `npm test` | Run the test suite with `node --test`; requires Node 22.18+ (TypeScript type stripping) |
| `npm run build` | Type-check with `tsc` and build `dist/` (the server serves `dist/`, not `src/`) |
| `npm run dev` | Vite dev server on port 5173 — UI only; `/api/state` is absent, so disk saving fails |
| `PORT=5174 node server.mjs` | Serve a built `dist/` with the local server on another port |

## Conventions

- User-facing docs and UI copy: Spanish, concise, no marketing tone (`README.md`, `docs/`).
- Code identifiers, code comments and commit messages: English.
- Commit messages: Conventional Commits (`feat(notes):`, `fix(print):`, `docs:`).
- Multi-step features get a document in `odd/tasks/<name>.md` with `## Specs` (`S#`), `## Tasks` and `## Log`.
- Tests live in `tests/` and use `node:test`: pure logic and helpers only, no browser.

## Where things live

- `src/calendar.ts` — pure date, grid and recurrence logic (including per-date exceptions).
- `src/state.ts` — app state, migrations, localStorage + server persistence and retries.
- `src/main.ts` — UI wiring, event dialog, drag and drop, keyboard, notes editing, undo/redo.
- `src/render.ts` — grid, legend and notes rendering; `src/decorations.ts` — seasonal SVGs.
- `src/notes-columns.ts` — measured notes columns; `src/capture.ts` + `src/export-font.ts` — clean PNG export.
- `src/style.css` — seasonal themes, dark mode, readable ink, print rules (`@media print`).
- `server.mjs` — serves `dist/`, handles `GET`/`PUT /api/state`, validates payloads and rotates `datos-calendario.json.bak-1..3`.
- `docs/` — user guides (`uso.md`, `instalacion.md`, `datos.md`, `problemas-comunes.md`) and contributor guides (`desarrollo.md`, `arquitectura.md`).

## Caveats

- Never test against the user's `datos-calendario.json`. Copy `dist/`, `server.mjs` and a sample data file to a temp directory and serve it on another port (`PORT=...`).
- Status copy shown in the UI («Guardando…», «Guardado», «No se pudo guardar») is asserted in tests and docs; keep all three in sync.
- When you change a command, option or user-visible message, update the matching guide in `docs/` and the README table.
