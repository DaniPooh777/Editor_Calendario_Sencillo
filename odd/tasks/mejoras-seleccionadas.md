# Mejoras seleccionadas de la tabla `mejoras-calendario` — Editor de Calendario Sencillo

Objetivo: implementar las 15 filas que el usuario seleccionó en la tabla de propuestas (v4): correcciones de datos y de entrada, guardado con aviso, copias de seguridad, edición de una sola ocurrencia, teclado, accesibilidad, estética y dos funciones nuevas (duplicar evento, repetición anual / hasta fecha).
Entrega: commits work-unit en la rama `feature/mejoras-seleccionadas`, sin push ni PR salvo pedido. Tests con `npm test` (`node --test`), más build (`tsc` + `vite build`) y revisión de código donde no hay automatización DOM.

## Specs

Cada spec cita verbatim la fila aprobada de la tabla (columnas «Qué se propone» / «Explicado fácil»).

### S1 — Avisar si la fecha final queda antes del inicio
Cita: "Avisar si la fecha final queda antes del inicio"
Cita: "Si elegís una fecha final anterior a la del inicio, hoy la app descarta el rango sin decir nada y te queda un evento de un solo día. Se avisaría en el momento, con un mensaje claro en el diálogo."
- En el diálogo de evento, si `Hasta` tiene valor y es anterior a la fecha de inicio, se muestra un mensaje de error visible y el diálogo no se cierra. No se guarda el evento con el rango descartado.

### S2 — Que un evento largo repetido no se corte
Cita: "Que un evento largo repetido no se corte"
Cita: "Un evento de varios días que se repite (por ejemplo, una semana entera cada mes) hoy pierde la franja a mitad de camino si dura más que el período que se repite. Se dibujaría completo siempre."
- `occurrenceStartRaw` no limita el lookback a 7/31 días: un rango repetido se dibuja completo en todas sus fechas. El cálculo sigue siendo acotado (no un bucle abierto).

### S3 — Texto legible en modo oscuro
Cita: "Texto legible en modo oscuro"
Cita: "En modo oscuro, el texto de las casillas pintadas y de algunos eventos se ve con poco contraste, porque el color del texto no se adapta al fondo. El texto se aclararía u oscurecería solo según el color que tenga debajo."
- El texto de una celda pintada y de un evento con color se elige por la luminancia del color de fondo (oscuro sobre claro, claro sobre oscuro), también en modo oscuro; el hover de eventos sin fondo deja de ser blanco en oscuro.

### S4 — Avisar cuando un cambio no se guardó
Cita: "Avisar cuando un cambio no se guardó"
Cita: "Si cerrás la pestaña justo después de un cambio, o el servidor no está corriendo, hoy nadie te avisa de que ese último cambio no llegó al archivo. Se reintentaría y se mostraría un cartelito: «Guardado» o «No se pudo guardar»."
- El guardado pendiente se envía al cerrar la pestaña (sin esperar el debounce), un fallo se reintenta y se muestra un estado visible que distingue guardado de no guardado.

### S5 — Copias de seguridad automáticas
Cita: "Copias de seguridad automáticas"
Cita: "Antes de cada guardado, el servidor haría una copia de las últimas tres versiones del archivo. Si algo se estropea, volvés atrás sin hacer nada."
- Antes de escribir `datos-calendario.json`, el servidor rota como máximo 3 copias (`datos-calendario.json.bak-1..3`) y no acumula más.

### S6 — Que la app abra siempre, incluso en ventana privada
Cita: "Que la app abra siempre, incluso en ventana privada"
Cita: "En ventanas privadas o navegadores muy restrictivos, hoy la app puede quedar en blanco al abrir. Se arrancaría igual, solo que sin recordar el último estado entre sesiones."
- La lectura de `localStorage` al arrancar está protegida: si el navegador la bloquea, la app arranca con el estado del servidor / por defecto y no lanza error.

### S7 — Revisar los datos antes de usarlos
Cita: "Revisar los datos antes de usarlos"
Cita: "Hoy, si el archivo de datos llega dañado o con un evento a medio escribir, la app lo acepta igual. Se revisaría que cada evento tenga sentido antes de usarlo."
- Al normalizar el estado y al recibir el `PUT /api/state`, se validan los eventos (título, fecha ISO, colores y campos opcionales con su forma) y se descartan los inválidos sin romper la app.

