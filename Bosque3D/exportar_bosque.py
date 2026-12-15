"""Exporta tus sesiones de Forest a bosque.json para cargarlas en Mi bosque en 3D.

Usa la API no oficial https://github.com/firesmasher231/forest-app_api

    pip install git+https://github.com/firesmasher231/forest-app_api
    python exportar_bosque.py TU_REMEMBER_TOKEN        # o con la variable FOREST_TOKEN

El token da acceso a tu cuenta de Forest: no lo subas al repo ni lo compartas.
bosque.json tampoco se sube (está en .gitignore).
"""
import dataclasses
import json
import os
import sys
from datetime import date, datetime

from forest_app import ForestClient


def a_dict(obj):
    """Pasa los objetos de la librería (dataclasses o similares) a dicts serializables."""
    if dataclasses.is_dataclass(obj):
        return {k: a_dict(v) for k, v in dataclasses.asdict(obj).items()}
    if isinstance(obj, dict):
        return {k: a_dict(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [a_dict(v) for v in obj]
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if hasattr(obj, "__dict__"):
        return {k: a_dict(v) for k, v in vars(obj).items() if not k.startswith("_")}
    return obj


def main():
    token = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("FOREST_TOKEN", "")
    if not token:
        sys.exit("Falta el token: python exportar_bosque.py TU_REMEMBER_TOKEN")
    plantas = ForestClient(token).get_plants()
    datos = [a_dict(p) for p in plantas]
    with open("bosque.json", "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1, default=str)
    print(f"Listo: {len(datos)} sesiones en bosque.json")


if __name__ == "__main__":
    main()
