"""Suma a la app los modelos 3D que vayas dejando en modelos/arboles/3d/.

    python agregar_arboles.py

1. Alcanza con nombrar el archivo con el ID de la especie (54.glb): se renombra como su foto 2D.
2. Optimiza los que faltan (optimizar_3d.py, perfil equilibrado).
3. Genera las copias web (preparar_modelos.mjs) y agrega la especie a public/catalogo.json.
Los nombres en español salen de nombres_es.json.
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AQUI = Path(__file__).parent
ARBOLES = AQUI / "modelos" / "arboles"
ORIGEN, OPTIMIZADOS = ARBOLES / "3d", ARBOLES / "3d_optimizados"
WEB, CATALOGO = AQUI / "public" / "assets" / "arboles", AQUI / "public" / "catalogo.json"
NOMBRE_OK = re.compile(r"^\d{3}_(?!.*_(webp|simplified|meshopt)).*\.glb$")


def renombrar():
    """54.glb -> 054_Blueberry_Cake.glb. Si dos archivos son idénticos, avisa y solo toma uno."""
    vistos = {hashlib.md5(f.read_bytes()).hexdigest(): f.name for f in ORIGEN.glob("*.glb") if NOMBRE_OK.match(f.name)}
    for f in sorted(ORIGEN.glob("*.glb"), key=lambda f: (len(f.stem), f.stem)):
        if not re.fullmatch(r"\d{1,3}", f.stem):
            continue
        huella = hashlib.md5(f.read_bytes()).hexdigest()
        if huella in vistos:
            print(f"OJO: {f.name} es idéntico a {vistos[huella]}: se deja sin procesar, revisá cuál falta.")
            continue
        vistos[huella] = f.name
        foto = next(iter((ARBOLES / "2d").glob(f"{int(f.stem):03d}_*.png")), None)
        if not foto:
            print(f"OJO: no hay foto 2D con ID {f.stem}: {f.name} se deja como está.")
            continue
        destino = ORIGEN / f"{foto.stem}.glb"
        if destino.exists():   # versión nueva de un árbol que ya estaba
            destino.unlink()
            (OPTIMIZADOS / destino.name).unlink(missing_ok=True)
        f.rename(destino)
        print(f"{f.name} -> {destino.name}")


def optimizar():
    faltan = [f for f in ORIGEN.glob("*.glb") if NOMBRE_OK.match(f.name) and not (OPTIMIZADOS / f.name).exists()]
    if not faltan:
        return
    with tempfile.TemporaryDirectory() as tmp:
        entrada = Path(tmp) / "m"
        entrada.mkdir()
        for f in faltan:
            shutil.copy2(f, entrada / f.name)
        subprocess.run([sys.executable, OPTIMIZADOS / "optimizar_3d.py", entrada, "--perfil", "equilibrado"], check=True)
        for f in (Path(tmp) / "m_optimizados").glob("*.glb"):
            shutil.move(f, OPTIMIZADOS / f.name)


def catalogar():
    texto = CATALOGO.read_text(encoding="utf-8")
    es = json.loads((AQUI / "nombres_es.json").read_text(encoding="utf-8"))
    ya = {e["modelo"] for e in json.loads(texto)["especies"]}
    nuevas = []
    for f in sorted(WEB.glob("*.glb")):
        ruta = f"arboles/{f.name}"
        if ruta in ya or not NOMBRE_OK.match(f.name):
            continue
        ident, ingles = int(f.name[:3]), f.stem[4:].replace("_", " ")
        # nombres repetidos (017 y 031 son "Chinese Bamboo") se quedan con el primero
        nombres = [n for n in (es.get(str(ident)), ingles) if n and f'"{n}"' not in texto]
        bajo = re.search(r"Cake|Cupcake|Macaron|Flower|Mushroom|Rafflesia|Clover|Tulip|Lotus", ingles) and "Cake Tree" not in ingles
        nuevas.append("    " + json.dumps({"nombres": nombres, "modelo": ruta, "altura": 1.9 if bajo else 3.2}, ensure_ascii=False))
    if nuevas:
        texto = re.sub(r"\n  \]\s*\n\}\s*$", ",\n" + ",\n".join(nuevas).replace("\\", "\\\\") + "\n  ]\n}\n", texto)
        json.loads(texto)
        CATALOGO.write_text(texto, encoding="utf-8")
    print(f"catalogo.json: {len(nuevas)} especies nuevas")


renombrar()
optimizar()
subprocess.run(["node", AQUI / "preparar_modelos.mjs"], check=True)
catalogar()
