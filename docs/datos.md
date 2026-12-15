# Tus datos

Esta página cuenta dónde se guarda tu calendario y cómo llevártelo o hacer una copia de seguridad.

Se guardan en dos sitios, y los dos son tuyos:

1. **`datos-calendario.json`**, en la misma carpeta del proyecto: lo escribe el servidor local cada vez que cambias algo.
2. **El almacenamiento del navegador**, para que la app se abra al instante aunque el servidor no esté.

Si el navegador borra sus datos (o abres una ventana privada), el archivo `.json` es el que te salva: al arrancar, la app compara ambos y toma la versión más nueva.

Para hacer una copia de seguridad, copia `datos-calendario.json`. Para llevarte el calendario a otro ordenador, copia la carpeta completa junto con ese archivo.

## Copias automáticas

Antes de cada guardado, el servidor rota tres copias del archivo anterior:

- `datos-calendario.json.bak-1`: la versión inmediatamente anterior.
- `datos-calendario.json.bak-2` y `datos-calendario.json.bak-3`: las dos anteriores.

Para volver a una de ellas, cierra el calendario, borra o renombra `datos-calendario.json` y copia la copia elegida con ese nombre. Las copias están en `.gitignore`, así que no se suben al repositorio.

Si el navegador bloquea el almacenamiento (por ejemplo, en una ventana privada), la app abre igual: usa el archivo del servidor y no recuerda el último estado entre sesiones.
