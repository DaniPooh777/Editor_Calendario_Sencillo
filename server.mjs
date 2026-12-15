/**
 * Local server for the calendar editor.
 *
 * - Serves the built app from dist/.
 * - Persists app state to datos-calendario.json (next to this file), so the
 *   calendar survives browser privacy settings, InPrivate windows and origin
 *   changes. The file also rides along with the OneDrive folder backup.
 *
 * Only Node built-ins are used: no npm install needed to run it.
 */

import { createServer } from 'node:http';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, 'dist');
const DATA_FILE = join(ROOT, 'datos-calendario.json');
const PORT = Number(process.env.PORT) || 5173;
const HOST = '127.0.0.1';
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB is far beyond any real state.

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

// --- Event validation (S7): a damaged payload must never reach the disk. ----

/** True when `value` is a real calendar date in ISO YYYY-MM-DD form. */
function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/** Colors are palette hex strings like `#a8b894` (3/4/6/8 hex digits). */
function isValidColor(value) {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
}

function isPositiveInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

const RECURRENCES = new Set(['semanal', 'mensual', 'anual']);

/** Same shapes the client-side sanitizer in src/state.ts accepts. */
function isValidEvent(ev) {
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  if (typeof ev.title !== 'string' || ev.title === '') return false;
  if (!isIsoDate(ev.date)) return false;
  if (!isValidColor(ev.color)) return false;
  if (ev.time !== undefined && typeof ev.time !== 'string') return false;
  if (ev.fill !== undefined && typeof ev.fill !== 'boolean') return false;
  if (ev.noBg !== undefined && typeof ev.noBg !== 'boolean') return false;
  if (ev.endDate !== undefined && !isIsoDate(ev.endDate)) return false;
  if (ev.recurrence !== undefined && !RECURRENCES.has(ev.recurrence)) return false;
  if (ev.recurrenceUntil !== undefined && !isIsoDate(ev.recurrenceUntil)) return false;
  if (ev.recurrenceDays !== undefined) {
    if (!Array.isArray(ev.recurrenceDays)) return false;
    if (!ev.recurrenceDays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) return false;
  }
  if (ev.recurrenceInterval !== undefined && !isPositiveInt(ev.recurrenceInterval)) return false;
  if (ev.recurrenceCount !== undefined && !isPositiveInt(ev.recurrenceCount)) return false;
  return true;
}

/** Read a request body with a hard size cap. */
function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Rotate automatic backups of `dataFile` (datos-calendario.json.bak-1..3):
 * the current content moves to bak-1, the old bak-1 to bak-2, the old bak-2
 * to bak-3 and the old bak-3 is discarded. Exported so tests can drive it
 * against a scratch file; never touches more than those four paths.
 */
export async function rotateBackups(dataFile) {
  const bak = (n) => `${dataFile}.bak-${n}`;
  for (let n = 3; n >= 1; n--) {
    const from = n === 1 ? dataFile : bak(n - 1);
    if (existsSync(from)) {
      await rename(from, bak(n));
    }
  }
}

/** Write via temp file + rename so a crash can never leave a half-written state.
 *  The previous copies are rotated into datos-calendario.json.bak-1..3 first. */
async function saveStateToDisk(body) {
  await rotateBackups(DATA_FILE);
  const tmp = `${DATA_FILE}.tmp`;
  await writeFile(tmp, body, 'utf8');
  await rename(tmp, DATA_FILE);
}

async function serveStatic(res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';

  // Path-traversal guard: the resolved file must stay inside dist/.
  const candidate = resolve(join(DIST, normalize(rel)));
  if (candidate !== DIST && !candidate.startsWith(DIST + sep)) {
    send(res, 403, 'Forbidden');
    return;
  }

  if (!existsSync(join(DIST, 'index.html'))) {
    send(
      res,
      503,
      'Falta la version compilada. Ejecuta "npm run build" en la carpeta del proyecto y vuelve a abrir el calendario.',
    );
    return;
  }

  try {
    const data = await readFile(candidate);
    send(res, 200, data, MIME[extname(candidate).toLowerCase()] ?? 'application/octet-stream');
  } catch {
    send(res, 404, 'Not found');
  }
}

async function handle(req, res) {
  const url = req.url ?? '/';

  if (url.startsWith('/api/state')) {
    if (req.method === 'GET') {
      try {
        const raw = await readFile(DATA_FILE, 'utf8');
        send(res, 200, raw, 'application/json; charset=utf-8');
      } catch {
        send(res, 404, JSON.stringify({ error: 'no-state-yet' }), 'application/json; charset=utf-8');
      }
      return;
    }

    if (req.method === 'PUT') {
      try {
        const body = await readBody(req);
        const parsed = JSON.parse(body);
        if (!parsed || typeof parsed !== 'object' || typeof parsed.state !== 'object' || parsed.state === null) {
          send(res, 400, JSON.stringify({ error: 'invalid-state' }), 'application/json; charset=utf-8');
          return;
        }
        if (!Array.isArray(parsed.state.events) || !parsed.state.events.every(isValidEvent)) {
          send(res, 400, JSON.stringify({ error: 'invalid-events' }), 'application/json; charset=utf-8');
          return;
        }
        await saveStateToDisk(body);
        send(res, 204, '');
      } catch (err) {
        const status = err instanceof SyntaxError ? 400 : 500;
        send(res, status, JSON.stringify({ error: String(err?.message ?? err) }), 'application/json; charset=utf-8');
      }
      return;
    }

    send(res, 405, 'Method not allowed');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method not allowed');
    return;
  }

  await serveStatic(res, url);
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) send(res, 500, 'Internal server error');
  });
});

// Only start listening when run directly (`node server.mjs`, as the
// abrir-calendario launchers do); importing the module (tests) must not open
// a port.
const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`El puerto ${PORT} ya esta en uso: el calendario ya se esta ejecutando.`);
      process.exit(0);
    }
    console.error(err);
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    console.log(`Calendario corriendo en http://localhost:${PORT}`);
    console.log(`Los datos se guardan en: ${DATA_FILE}`);
  });
}