### S8 — Cambiar solo un día de una serie
Cita: "Cambiar solo un día de una serie"
Cita: "Si un evento se repite todas las semanas y querés cambiar solo el de esta semana, hoy se edita la serie entera. Se preguntaría: «¿solo esta fecha o todas las de la serie?»."
- Al editar o borrar una ocurrencia de una serie, el diálogo pregunta «¿Solo esta fecha o todas las de la serie?» y aplica el cambio solo a esa fecha (excepción guardada en el evento) o a la serie completa.

### S9 — Cambiar la fecha de inicio sin arrastrar
Cita: "Cambiar la fecha de inicio sin arrastrar"
Cita: "Hoy la fecha de inicio de un evento solo se cambia arrastrándolo a otro día. Se agregaría un campo de fecha en el diálogo de edición."
- El diálogo de edición tiene un campo de fecha de inicio editable que reemplaza a la fecha original del evento.

### S10 — Manejar el calendario con el teclado
Cita: "Manejar el calendario con el teclado"
Cita: "Poder recorrer las casillas con las flechas del teclado, crear un evento con Enter y ver siempre dónde está el cursor. Hoy hay que hacer clic con el mouse."
- Las casillas son enfocables: flechas recorren la grilla, Enter abre el diálogo de creación en ese día, y el foco se ve siempre.

### S11 — Rehacer y deshacer todo
Cita: "Rehacer y deshacer todo"
Cita: "Además de deshacer (Ctrl+Z), poder rehacer (Ctrl+Shift+Z) y deshacer también los cambios en las notas, la estación y el modo claro/oscuro."
- `Ctrl+Z` deshace y `Ctrl+Shift+Z` / `Ctrl+Y` rehace, incluyendo notas por mes, estación y tema.

### S12 — Nombres y avisos para lectores de pantalla
Cita: "Nombres y avisos para lectores de pantalla"
Cita: "Poner nombres legibles a los botones que solo son un ícono, avisar en voz alta a los lectores de pantalla el resultado de copiar, marcar bien el foco del teclado y quitar las animaciones a quien las tenga desactivadas en su sistema."
- Botones de icono con `aria-label`, resultado de copiar en región `aria-live`, `:focus-visible` global y `prefers-reduced-motion` respetado.

### S13 — Duplicar un evento
Cita: "Duplicar un evento"
Cita: "Ctrl+D copia un evento al día que elijas, para no volver a escribir título, hora y color."
- `Ctrl+D` sobre un evento (o botón en el diálogo) duplica título, hora, color y opciones en el día que se elija.

### S14 — Repetir hasta una fecha o una vez al año
Cita: "Repetir hasta una fecha o una vez al año"
Cita: "Además de «cada X veces», poder elegir una fecha de fin para la serie, y poder repetir una vez al año (por ejemplo, un cumpleaños)."
- La repetición suma «todos los años» y una fecha de fin opcional (`recurrenceUntil`) que corta la serie, además del límite por cantidad.

### S15 — Imprimir el mes en A4
Cita: "Imprimir el mes en A4"
Cita: "Al apretar Ctrl+P, el mes saldría prolijo en una hoja A4 horizontal, sin la barra de herramientas ni las decoraciones de la estación."
- Reglas `@media print`: A4 horizontal, sin barra de herramientas ni decoraciones, el calendario y las notas completos.


### S16 — El diálogo de evento se adapta a su contenido
Cita usuario: "Hay un momento que hay tantas cosas que hay que hacer scroll. El vertical no pasa nada, el problema es el horizontal. La idea es que el rectángulo pueda variar el tamaño dependiendo de los elementos."
- El diálogo de evento no recorta contenido en horizontal: el pie con Eliminar / Duplicar / Cancelar / Guardar se ve completo (los botones envuelven si hace falta) y el ancho del diálogo se adapta al contenido dentro de un máximo del viewport. El scroll vertical sigue permitido.

### S17 — Sin línea dura entre los días de la semana y las casillas
Cita usuario: "En modo claro hay una línea negra entre los recuadros del calendario y los días de la semana. En modo oscuro lo mismo pero línea clara."
- La fila de días de la semana pierde el borde inferior grueso (var(--ink)); queda sin línea o con una línea suave acorde a las demás, igual en tema claro y oscuro.

