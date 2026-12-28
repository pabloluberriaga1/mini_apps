# Mi bosque en 3D

Recorrido en primera persona por tu bosque de [Forest](https://www.forestapp.cc/) (la app de concentración). Un sendero en espiral sale del claro central y recorre tu historia: cada árbol es una sesión, de la más vieja a la más nueva, y los carteles marcan cada mes.

- Apuntás a un árbol y ves especie, fecha, minutos, etiqueta y nota. Las sesiones abandonadas son árboles secos.
- Hora del día: día, atardecer y noche con luciérnagas y faroles.
- Sonido ambiente sintetizado (viento, pájaros, grillos, pasos).
- **Paseo**: te lleva solo por el sendero.
- Compu: click para mirar, WASD camina, Shift corre. Celular: joystick para caminar y arrastrar con el otro dedo para mirar.
- Trae un bosque de ejemplo para probar sin datos.

Es una sola página (`public/index.html`) con [three.js](https://threejs.org/) desde CDN. No tiene servidor ni base de datos: el archivo se lee en el navegador y se guarda solo en ese dispositivo (localStorage).

## Cargar tu bosque

1. En la app de Forest, exportá tus datos (Ajustes, tu perfil con la foto y el email, Exportar datos): te llega un archivo `.csv`.
2. En la página, **Cargar mi archivo de Forest** y elegí ese archivo.
3. Queda guardado en el navegador: la próxima vez se abre solo. **Borrar mis datos** lo elimina.

Columnas que usa el CSV: `Start Time`, `End Time`, `Tag`, `Note`, `Tree Type`, `Is Success` (se buscan por nombre). El CSV no trae la cantidad de árboles por sesión, así que cada sesión es un árbol. También se acepta un JSON con el formato de la API de Forest.

## Probar en local

```bash
cd public && python -m http.server 8000
# abrir http://localhost:8000
```

## Publicar en Firebase Hosting

Solo usa Hosting (plan gratuito alcanza).

1. Crear un proyecto en la [consola de Firebase](https://console.firebase.google.com/) (por ejemplo `bosque-3d`).
2. Desde esta carpeta:
   ```bash
   firebase login
   firebase use --add          # elegir el proyecto; crea .firebaserc
   firebase deploy --only hosting
   ```
3. Queda en `https://<id-del-proyecto>.web.app`.

## Cómo está armado

La página es `public/index.html` y el código está en `public/js/` (módulos ES, three.js desde CDN):

| Archivo | Qué hace |
|---|---|
| `main.js` | Arma el mundo (`build()`), controles, bucle, menú, carga y guardado del archivo. |
| `datos.js` | Lee el CSV/JSON de Forest (`leerArchivo`), `normalize()` y el bosque de ejemplo. |
| `trazado.js` | Genera el sendero. |
| `arboles.js` | Formas de árbol y `paletteOf()` (forma y color según el nombre de la especie, en inglés o castellano). |
| `descanso.js`, `fauna.js`, `clima.js`, `ambiente.js`, `sonido.js` | Fogatas, bancas, animales, clima, humo y sonido. |
| `mapa.js`, `cronologia.js`, `resumen.js` | Minimapa, cronología y resumen. |
| `catalogo.js` + `catalogo.json` | Modelos 3D por especie (`public/assets/arboles/`) y colores del suelo. |

La altura de cada árbol sigue los minutos de la sesión (escala logarítmica).

## Modelos 3D de los árboles

1. Guardar el modelo en `modelos/arboles/3d/` con el ID de la especie como nombre (por ejemplo `54.glb`).
2. Ejecutar `python agregar_arboles.py`: lo renombra, lo optimiza, genera la copia web y lo agrega a `public/catalogo.json`.
3. Verlo con el botón **Ver árbol** del bosque de ejemplo (o abriendo la app con `?arboles` en la dirección).

Requiere `npm install -g @gltf-transform/cli`. Los nombres en español salen de `nombres_es.json`.

En el bosque se dibujan en detalle los árboles más cercanos (la cantidad depende de la calidad) y el resto con una foto de su modelo
(`impostores.js`). El botón **Desde el cielo** muestra todo el bosque, con los años marcados y la evolución. En el mirador, **Volar** permite recorrerlo desde el aire.
Las especies sin modelo usan el árbol procedural.
