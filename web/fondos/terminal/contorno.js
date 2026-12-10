// El contorno de caracteres de cada isla de Terminal: una ranura cada 9 px CSS sobre la costa estable
// (e.costas), corrida 5 px hacia el agua. Quieto, cada ranura tiene su glifo tenue (horneado); el borde
// animado es un cursor de escaneo que recorre la costa y deja los glifos encendidos que se apagan, y de vez
// en cuando una ranura se apaga sola. Las fases salen de la posición y de `t`, nunca del índice.
import { puntoEn, factorCalma } from "../_sdk/wildwall.js";
import { glifo, contornoDe } from "./glifos.js";

const PASO_CSS = 9, AFUERA_CSS = 5, VUELTA_CSS = 650, ESTELA_CSS = 220;
const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
const cache = new WeakMap(); // costa → {calma, px, r: Float32Array [x, y, k, fase, f, s]...}

/** Las ranuras de una costa (cacheadas por costa y por los rects de calma). */
function ranuras(e, costa) {
  let g = cache.get(costa);
  if (g && g.calma === e.calma && g.px === e.px) return g.r;
  const px = e.px, paso = PASO_CSS * px, afuera = AFUERA_CSS * px, m = 12 * px, lista = [];
  for (let s = paso / 2; s < costa.largo; s += paso) {
    const p = puntoEn(costa, s), x = p.x + p.nx * afuera, y = p.y + p.ny * afuera;
    if (x < -m || y < -m || x > e.ancho + m || y > e.alto + m) continue;
    const f = factorCalma(e, x, y);
    if (f < 0.02) continue;
    const fase = hash(Math.round(x / px), Math.round(y / px));
    lista.push(x, y, contornoDe(-p.ny, p.nx, fase < 0.1), fase, f, s);
  }
  g = { calma: e.calma, px: e.px, r: Float32Array.from(lista) };
  cache.set(costa, g);
  return g.r;
}

const toca = (a, b, m) => a.x - m < b.x + b.w && b.x < a.x + a.w + m && a.y - m < b.y + b.h && b.y < a.y + a.h + m;

/** Los glifos quietos del contorno (en la base), solo los de las costas que tocan la caja. */
export function pintarContorno(c, e, A, brillo, caja) {
  const m = 14 * e.px;
  for (const costa of e.costas) {
    if (caja && !toca(costa.caja, caja, m)) continue;
    const r = ranuras(e, costa);
    for (let k = 0; k < r.length; k += 6) {
      if (caja && (r[k] < caja.x - m || r[k] > caja.x + caja.w + m || r[k + 1] < caja.y - m || r[k + 1] > caja.y + caja.h + m)) continue;
      c.globalAlpha = Math.min(1, 0.4 * brillo * r[k + 4]);
      glifo(c, A, A.n + r[k + 2], r[k], r[k + 1], 0);
    }
  }
  c.globalAlpha = 1;
}

/** Borde animado (W5): cursores de escaneo con su estela, y ranuras que se apagan de a una. */
export function dibujarBorde(c, e, t, mov, alfa, A, brillo, fondoEn) {
  const px = e.px, periodo = 13 - 6 * mov, estela = ESTELA_CSS * px, apagar = 0.03 + 0.05 * mov;
  const fuerza = alfa * brillo * (0.5 + 0.5 * mov);
  for (const costa of e.costas) {
    const r = ranuras(e, costa);
    if (!r.length) continue;
    const n = Math.max(1, Math.round(costa.largo / (VUELTA_CSS * px))), tramo = costa.largo / n;
    const cx = costa.caja.x + costa.caja.w / 2, cy = costa.caja.y + costa.caja.h / 2;
    const cursor = fract(t / periodo + hash(Math.round(cx / px), Math.round(cy / px))) * tramo, largoEstela = Math.min(estela, tramo * 0.7);
    for (let k = 0; k < r.length; k += 6) {
      const d = (((cursor - r[k + 5]) % tramo) + tramo) % tramo;
      if (d < largoEstela) {
        c.globalAlpha = Math.min(1, fuerza * r[k + 4] * (1 - d / largoEstela) ** 1.6);
        glifo(c, A, A.n + r[k + 2], r[k], r[k + 1], 1);
      } else if (hash(r[k + 3] * 97, Math.floor(t / 0.9 + r[k + 3] * 7)) < apagar) {
        c.globalAlpha = 0.8 * alfa;
        c.fillStyle = fondoEn(r[k], r[k + 1]);
        c.fillRect(r[k] - A.tam * 0.32, r[k + 1] - A.tam * 0.42, A.tam * 0.64, A.tam * 0.84);
      }
    }
    // el cursor: un bloque en la punta de cada tramo
    for (let j = 0; j < n; j++) {
      const p = puntoEn(costa, cursor + j * tramo), x = p.x + p.nx * AFUERA_CSS * px, y = p.y + p.ny * AFUERA_CSS * px;
      const f = factorCalma(e, x, y);
      if (f <= 0.02) continue;
      c.globalAlpha = Math.min(1, 0.9 * alfa * f * (0.6 + 0.4 * mov));
      glifo(c, A, A.n + 5, x, y, 1);
    }
  }
  c.globalAlpha = 1;
}
