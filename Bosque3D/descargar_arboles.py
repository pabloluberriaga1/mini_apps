"""Descarga las imágenes 2D de todos los árboles listados en arboles_forest.pdf
a modelos/arboles/2d/<id>_<nombre>.png

    pip install pypdf
    python descargar_arboles.py
"""
import re
import urllib.request
from pathlib import Path

from pypdf import PdfReader

BASE = "https://forest-ops-assets.seekrtech.com/library/trees/tree_type_{}.png"
AQUI = Path(__file__).parent
DESTINO = AQUI / "modelos" / "arboles" / "2d"
FILA = re.compile(r"^(\d+)\s+(.+?)\s+https?://\S+\s+\d\s+\S+$")

# 1) leer id y nombre de cada fila del PDF
arboles = []
for pagina in PdfReader(AQUI / "arboles_forest.pdf").pages:
    for linea in pagina.extract_text().splitlines():
        m = FILA.match(linea.strip())
        if m:
            arboles.append((int(m.group(1)), m.group(2)))

DESTINO.mkdir(parents=True, exist_ok=True)
print(f"{len(arboles)} árboles en el PDF")

# 2) el for que descarga cada uno
fallidos = []
for id_, nombre in arboles:
    limpio = re.sub(r"[^\w\-]+", "_", nombre).strip("_")
    archivo = DESTINO / f"{id_:03d}_{limpio}.png"
    if archivo.exists():
        continue
    try:
        req = urllib.request.Request(BASE.format(id_), headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            archivo.write_bytes(r.read())
        print("ok  ", archivo.name)
    except Exception as e:
        print("FALLÓ", id_, nombre, e)
        fallidos.append((id_, nombre))

print(f"Listo: {len(arboles) - len(fallidos)} descargados, {len(fallidos)} fallidos")