### S18 — El cartel de guardado no agranda la barra superior
Cita usuario: "No me gusta la disposición en la que sale guardado haciendo más grande la barra superior a lo ancho."
- El estado de guardado («Guardando…» / «Guardado» / «No se pudo guardar») se muestra sin cambiar el tamaño ni el salto de línea de la barra superior (fuera del flujo, por ejemplo un cartel flotante fijo abajo a la derecha), y sigue sin salir en la captura PNG.

### S19 — Impresión: todo en una sola página A4
Cita usuario: "La sección de notas está cortada entre páginas cuando debería comenzar en la misma página, otra cosa que destro de notas se desborde (eso no cuenta ahora). Además, si el mes es muy largo se desborda en vez de quedarse en la misma página."
- Al imprimir, el calendario y las notas quedan juntos en una sola página A4 horizontal: el contenido se escala para entrar en el área imprimible (un mes de 6 semanas y las columnas de notas incluidas) en vez de cortarse entre páginas. El desborde interno de las notas queda fuera de alcance.


### S20 — Impresión: una página para el calendario y otra para las notas, bien aprovechadas
Cita usuario: "El concepto de separarlo por páginas está bien. Mi problema es con la disposición, los tamaños y la estructura de ambas imágenes."
- Página 1: solo el calendario del mes (título, fila de días y la grilla) ocupando la hoja A4 horizontal completa, sin franjas vacías enormes y con tamaños legibles. La leyenda va al pie de esta página.
- Página 2: las notas del mes (título NOTAS y texto) aprovechando el ancho de la hoja en columnas legibles; si siguen, continúan en páginas siguientes.
- Se descarta el escalado global del cartel (zoom de T10): ya no se imprime el cartel entero encogido.

### S21 — Al arrastrar un evento que se repite, preguntar si se mueve ese o todos
Cita usuario: "Quiero que si arrastro un evento que se repite a otra casila me pregunte si quiero mover ese o todos"
- Al soltar un evento con repetición en otra casilla, aparece la pregunta «¿Mover solo esta fecha o todas las de la serie?» con las dos opciones y Cancelar. «Solo esta fecha» mueve únicamente esa ocurrencia (el resto de la serie se queda donde está); «Todas las de la serie» mueve la serie entera, incluidas sus excepciones. Un evento sin repetición se sigue moviendo directo como antes.


### S22 — El Enter heredado sigue, pero al vaciar la línea se vuelve al nivel anterior
Cita usuario: "El problema es que cuando acabo de escibir las listas anidadas no puedo hacer que el siguiente apartado sea desde el principio tras borrar el Enter heredado. Quiero que el Enter heredado sigua pero que si borro toda la línea pueda volver a niveles anteriores."
- Enter sigue creando la línea nueva al mismo nivel que la anterior (comportamiento actual).
- Si esa línea se queda vacía (se borra todo su contenido, incluido el guion), su nivel vuelve al de la línea anterior si esa es más superficial, o baja un nivel si la anterior está al mismo nivel o más profunda (nunca por debajo de 0). Así el siguiente apartado se escribe desde el principio sin Shift+Tab.


