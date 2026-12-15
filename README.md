[![Banner Editor Calendario Sencillo](docs/imagenes/Banner_Github.jpg)](docs/imagenes/Banner_Github.jpg)

# Editor Calendario Sencillo

<p align="center">
  <a href="#-qué-puedes-hacer">Qué puedes hacer</a> ·
  <a href="#-empezar">Empezar</a> ·
  <a href="#-guías">Guías</a> ·
  <a href="#-estructura-del-proyecto">Estructura</a> ·
  <a href="#-tecnología">Tecnología</a>
</p>

**Editor Calendario Sencillo** es una aplicación web para crear a mano el calendario del mes: escribes tus eventos, los pintas con colores, añades una leyenda y notas con formato, y al final copias el mes como una imagen limpia para compartirlo o imprimirlo.

Nació como agenda de la universidad —asignaturas, entregas, exámenes, horarios—, pero sirve para cualquier mes que quieras organizar a tu manera.

Todo funciona **en tu ordenador**: no hay cuentas, no hay nube y nada viaja a un servidor de terceros.

![Vista principal del Editor Calendario Sencillo: un mes de otoño con eventos de colores, notas y leyenda](docs/imagenes/captura.png)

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
| **Teclado** | Flechas para recorrer las casillas, `Inicio`/`Fin` para los extremos de la semana, `Enter` para crear un evento en el día enfocado |
| **Arrastrar y soltar** | Mueves un evento de una casilla a otra, y los rangos se desplazan enteros |
| **Deshacer y rehacer** | `Ctrl+Z` revierte y `Ctrl+Shift+Z` / `Ctrl+Y` rehace, también en notas, estación y modo claro/oscuro |
| **Leyenda fija** | Una sola lista de categorías compartida por todos los meses: crear, renombrar, recolorear y borrar |
| **Pincel** | Pintas casillas con el color elegido; el `✕` significa "sin fondo" y limpia el color |
| **Notas del mes** | Bloque de notas por mes con negrita, cursiva, subrayado, tres tamaños de letra y sublistas con `Tab`; cuando se llena, el texto sigue en una columna nueva a la derecha (siempre a la altura del calendario), la tarjeta se ensancha con ellas y el calendario no se encoge |
| **Estaciones** | Cuatro ambientaciones que cambian el tono del fondo, las casillas y las notas, con decoraciones pastel |
| **Modo oscuro** | Tema claro u oscuro, se guarda con el calendario |
| **Copiar calendario** | Exporta el mes como PNG limpio, sin botones ni menús, directo al portapapeles |
| **Imprimir en A4** | `Ctrl+P` deja el mes listo en una hoja A4 horizontal, sin barra de herramientas ni decoraciones |
| **Contraste legible** | El texto de casillas y eventos se aclara u oscurece solo según el color de fondo, también en modo oscuro |
| **Guardado con aviso** | Todo se guarda solo; un cartelito dice «Guardando…», «Guardado» o «No se pudo guardar» (reintenta) |
| **Copias automáticas** | El servidor guarda las últimas tres versiones en `datos-calendario.json.bak-1..3` |
| **Arranca siempre** | Si el navegador bloquea el almacenamiento (ventana privada), la app abre igual |

---

## 🚀 Empezar

1. Descarga o clona la carpeta del proyecto.
2. Ejecuta `npm install` en la carpeta del proyecto para instalar las dependencias.
3. Ejecuta `npm run build` para compilar la app en `dist/`.
4. Arranca el calendario: en **Windows**, haz doble clic en `abrir-calendario.bat`; en **Linux**, mira [la guía de instalación](./docs/instalacion.md).

---

## 📚 Guías

| Guía | Qué cubre |
|------|-----------|
| [Instalación](./docs/instalacion.md) | Lo que necesitas, la primera vez y cómo arrancarlo en Windows y en Linux |
| [Uso](./docs/uso.md) | Navegación, crear un evento, la barra superior, las notas del mes y las estaciones |
| [Tus datos](./docs/datos.md) | Dónde se guarda el calendario y cómo hacer una copia de seguridad |
| [Problemas comunes](./docs/problemas-comunes.md) | Qué hacer cuando el calendario no arranca o no se ve como esperabas |

---

## 📁 Estructura del proyecto

```
Editor Calendario Sencillo/
├── index.html              # Punto de entrada HTML
├── server.mjs              # Servidor local + guardado en datos-calendario.json
├── abrir-calendario.bat    # Windows: doble clic, arranca el servidor y abre el navegador
├── abrir-calendario.sh     # Linux: ejecutar, arranca el servidor y abre el navegador
├── package.json            # Dependencias y scripts
├── tsconfig.json           # Configuración de TypeScript
├── tests/                  # Tests de la lógica de fechas (`npm test`)
├── datos-calendario.json   # Tus datos (se crea solo, no se sube al repo)
├── servidor.log            # Mensajes del servidor en modo sin ventana (se crea solo)
├── dist/                   # Versión compilada que sirve el servidor (no se sube al repo)
├── docs/
│   └── imagenes/           # Banner y captura del README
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
    └── style.css           # Estilos y variables por estación
```

---

## 🧱 Tecnología

[Vite](https://vite.dev/) + [TypeScript](https://www.typescriptlang.org/) sin frameworks, y [html-to-image](https://github.com/bubkoo/html-to-image) para exportar el PNG. El servidor local usa solo módulos nativos de Node, sin dependencias extra.

Los tests usan el runner nativo de Node (`npm test`), también sin dependencias: Node ejecuta el TypeScript directamente. Eso necesita el soporte de *type stripping* de Node, es decir **Node 22.18 o superior** (la app y el build siguen funcionando desde Node 18).

---

*Arma tu mes, píntalo a tu manera y compártelo como imagen.*
