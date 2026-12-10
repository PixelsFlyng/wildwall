// Color de la isla (la zona calma): arena húmeda, siempre con contraste de 3,2 o más contra el blanco del nombre.
import { colorCalma, mezclar, luminancia } from "../../comun/color.js";

/** pal = [arena, surco, piedra, musgo, hoja]. */
export function colorIsla(pal) {
  const k = luminancia(pal[0]) > 0.25 ? 0.7 : 0.12; // de día, la arena oscurecida hacia la piedra; de noche, casi la misma
  return colorCalma(mezclar(pal[0], pal[2], k));
}
