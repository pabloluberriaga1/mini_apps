"""Optimiza todos los .glb/.gltf de una carpeta (y subcarpetas) con glTF Transform.

Uso:   python optimizar_3d.py "C:/ruta/a/mi/carpeta" [--perfil equilibrado|maximo|calidad]
Antes: instalar Node.js (LTS) y ejecutar  npm install --global @gltf-transform/cli
Los originales no se tocan: el resultado va a <carpeta>_optimizados.
"""
import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PERFILES = {
    #               textura (px), calidad WebP, error de simplificacion
    "calidad":     (2048, 85, 0.0001),
    "equilibrado": (1024, 80, 0.0005),
    "maximo":      (512, 70, 0.002),
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("carpeta", type=Path)
    parser.add_argument("--perfil", choices=PERFILES, default="equilibrado")
    args = parser.parse_args()

    cli = shutil.which("gltf-transform")
    if not cli:
        sys.exit("No encuentro gltf-transform: npm install --global @gltf-transform/cli")

    origen = args.carpeta.resolve()
    if not origen.is_dir():
        sys.exit(f"No existe la carpeta: {origen}")
    destino = origen.parent / f"{origen.name}_optimizados"
    modelos = sorted(p for p in origen.rglob("*") if p.suffix.lower() in (".glb", ".gltf"))
    if not modelos:
        sys.exit("No hay archivos .glb ni .gltf en esa carpeta.")

    lado, calidad, error = PERFILES[args.perfil]
    total_antes = total_despues = 0
    fallidos = []

    for modelo in modelos:
        relativo = modelo.relative_to(origen)
        # Un .gltf y un .glb con el mismo nombre no deben pisarse
        nombre = modelo.stem if modelo.suffix.lower() == ".glb" else f"{modelo.stem}_gltf"
        salida = destino / relativo.parent / f"{nombre}.glb"
        salida.parent.mkdir(parents=True, exist_ok=True)

        with tempfile.TemporaryDirectory() as tmp:
            a, b = Path(tmp) / "a.glb", Path(tmp) / "b.glb"
            pasos = [
                ["resize", modelo, a, "--width", lado, "--height", lado],
                ["webp", a, b, "--quality", calidad],
                ["optimize", b, salida, "--compress", "meshopt",
                 "--texture-compress", "false", "--palette", "false",
                 "--simplify-error", error],
            ]
            try:
                for paso in pasos:
                    subprocess.run([cli, *map(str, paso)], check=True,
                                   capture_output=True, text=True,
                                   encoding="utf-8", errors="replace")
            except subprocess.CalledProcessError as e:
                fallidos.append(relativo)
                print(f"FALLO  {relativo}: {(e.stderr or e.stdout).strip()[-300:]}")
                continue

        # En un .gltf el peso real incluye .bin y texturas, que no se suman aqui
        antes, despues = modelo.stat().st_size, salida.stat().st_size
        if modelo.suffix.lower() == ".glb" and despues >= antes:
            shutil.copy2(modelo, salida)
            despues = antes
        total_antes += antes
        total_despues += despues
        print(f"OK     {relativo}: {antes / 1e6:.2f} MB -> {despues / 1e6:.2f} MB")

    print(f"\nTotal: {total_antes / 1e6:.2f} MB -> {total_despues / 1e6:.2f} MB en {destino}")
    if fallidos:
        print(f"Fallaron {len(fallidos)} archivo(s).")


if __name__ == "__main__":
    main()
