[![Banner Editor Calendario Sencillo](docs/imagenes/Banner_Github.jpg)](docs/imagenes/Banner_Github.jpg)

# Editor Calendario Sencillo

<p align="center">
  <a href="#-cómo-funciona">Cómo funciona</a> ·
  <a href="#-qué-puedes-hacer">Qué puedes hacer</a> ·
  <a href="#-empezar">Empezar</a> ·
  <a href="#-guías">Guías</a> ·
  <a href="#-estructura-del-proyecto">Estructura</a> ·
  <a href="#-tecnología">Tecnología</a> ·
  <a href="#-licencia">Licencia</a>
</p>

**Editor Calendario Sencillo** es una aplicación web para crear a mano el calendario del mes: escribes tus eventos, los pintas con colores, añades una leyenda y notas con formato, y al final copias el mes como una imagen limpia para compartirlo o imprimirlo.

Nació como agenda de la universidad —asignaturas, entregas, exámenes, horarios—, pero sirve para cualquier mes que quieras organizar a tu manera.

Todo funciona **en tu ordenador**: no hay cuentas, no hay nube y nada viaja a un servidor de terceros.

![Vista principal del Editor Calendario Sencillo: un mes de otoño con eventos de colores, notas y leyenda](docs/imagenes/captura.png)

---

## 🧭 Cómo funciona

Todo corre en tu ordenador, sin cuentas ni servicios de terceros: la interfaz vive en el navegador y un servidor local mínimo (solo módulos nativos de Node) sirve la app compilada y guarda tus datos en un archivo.

![Diagrama de arquitectura: el navegador guarda en localStorage y envía el estado con PUT /api/state a server.mjs, que valida y escribe datos-calendario.json rotando las copias .bak-1..3; del navegador salen el PNG y la impresión A4](docs/imagenes/arquitectura.svg)

- **En el navegador**: la interfaz, la lógica de fechas y repeticiones, las notas en columnas, el guardado instantáneo en `localStorage` y las salidas: el PNG con **Copiar Calendario** y la impresión A4 con `Ctrl+P`.
- **En `server.mjs`**: sirve `dist/`, atiende `GET`/`PUT /api/state`, valida lo que recibe y rota `datos-calendario.json.bak-1..3` antes de escribir.
- **En disco**: `datos-calendario.json` es la copia que sobrevive a cualquier limpieza del navegador.

El detalle de cada pieza y un mapa del código están en [la guía de arquitectura](./docs/arquitectura.md).

---

## 📋 Qué puedes hacer

| Función | Qué hace |
|---------|----------|
| **Cuadrícula mensual** | Un mes completo, de lunes a domingo, con casillas en las que puedes hacer clic |
| **Eventos** | Título, hora opcional (con selector de horas y minutos) y color. Pueden pintar toda la casilla o quedar sin fondo, solo con el texto |
| **Eventos de varios días** | Con **Hasta**, el evento se dibuja en todo el rango. Los rangos van en una franja propia, pegada arriba de la casilla |
| **Eventos que se repiten** | Cada semana (eligiendo qué días de la semana y cada cuántas semanas), cada mes (mismo día del mes) o todos los años (por ejemplo, un cumpleaños) |
| **Límite de repeticiones** | Campo **Repetir (veces)** para que una serie no siga para siempre y campo **Hasta (fecha)** para cortarla en un día concreto. Vacío = sin límite |
| **Tocar una sola fecha** | Al editar o borrar una ocurrencia, el diálogo pregunta **«¿Solo esta fecha o todas las de la serie?»**: puedes cambiar o cancelar ese día sin tocar el resto |
| **Borrar una repetición** | Con **Todas las de la serie**, desaparecen esa ocurrencia y las siguientes; las anteriores se quedan como estaban |
| **Duplicar un evento** | Botón **Duplicar** o `Ctrl+D` en el diálogo: copia título, hora y color en el día que elijas |
| **Teclado** | Flechas para recorrer las casillas, `Inicio`/`Fin` para los extremos de la semana, `Enter` para crear un evento en el día enfocado, con nombres para lectores de pantalla |
| **Arrastrar y soltar** | Mueves un evento de una casilla a otra, y los rangos se desplazan enteros. Si el evento se repite, eliges entre mover solo esa fecha o toda la serie |
| **Deshacer y rehacer** | `Ctrl+Z` revierte y `Ctrl+Shift+Z` / `Ctrl+Y` rehace, también en notas, estación y modo claro/oscuro |
| **Leyenda fija** | Una sola lista de categorías compartida por todos los meses: crear, renombrar, recolorear y borrar |
| **Pincel** | Pintas casillas con el color elegido; el `✕` significa "sin fondo" y limpia el color |
| **Notas del mes** | Bloque de notas por mes con negrita, cursiva, subrayado, tres tamaños de letra y sublistas con `Tab`; `Enter` crea la línea al mismo nivel y vaciar una línea la devuelve al nivel anterior. Cuando se llena, el texto sigue en una columna nueva a la derecha (siempre a la altura del calendario), la tarjeta se ensancha con ellas y el calendario no se encoge |
| **Estaciones** | Cuatro ambientaciones que cambian el tono del fondo, las casillas y las notas, con decoraciones pastel |
| **Modo oscuro** | Tema claro u oscuro, se guarda con el calendario |
| **Copiar calendario** | Exporta el mes como PNG limpio, sin botones ni menús, directo al portapapeles |
| **Imprimir en A4** | `Ctrl+P` imprime en dos hojas A4 horizontales: el mes con la leyenda al pie y, aparte, las notas en columnas anchas; sin barra de herramientas ni decoraciones |
| **Contraste legible** | El texto de casillas y eventos se aclara u oscurece solo según el color de fondo, también en modo oscuro |
| **Guardado con aviso** | Todo se guarda solo; un cartelito flotante dice «Guardando…», «Guardado» o «No se pudo guardar» (reintenta) sin mover la barra superior |
| **Copias automáticas** | El servidor guarda las últimas tres versiones en `datos-calendario.json.bak-1..3` |
| **Arranca siempre** | Si el navegador bloquea el almacenamiento (ventana privada), la app abre igual |