### S23 — Enter hereda el mismo nivel (sin escalera) y vaciar la línea no salta a la anterior
Cita usuario: "Cada vez que doy a Enter tras haber hecho un Tab va pasando de nivel eternamente en vez de quedarse en el mismo nivel. Además cuando borro para bajar de nivel, no se queda en la misma línea sino que se pasa a la anterior."
- Enter crea la línea nueva como hermana de la actual (hijo directo de #notes) con el mismo nivel que la actual, tope 3: nunca anida un div dentro de otro ni sube de nivel sola.
- Al vaciar el contenido de una línea (borrando caracteres o con Backspace) el nivel baja según S22 pero la línea y el cursor se quedan ahí: no se fusiona con la línea anterior. Con nivel 0 y línea vacía, Backspace se comporta normal (se une a la anterior).
- Las notas guardadas con divs anidados se normalizan a líneas hermanas conservando el data-indent de cada una (tope 3).

## Tasks

- T1 · S2, S14 · `src/calendar.ts` + `tests/calendar.test.ts` (lógica pura: lookback sin tope, repetición anual, `recurrenceUntil`) · worker · commit: 409d128
- T2 · S4, S5, S6, S7 · `src/state.ts`, `server.mjs`, `tests/state.test.ts`, `tests/server-backup.test.ts` (localStorage protegido, validación de estado/eventos en cliente y en PUT, respaldo rotativo, flush/reintento de guardado) · worker · commit: 3d5c655
- T3 · S8 · `src/calendar.ts`, `src/state.ts`, `tests/occurrence-overrides.test.ts` (modelo de excepciones por fecha sobre una serie) · worker · commit: ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1364.15304
ffc04e5 — Risk item 1 (formato de datos guardado)
- T4 · S1, S9, S13, S14 · `index.html`, `src/main.ts`, `src/style.css` (diálogo: aviso de Hasta inválido, fecha de inicio, duplicar, campos de repetición anual y hasta fecha) · worker · commit: d15d92e
- T5 · S4, S8 · `src/main.ts`, `src/render.ts`, `src/index.html`, `src/style.css` (indicador de guardado y pregunta «¿Solo esta fecha o todas las de la serie?») · worker · commit: 70eacdc
- T6 · S10, S12 · `src/render.ts`, `src/main.ts`, `src/style.css`, `index.html` (teclado en la grilla, aria-label, aria-live, focus-visible, reduced-motion) · worker · commit: e912b32
- T7 · S11 · `src/main.ts` (pila de deshacer/rehacer con notas, estación y tema) · worker · commit: 06418f7
- T8 · S3, S15 · `src/style.css`, `src/render.ts` (contraste por luminancia y `@media print`) · worker · commit: b1242fe
- T9 · S16, S17, S18 · `index.html`, `src/main.ts`, `src/style.css` (diálogo adaptable, línea suave de días, cartel de guardado fuera del flujo) · worker · commit: 9f30c01
- T10 · S19 · `src/style.css`, `src/main.ts` (impresión a una sola página A4 con escala calculada) · worker · commit: a41e605
- T11 · S20 · `src/style.css`, `src/main.ts` (impresión en dos páginas: calendario con leyenda / notas) · worker · commit: ba1209b
- T12 · S21 · `src/main.ts`, `index.html`, `src/style.css`, `docs/uso.md` (pregunta al arrastrar un evento repetido) · worker · commit: 136c8bb
- T13 · S22 · `src/main.ts`, `docs/uso.md` (nivel de la línea heredada al vaciarla) · worker · commit: adbf658
- T14 · S23 · `src/main.ts`, `docs/uso.md` (Enter hermano sin escalera y vaciar sin saltar de línea) · worker · commit: 0b31cac

## Log

- L1 (usuario): "Quiero que me propongas implementaciones para el calendario, ya sea calidad de vida, funcionalidades, correcciones, estética..."
- L2 (usuario): "Quiero que las propuestas la puedan entender cualquiera y que estén explicados fácilmente"
- L3 (usuario, selección en la tabla `mejoras-calendario` v4): filas seleccionadas = `hasta-invalido, multidia-repetido, contraste-oscuro, guardado, respaldo-rotativo, localstorage-guard, validar-entrada, ocurrencia-unica, fecha-inicio, teclado-grilla, redo-undo, aria-foco, duplicar-evento, repeticion-avanzada, print`; no seleccionadas: `hora-perdida`, `ics`, `fuentes-tokens`, `performance`.
- L4 (verificación independiente de T3, `gentle-ai-verify`): veredicto PASS para S8 con dos advertencias. Advertencia 1 corregida: al resolver una ocurrencia posterior de una serie de varios días, `endDate` base quedaba absoluto (`endDate < date`); se desplaza por los mismos días que `date` (commit d41d507, test de regresión en tests/occurrence-overrides.test.ts). Advertencia 2 (título con solo espacios) es consistente con la regla de `sanitizeEvent` y se deja igual.
- L5 (cierre, 2026-12-15): las 15 filas seleccionadas quedaron implementadas y verificadas. Evidencia del padre sobre copia aislada (dist + server.mjs + copia de los datos reales en /tmp, puerto 5193, borrada al terminar): días de la semana visibles («Lunes … Domingo», 754px = ancho de la grilla, 33px de alto, sin desbordes), diálogo con «Fecha de inicio», repetición con «Todos los años» y campo «Hasta (fecha)» que aparece al elegir repetición, teclado 2027-01-12 → ArrowRight 2027-01-13 → ArrowDown 2027-01-20 y Enter abre «Nuevo evento» con 2027-01-20, y tras cambiar el tema el cartel muestra «Guardado» (aria-live=polite) mientras el servidor rota datos-calendario.json.bak-1. `npm test` 91/91, `tsc --noEmit` limpio, `vite build` OK. Los 15 S# cubiertos: S1–S15.
- L6 (usuario, revisión 2026-12-15): "Hay un momento que hay tantas cosas que hay que hacer scroll. El vertical no pasa nada, el problema es el horizontal. La idea es que el rectángulo pueda variar el tamaño dependiendo de los elementos." / "En modo claro hay una línea negra entre los recuadros del calendario y los días de la semana. En modo oscuro lo mismo pero línea clara." / "No me gusta la disposición en la que sale guardado haciendo más grande la barra superior a lo ancho." / "La sección de notas está cortada entre páginas cuando debería comenzar en la misma página, otra cosa que destro de notas se desborde (eso no cuenta ahora). Además, si el mes es muy largo se desborda en vez de quedarse en la misma página." → S16–S19, T9–T10.
- L7 (cierre de la revisión): T9 (9f30c01) y T10 (a41e605) verificados con smoke en Chromium headless. T9: diálogo 720px con pares en dos columnas y pie completo (también a 480px), borde de días 1px suave (rgb(216,205,184) claro / rgb(75,68,58) oscuro), barra superior idéntica 1192×62 antes/durante/después del cartel flotante. T10: zoom de impresión 0.865 (mes normal, 1192×714) y 0.217 (mes de 6 semanas + notas de 160 líneas, 4744×824), ambos con Page.printToPDF en 1 sola página A4 horizontal; zoom vuelve a 1 en pantalla. `npm test` 91/91 y `tsc` limpio tras cada commit.
- L8 (usuario, segunda revisión): "El concepto de separarlo por páginas está bien. Mi problema es con la disposición, los tamaños y la estructura de ambas imágenes." / "Quiero que si arrastro un evento que se repite a otra casila me pregunte si quiero mover ese o todos" → S20–S21, T11–T12.
- L9 (cierre de L8): T11 (ba1209b) revisado por el padre en capturas de las páginas impresas: página 1 = mes completo con leyenda al pie (grilla estirada, sin franja vacía), página 2 = NOTAS en dos columnas anchas legibles; PDF de 2 páginas con mes normal y con mes de 6 semanas + 40 líneas de notas. T12 (136c8bb) verificado por smoke 25/25 (simulando arrastres reales): diálogo con la pregunta exacta y tres botones, «Solo esta fecha» cancela la ocurrencia y crea una copia no repetida en el día destino, «Todas las de la serie» mueve ancla, endDate, días y claves de override por el mismo delta, Cancelar/Escape/fondo no cambian nada, evento sin repetición se mueve directo y Ctrl+Z revierte. `npm test` 91/91 y `tsc` limpio.
- L10 (usuario, revisión de la lista de prueba 2026-12-17): "El problema es que cuando acabo de escibir las listas anidadas no puedo hacer que el siguiente apartado sea desde el principio tras borrar el Enter heredado. Quiero que el Enter heredado sigua pero que si borro toda la línea pueda volver a niveles anteriores." → S22/T13. El bloque 11 (copiar e imprimir) quedó validado por el usuario con su captura de impresión (2 hojas: página 1 el mes con la leyenda al pie, página 2 las notas).
- L11 (usuario, 2026-12-17): "Cada vez que doy a Enter tras haber hecho un Tab va pasando de nivel eternamente en vez de quedarse en el mismo nivel. Además cuando borro para bajar de nivel, no se queda en la misma línea sino que se pasa a la anterior." → S23/T14. Causa observada por el padre: execCommand insertHTML anida el div nuevo dentro de la línea actual y el margen de [data-indent] se acumula por anidamiento; el Backspace de la línea vacía fusiona el div con el anterior.
- L12 (docs, 2026-12-17): README y guías puestos al día con los últimos cambios sin tocar ningún S#: README (arrastre de eventos repetidos, Enter/vaciar línea en notas, impresión en dos hojas A4, cartel de guardado flotante, lector de pantalla, estructura con `export-font.ts` y los `.desktop`), `docs/uso.md` (deshacer/rehacer con sus teclas, `Ctrl+P`, sección «Imprimir en A4», diálogo adaptable, nombres accesibles y movimiento reducido, cartel flotante), `docs/problemas-comunes.md` («No se pudo guardar» y la impresión en dos hojas).
