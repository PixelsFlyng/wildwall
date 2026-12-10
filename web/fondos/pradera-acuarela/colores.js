// Color de la isla de pasto (la zona calma): verde liso, siempre con contraste de 3,2 o más contra el blanco del nombre.
import { colorCalma, mezclar } from "../../comun/color.js";

/** pal = [cielo, pasto, tallo, flor, detalle]. Con la paleta Primavera da un verde cerca de #5E8F5A. */
export function colorIsla(pal) {
  return colorCalma(mezclar(pal[1], pal[2], 0.55));
}