---

## 🚀 Empezar

**Necesitas:** [Node.js](https://nodejs.org/) 18 o superior y un navegador moderno.

**Windows** — en la carpeta del proyecto:

```powershell
npm install
npm run build
```

Después, doble clic en `abrir-calendario.bat`: arranca el servidor y abre el calendario en <http://localhost:5173>.

**Linux** — en la carpeta del proyecto:

```bash
npm install
npm run build
./abrir-calendario.sh --instalar    # una sola vez: deja «Calendario» en el menú de aplicaciones
```

Desde ahí lo abrís con **Calendario** en el menú, o con `./abrir-calendario.sh` si querés ver los mensajes del servidor en una terminal. El detalle de cada sistema está en [la guía de instalación](./docs/instalacion.md).

**Comprobar que anda:**

```bash
npm test
```

Si algo no arranca o no se ve como esperabas, mirá [problemas comunes](./docs/problemas-comunes.md).

---

## 📚 Guías

| Guía | Qué cubre |
|------|-----------|
| [Instalación](./docs/instalacion.md) | Lo que necesitas, la primera vez y cómo arrancarlo en Windows y en Linux |
| [Uso](./docs/uso.md) | Navegación, crear un evento, la barra superior, las notas del mes y las estaciones |
| [Tus datos](./docs/datos.md) | Dónde se guarda el calendario y cómo hacer una copia de seguridad |
| [Arquitectura](./docs/arquitectura.md) | Cómo se conectan el navegador, el servidor local y tus datos, con mapa del código |
| [Desarrollo](./docs/desarrollo.md) | Comandos, organización del código, pruebas y convenciones para tocar el proyecto |
| [Problemas comunes](./docs/problemas-comunes.md) | Qué hacer cuando el calendario no arranca o no se ve como esperabas |

---

## 📁 Estructura del proyecto

```
Editor Calendario Sencillo/
├── index.html              # Punto de entrada HTML
├── server.mjs              # Servidor local + guardado en datos-calendario.json
├── abrir-calendario.bat    # Windows: doble clic, arranca el servidor y abre el navegador
├── abrir-calendario.sh     # Linux: ejecutar, arranca el servidor y abre el navegador
├── Abrir Calendario.desktop    # Linux: entrada del menú de aplicaciones
├── Cerrar Calendario.desktop   # Linux: apaga el servidor desde el menú
├── package.json            # Dependencias y scripts
├── tsconfig.json           # Configuración de TypeScript
├── AGENTS.md               # Instrucciones para agentes que trabajan en el repo
├── .github/workflows/ci.yml  # CI: tests y build en cada push a main
├── tests/                  # Tests de la lógica de fechas (`npm test`)
├── datos-calendario.json   # Tus datos (se crea solo, no se sube al repo)
├── servidor.log            # Mensajes del servidor en modo sin ventana (se crea solo)
├── dist/                   # Versión compilada que sirve el servidor (no se sube al repo)
├── docs/
│   ├── instalacion.md      # Guía de instalación (Windows y Linux)
│   ├── uso.md              # Cómo se usa el calendario
│   ├── datos.md            # Dónde se guardan tus datos y copias
│   ├── arquitectura.md     # Cómo se conectan navegador, servidor y datos
│   ├── desarrollo.md       # Comandos, mapa del código y tests
│   ├── problemas-comunes.md
│   └── imagenes/           # Banner, captura y diagrama del README
├── public/
│   ├── favicon.svg         # Icono de la pestaña
│   └── favicon.ico
└── src/
    ├── main.ts             # Arranque y eventos de la interfaz
    ├── calendar.ts         # Lógica de fechas, cuadrícula y repeticiones (pura)
    ├── render.ts           # Dibujo de casillas, leyenda y notas
    ├── notes-columns.ts    # Columnas del panel de notas por medición del texto
    ├── state.ts            # Estado de la app y persistencia
    ├── decorations.ts      # Decoraciones SVG por estación
    ├── capture.ts          # Exportación PNG limpia
    ├── export-font.ts      # Fija las métricas de letra al exportar el PNG
    └── style.css           # Estilos y variables por estación
```

---

## 🧱 Tecnología

[Vite](https://vite.dev/) + [TypeScript](https://www.typescriptlang.org/) sin frameworks, y [html-to-image](https://github.com/bubkoo/html-to-image) para exportar el PNG. El servidor local usa solo módulos nativos de Node, sin dependencias extra.

Los tests usan el runner nativo de Node (`npm test`), también sin dependencias: Node ejecuta el TypeScript directamente. Eso necesita el soporte de *type stripping* de Node, es decir **Node 22.18 o superior** (la app y el build siguen funcionando desde Node 18).

Para tocar el código (scripts, mapa de `src/`, tests y convenciones), mirá [la guía de desarrollo](./docs/desarrollo.md).

---

## 📄 Licencia

Publicado bajo la licencia [MIT](./LICENSE): podés usar, copiar, modificar y distribuir el proyecto, conservando el aviso de copyright.

---

*Arma tu mes, píntalo a tu manera y compártelo como imagen.*
