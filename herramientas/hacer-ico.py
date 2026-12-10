"""Arma wildwall.ico (entradas PNG) desde assets/icono-16/32/48/256.png.
Si falta un tamaño, usa el PNG más cercano que exista."""
import struct
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ASSETS = RAIZ / "assets"
SALIDA = RAIZ / "src" / "Wildwall.App" / "Recursos" / "wildwall.ico"
TAMANOS = (16, 32, 48, 256)


def leer_png(ruta):
    datos = ruta.read_bytes()
    if datos[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{ruta.name} no es un PNG")
    return datos


def buscar(tam):
    disponibles = {}
    for ruta in ASSETS.glob("icono-*.png"):
        try:
            disponibles[int(ruta.stem.split("-")[1])] = ruta
        except ValueError:
            continue
    if not disponibles:
        raise FileNotFoundError("no hay assets/icono-<tamaño>.png")
    mejor = min(disponibles, key=lambda t: abs(t - tam))
    return disponibles[mejor]


def main():
    entradas = [(tam, leer_png(buscar(tam))) for tam in TAMANOS]
    cabecera = struct.pack("<HHH", 0, 1, len(entradas))
    directorio = b""
    cuerpo = b""
    desplazamiento = 6 + 16 * len(entradas)
    for tam, png in entradas:
        lado = 0 if tam >= 256 else tam  # 0 significa 256
        directorio += struct.pack("<BBBBHHII", lado, lado, 0, 0, 1, 32, len(png), desplazamiento + len(cuerpo))
        cuerpo += png
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_bytes(cabecera + directorio + cuerpo)
    print(f"escrito {SALIDA.name} ({len(entradas)} tamanos)")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        print(f"error: {error}")
        sys.exit(1)
