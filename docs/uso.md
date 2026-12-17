# Uso

Esta página explica cómo moverte por el calendario, cómo se crean los eventos y qué hace cada herramienta de la barra superior.

## 🧭 Cómo se usa

### Navegación

| Acción | Resultado |
|--------|-----------|
| `‹` / `›` en el título | Mes anterior / siguiente |
| Haz clic en el fondo de una casilla | Crea un evento en ese día |
| Haz clic sobre un evento | Abre el diálogo para editarlo o borrarlo |
| Arrastra un evento | Lo mueves a otro día (un rango se mueve completo). Si el evento se repite, se pregunta si mueves solo esa fecha o toda la serie |
| `Ctrl+Z` | Deshace el último cambio de eventos, leyenda, notas, estación o modo claro/oscuro |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Rehace el cambio que acabas de deshacer |
| `Ctrl+P` | Prepara la impresión en A4 horizontal (ver [Imprimir en A4](#imprimir-en-a4)) |
| Haz clic en el nombre de la leyenda | Edita esa categoría |
| Haz clic en la muestra de color de la leyenda (con un color de pincel elegido) | Recolorea esa categoría con el color del pincel |

![Calendario en modo oscuro: barra superior con la estación Invierno, el pincel y Copiar Calendario, el mes de diciembre de 2026 con eventos de colores, la leyenda al pie y las notas en dos columnas](imagenes/features/modo-oscuro.png)

> Al arrastrar un evento que se repite y soltarlo en otro día, aparece la pregunta **«¿Mover solo esta fecha o todas las de la serie?»**:
>
> - **Solo esta fecha**: esa casilla queda libre y en el día nuevo aparece un evento sin repetición con el mismo título, hora, color y duración. El resto de la serie no se toca (se guarda una excepción «cancelada» para esa fecha).
> - **Todas las de la serie**: la serie entera se mueve el mismo número de días, incluidas sus excepciones.
> - **Cancelar** (o `Escape`, o clic fuera del diálogo): no se mueve nada.
>
> Un evento sin repetición se mueve directo, sin preguntar. `Ctrl+Z` deshace cualquiera de los dos movimientos.

### Manejar el calendario con el teclado

Las casillas se pueden recorrer sin mouse: pulsa `Tab` hasta entrar en la
grilla (el foco aparece en el día de hoy, o en el día 1 del mes) y muévete con
las flechas. Todo queda marcado con un borde visible mientras te mueves.

| Tecla | Resultado |
|-------|-----------|
| `←` / `→` | Un día a la izquierda / derecha |
| `↑` / `↓` | Una semana arriba / abajo |
| `Inicio` / `Fin` | Primer / último día de la semana actual |
| `Enter` | Crea un evento en la casilla enfocada (igual que el clic) |

Si llegas al borde de la grilla, el foco se queda dentro: no salta a otro mes.
El botón de la leyenda, los botones de la barra y los controles del diálogo
también se enfocan con `Tab` y muestran el mismo borde.

Las casillas y botones tienen nombres para lectores de pantalla (con la fecha
del día en cada casilla), y si tu sistema pide reducir el movimiento las
animaciones se desactivan.

### Crear un evento

En el diálogo rellenas:

- **Título** (obligatorio) y **Hora** opcional.
- **Fecha de inicio**: al crear viene rellena con el día que clickeaste y puedes cambiarla; al editar, mueve el evento a otro día sin arrastrarlo.
- **Hasta**: si el evento dura varios días, se pinta en todo el rango. Si pones una fecha anterior a la de inicio, el diálogo avisa con el mensaje **«La fecha final no puede ser anterior a la fecha de inicio.»** y no guarda nada hasta que lo corrijas.
- **Repetir**: sin repetición, **cada semana**, **cada mes** o **todos los años** (por ejemplo, un cumpleaños).
  - En modo semanal aparece **Cada (semanas)** —por ejemplo 2, para que caiga una semana sí y otra no— y los días **L M X J V S D** donde quieres que caiga.
  - **Repetir (veces)** limita la serie: 5 significa cinco ocurrencias y nada más. Vacío = para siempre.
  - **Hasta (fecha)** corta la serie el día que elijas (último día que se repite). Se puede combinar con **Repetir (veces)**; si la dejas vacía o quitas la repetición, no se guarda.
- **Color**, **Colorear toda la casilla** o **Sin fondo**.

El diálogo se adapta a su contenido: en una pantalla baja permite desplazarse
en vertical, pero nunca recorta los botones en horizontal.

> Cuando editas o **borras una ocurrencia de un evento que se repite**, el diálogo pregunta **«¿Solo esta fecha o todas las de la serie?»**:
>
> - **Solo esta fecha**: el cambio (o el borrado) vale para ese día nada más. En el evento se guarda una excepción para esa fecha —título, hora, color, duración o «cancelado»— y el resto de la serie sigue como siempre.
> - **Todas las de la serie** (la opción marcada por defecto): el cambio se aplica a toda la serie y, si **borras**, se borran esa ocurrencia y todas las siguientes: las anteriores quedan intactas. Si borras la primera, desaparece el evento entero.
>
> Las casillas de fecha y «Hasta» cambian según la opción elegida: con «Solo esta fecha» muestran el día de esa ocurrencia; con «Todas las de la serie», el inicio de la serie.

![Diálogo «Editar evento» de un evento semanal con título, hora, fechas, repetición y días de la semana, y al final la pregunta «¿Solo esta fecha o todas las de la serie?» con sus dos opciones](imagenes/features/pregunta-serie.png)

> Al editar un evento, **Duplicar** (o `Ctrl+D` con el diálogo abierto) cierra la edición y abre el diálogo de creación ya relleno con título, hora, color y opciones, sobre el mismo día: elige otro día y guarda para crear la copia. El evento original no se toca.

### Herramientas de la barra superior

| Herramienta | Para qué sirve |
|-------------|----------------|
| **Estación** | Cambia la ambientación (Primavera, Verano, Otoño, Invierno) |
| **Modo oscuro** | Alterna entre tema claro y oscuro |
| **Pincel** | Eliges un color; con `✕` limpias el color y los eventos nacen "sin fondo" |
| **Copiar Calendario** | Genera el PNG del mes y lo copia al portapapeles (si el navegador lo bloquea, lo descarga) |
| **Imprimir** (no es un botón: `Ctrl+P`) | Prepara la hoja A4 horizontal con el mes y la leyenda, y las notas aparte |

En una esquina de la ventana, un cartelito flotante avisa cómo va el
guardado automático: **«Guardando…»** mientras se envía el cambio,
**«Guardado»** cuando llegó al archivo y **«No se pudo guardar»** si falló (por
ejemplo, con el servidor cerrado; se reintenta solo). El cartelito no cambia el
tamaño de la barra superior y nunca sale en la imagen que copias ni al imprimir.

### Imprimir en A4

Al pulsar `Ctrl+P` (o **Imprimir** en el menú del navegador) el calendario se
prepara para papel A4 horizontal, sin la barra de herramientas ni las
decoraciones de la estación:

- **Página 1**: el mes completo (título, días de la semana y grilla) ocupando la
  hoja, con la leyenda al pie.
- **Página 2 y siguientes**: las notas del mes, con el título **NOTAS** y el
  texto en columnas anchas legibles; si no caben, siguen en más páginas.

![Impresión en A4 horizontal: página 1 con el mes completo y la leyenda al pie, página 2 con las notas del mes](imagenes/features/impresion-a4.png)

### Notas del mes

Cada mes tiene su propio bloque de notas, con un guion al principio de cada línea.

Cuando las notas ya no caben a lo alto, el bloque **crece hacia la derecha con
una columna nueva** en vez de estirar la página hacia abajo, y nunca aparece una
barra de desplazamiento lateral dentro del bloque: el texto se reparte como en
un periódico.

![Panel de notas del mes en tema claro, con el texto repartido en dos columnas](imagenes/features/notas-columnas.png)

Dos reglas más:

- El bloque de notas nunca es más alto que el calendario. En cuanto el texto
  pasa de esa altura, empieza una columna nueva, así que calendario y notas
  quedan siempre a la misma altura.
- El calendario no se encoge nunca. Cada columna nueva empuja las notas hacia la
  derecha, aunque se salgan por el borde de la pantalla; entonces aparece una
  barra de desplazamiento horizontal en la página para llegar a ellas. El título
  **NOTAS** y los botones de formato se quedan sobre la primera columna.
- La tarjeta del calendario acompaña a las notas: se ensancha con ellas en vez de
  dejarlas salir por fuera, y la imagen que copias incluye todas las columnas.

| Tecla / botón | Acción |
|---------------|--------|
| `N` / `C` / `S` | Negrita / Cursiva / Subrayado |
| Selector **Tamaño** | Pequeña, Normal o Grande sobre el texto seleccionado |
| `Tab` / `Shift+Tab` | Anida o desanida la línea actual (hasta 3 niveles) |
| `Enter` | Nueva línea con guion al **mismo nivel** que la actual (nunca anida ni sube de nivel) |
| Clic fuera | El texto se guarda solo |

`Enter` crea la línea nueva como hermana de la actual, con el mismo nivel y
tope 3: por más veces que pulses `Enter` en una lista anidada, el nivel no
baja solo ni se apilan unas líneas dentro de otras. Las notas viejas que se
guardaron con líneas anidadas se enderezan solas a líneas hermanas al
abrirlas, conservando el nivel de cada una.

Si borras todo el contenido de una línea (el guion incluido), la línea vuelve
sola a un nivel anterior: toma el nivel de la línea de encima cuando esa es
más superficial, o baja un nivel (nunca por debajo de 0), y la línea y el
cursor se quedan donde estaban: no se unen con la de encima. Lo mismo al
pulsar `Backspace` en una línea que ya solo tiene el guion: baja un nivel en
su sitio; cuando el nivel ya es 0, `Backspace` se comporta como siempre y
une la línea con la anterior. Así, tras borrar el salto heredado de una lista
anidada, el siguiente apartado se escribe desde el principio sin necesidad
de `Shift+Tab`.

## 🎨 Estaciones

Cada estación cambia la cara del calendario sin tocar tus eventos ni tus notas:

| Estación | Ambiente |
|----------|----------|
| 🌸 **Primavera** | Fondo verde suave, flores y mariposas |
| ☀️ **Verano** | Fondo dorado, soles, nubes y helados |
| 🍂 **Otoño** | Fondo arena, hojas y calabazas |
| ❄️ **Invierno** | Fondo azul claro, copos y regalos |

Las decoraciones se reparten sobre la cuadrícula y **no** aparecen en el PNG: la captura queda limpia, solo con tu calendario.
