# Desarrollo

Esta página es para quien toca el código: qué hace cada comando, cómo se guardan los datos por dentro y dónde vive cada cosa. Si solo querés usar el calendario, mirá [la guía de uso](./uso.md), y para el panorama por piezas y flujos, [la guía de arquitectura](./arquitectura.md).

## Lo que necesitas

- **Node.js 18 o superior** para la app y el build.
- **Node.js 22.18 o superior** para los tests (`npm test`), porque ejecutan TypeScript directo con el *type stripping* de Node.

## Comandos

| Comando | Qué hace |
|---------|----------|
| `npm install` | Instala las dependencias (`html-to-image`, Vite y TypeScript). |
| `npm run build` | Compila la app en `dist/` (primero `tsc`, después Vite). Es lo que sirve `server.mjs`. |
| `npm run dev` | Levanta Vite en el puerto 5173 para iterar la interfaz con recarga en caliente. |
| `npm run preview` | Sirve la compilación de `dist/` con Vite para revisarla. |
| `npm test` | Corre los tests con el runner nativo de Node (`node --test`). |

> [!IMPORTANT]
> `npm run dev` y `server.mjs` usan el mismo puerto por defecto (5173): no los corras juntos sin cambiar el puerto.
>
> Además, en modo `dev` no existe el servidor local, así que la ruta `/api/state` no responde: la app abre igual y guarda en el navegador, pero el guardado en disco falla (el cartel muestra «No se pudo guardar»). Para probar el guardado en `datos-calendario.json`, compilá con `npm run build` y arrancá con `abrir-calendario.bat` (Windows) o `./abrir-calendario.sh` (Linux), o directo:
>
> ```bash
> npm run build
> PORT=5174 node server.mjs
> ```

## Cómo está organizado

```
index.html              # Marcado base: barra superior, diálogo de evento, panel de notas
server.mjs              # Servidor local (solo módulos nativos de Node)
src/
├── main.ts             # Arranque, eventos de la interfaz, diálogo, teclado, deshacer/rehacer
├── calendar.ts         # Lógica pura de fechas, grilla, repeticiones y excepciones por fecha
├── state.ts            # Estado de la app, migraciones, persistencia y reintentos de guardado
├── render.ts           # Dibujo de casillas, eventos, leyenda y notas
├── notes-columns.ts    # Columnas del panel de notas por medición del texto
├── capture.ts          # Exportación del PNG limpio (html-to-image)
├── export-font.ts      # Fija las métricas de letra del PNG a las del vivo
├── decorations.ts      # Decoraciones SVG por estación
└── style.css           # Estilos, temas, contraste por luminancia y reglas de impresión
tests/                  # Tests con node --test (lógica pura y helpers sin navegador)
public/                 # favicon
```

Un *source map* más fino:

- **Servidor y disco**: `server.mjs` sirve `dist/` (con guarda contra *path traversal*), atiende `GET`/`PUT /api/state`, valida que el estado sea un objeto con `events` válidos (hasta 2 MB) y rota `datos-calendario.json.bak-1..3` antes de guardar.
- **Persistencia en el cliente**: `src/state.ts` combina `localStorage` con el servidor, migra datos viejos y reintenta el `PUT` con espera acotada si falla.
- **Repeticiones**: `src/calendar.ts` resuelve series semanales/mensuales/anuales, `recurrenceUntil`, tope de repeticiones y excepciones por fecha (`occurrence-overrides`).
- **Impresión**: `src/style.css` (`@media print`) deja la página 1 para el mes con la leyenda y las siguientes para las notas en A4 horizontal.
- **Captura PNG**: `src/capture.ts` con `src/export-font.ts` y `src/notes-columns.ts` para que la imagen mida igual que la pantalla.

## Tests

```bash
npm test                                   # todos
node --test tests/calendar.test.ts         # uno solo
```

Los tests cubren, entre otros: aritmética de fechas y repeticiones (`calendar`), excepciones de una serie (`occurrence-overrides`), migraciones y validación de estado (`state`), rotación de copias del servidor (`server-backup`), columnas y medición de notas (`notes-columns*`), captura PNG (`capture-*`, `export-font`, `card-centered`) y panel de notas (`notes-panel-stacked`). No levantan navegador: prueban lógica pura y helpers.

## Convenciones

- Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/) (`feat(notes):`, `fix(print):`, `docs:`).
- Las features con varios pasos llevan su documento en `odd/tasks/<nombre>.md` con la especificación (`S#`), las tareas y el registro (`Log`).
- La documentación de usuario está en español; los identificadores y comentarios del código, en inglés.
