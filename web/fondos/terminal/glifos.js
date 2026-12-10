// Caracteres de Terminal: el juego que elige la paleta y un atlas con cada glifo (fila 0 sin brillo, fila 1
// con brillo) para dibujar la lluvia y el contorno con drawImage: un fillText por glifo y por cuadro cuesta
// de más. La fuente es monoespaciada y del sistema, nunca de afuera.
import { crearCapa } from "../_sdk/wildwall.js";

export const FUENTE = 'Consolas, "Cascadia Mono", monospace';
/** Binario, Símbolos y Hexadecimal: uno por paleta, en el orden del manifiesto (con una paleta propia, Binario). */
const JUEGOS = ["01", "+-*/=<>|#%&$?!~^:;", "0123456789ABCDEF"];
const CONTORNO = ["-", "|", "/", "\\", "+"];
export const BLOQUE = "█";

/** El juego de caracteres de la paleta elegida. */
export function juegoDe(e, manifiesto) {
  const actual = e.paleta.join().toLowerCase();
  const i = (manifiesto.paletas ?? []).findIndex((p) => p.colores.join().toLowerCase() === actual);
  return JUEGOS[Math.max(0, i)];
}

let atlas = null;

/** Atlas del juego, el contorno, el bloque y el guion bajo en `color` (cacheado). */
export function atlasDe(e, juego, color) {
  const tam = Math.max(8, Math.round(12 * e.px)), clave = `${juego}|${color}|${tam}`;
  if (atlas?.clave === clave) return atlas;
  const chars = [...juego, ...CONTORNO, BLOQUE, "_"], pad = Math.ceil(4 * e.px);
  const w = Math.ceil(tam * 0.62) + 2 * pad, h = tam + 2 * pad;
  const capa = crearCapa(w * chars.length, h * 2), c = capa.ctx;
  c.font = `${tam}px ${FUENTE}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  chars.forEach((ch, i) => {
    c.shadowBlur = 0;
    c.fillText(ch, i * w + w / 2, h / 2);
    c.shadowColor = color;
    c.shadowBlur = 3.5 * e.px;
    c.fillText(ch, i * w + w / 2, h + h / 2);
    c.fillText(ch, i * w + w / 2, h + h / 2);
  });
  c.shadowBlur = 0;
  const indice = new Map(chars.map((ch, i) => [ch, i]));
  atlas = { clave, canvas: capa.canvas, w, h, n: juego.length, tam, indice };
  return atlas;
}

/** Qué glifo de contorno (0..4 de CONTORNO) sigue a una tangente (tx, ty); `cruz` pone un "+". En el atlas
 * van después del juego: índice A.n + k. El bloque es A.n + 5. */
export function contornoDe(tx, ty, cruz) {
  if (cruz) return 4;
  const a = ((Math.atan2(ty, tx) * 180) / Math.PI + 180) % 180;
  return a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 3 : a < 112.5 ? 1 : 2;
}

/** Dibuja el glifo `i` centrado en (x, y); fila 1 = con brillo. */
export function glifo(c, A, i, x, y, fila = 0) {
  c.drawImage(A.canvas, i * A.w, fila * A.h, A.w, A.h, x - A.w / 2, y - A.h / 2, A.w, A.h);
}
