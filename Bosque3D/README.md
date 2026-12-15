# Mi bosque en 3D

Recorrido en primera persona por tu bosque de [Forest](https://www.forestapp.cc/) (la app de concentración). Un sendero en espiral sale del claro central y recorre tu historia: cada árbol es una sesión, de la más vieja a la más nueva, y los carteles marcan cada mes.

- Apuntás a un árbol y ves especie, fecha, minutos, etiqueta y nota. Las sesiones abandonadas son árboles secos.
- Hora del día: día, atardecer y noche con luciérnagas y faroles.
- Sonido ambiente sintetizado (viento, pájaros, grillos, pasos).
- **Paseo**: te lleva solo por el sendero.
- Compu: click para mirar, WASD camina, Shift corre. Celular: joystick para caminar y arrastrar con el otro dedo para mirar.
- Trae un bosque de ejemplo para probar sin datos.

Es una sola página (`public/index.html`) con [three.js](https://threejs.org/) desde CDN. No tiene base de datos: el `bosque.json` se lee en el navegador y no se sube a ningún lado.

## Sacar tu bosque.json

Forest no tiene API oficial; se usa la no oficial [firesmasher231/forest-app_api](https://github.com/firesmasher231/forest-app_api).

1. Conseguir el `remember_token`: instalar la extensión de Chrome de Forest, iniciar sesión, abrir DevTools → Network, plantar un árbol y buscar la cookie `remember_token` en el pedido a `/api/v1/plants`.
2. Exportar:
   ```bash
   pip install git+https://github.com/firesmasher231/forest-app_api
   python exportar_bosque.py TU_REMEMBER_TOKEN
   ```
3. En la página, **Cargar bosque.json**.

El token da acceso a tu cuenta: no lo subas ni lo compartas. `bosque.json` está en `.gitignore`.

La página acepta una lista de sesiones con el formato de `get_plants()` (`start_time`, `end_time`, `tree_type_gid`, `is_success`, `trees`, `tag`, `note`) o con campos simples (`start`, `minutes`, `species`, `tag`, `note`, `ok`, `trees`, `dead`).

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

Todo está en `public/index.html`, por secciones:

| Sección | Qué hace |
|---|---|
| datos | `normalize()` lleva cualquier JSON de Forest al formato interno; `demoPlants()` arma el bosque de ejemplo. |
| geometría low-poly | Modelos de árbol por forma (`round`, `cone`, `flower`, `bush`, `cactus`, `palm`, `mush`, `dead`). |
| `paletteOf()` | Elige forma y colores según el nombre de la especie (en inglés o castellano). |
| mundo | Terreno, sendero en espiral, árboles con datos (instanciados), pasto, flores, piedras y carteles por mes. |
| hora del día / sonido | Cielo, luces, niebla y audio con Web Audio. |
| controles / bucle | Movimiento, paseo automático y el árbol que estás mirando. |

Para sumar una especie nueva con forma propia: agregar su nombre a la regex correspondiente en `paletteOf()` o crear una forma nueva en `B` y elegirla ahí.
