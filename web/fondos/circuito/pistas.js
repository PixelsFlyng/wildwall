// Pistas de Circuito. Se trazan una vez sobre una grilla (rectas y a 45°, sin cruzarse), sin mirar las
// islas: dependen solo del tamaño, la semilla y la densidad. Después se cortan contra el campo de ahora:
// cada pista queda en tramos sobre la placa libre, con una vía donde termina o donde la corta una isla.
// Así un rehorneado por zonas da lo mismo que el horneado entero afuera de las zonas.
import { crearAzar, muestrear } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

export const GRILLA_CSS = 16, LIBRE_CSS = 15;
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const TAU = Math.PI * 2;

let trazado = null; // {clave, lista: [Int16Array [i0, j0, i1, j1, ...]], g}

/** Las pistas de la grilla (cacheadas por tamaño, semilla y densidad). */
export function trazar(e, v) {
  const g = GRILLA_CSS * e.px, cols = Math.ceil(e.ancho / g) + 1, filas = Math.ceil(e.alto / g) + 1;
  const densidad = (v.pistas ?? 50) / 100, clave = `${cols}x${filas}|${e.semilla}|${densidad}|${g}`;
  if (trazado?.clave === clave) return trazado;
  const azar = crearAzar((e.semilla | 0) + 4421), ocupado = new Uint8Array(cols * filas), diagonales = new Set();
  const lista = [], intentos = Math.round(cols * filas * (0.03 + 0.17 * densidad));
  for (let n = 0; n < intentos; n++) {
    let i = azar.entero(0, cols - 1), j = azar.entero(0, filas - 1);
    if (ocupado[j * cols + i]) continue;
    let d = azar.sig() < 0.7 ? azar.elegir([0, 2, 4, 6]) : azar.elegir([1, 3, 5, 7]);
    const largo = azar.entero(5, 14 + Math.round(30 * densidad)), nodos = [i, j];
    ocupado[j * cols + i] = 1;
    for (let k = 0; k < largo; k++) {
      if (azar.sig() < 0.2) d = (d + (azar.sig() < 0.5 ? 1 : 7)) % 8;
      const [dx, dy] = DIRS[d], ni = i + dx, nj = j + dy;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= filas || ocupado[nj * cols + ni]) break;
      if (dx && dy) {
        const cruce = `${Math.min(i, ni)},${Math.min(j, nj)}`;
        if (diagonales.has(cruce)) break;
        diagonales.add(cruce);
      }
      i = ni; j = nj;
      ocupado[j * cols + i] = 1;
      nodos.push(i, j);
    }
    if (nodos.length >= 6) lista.push(Int16Array.from(nodos));
  }
  trazado = { clave, lista, g };
  return trazado;
}

/**
 * Los tramos libres de cada pista con el campo de ahora: [{pista, pts: Float32Array [x, y, ...], largo,
 * caja}], y las vías [x, y, ...] en sus puntas.
 */
export function cortar(e, t) {
  const libre = LIBRE_CSS * e.px, tramos = [], vias = [];
  const cerrar = (pista, pts) => {
    if (pts.length < 4) return;
    let largo = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < pts.length; k += 2) {
      if (k) largo += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
      x0 = Math.min(x0, pts[k]); y0 = Math.min(y0, pts[k + 1]); x1 = Math.max(x1, pts[k]); y1 = Math.max(y1, pts[k + 1]);
    }
    tramos.push({ pista, pts: Float32Array.from(pts), largo, caja: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } });
    vias.push(pts[0], pts[1], pts[pts.length - 2], pts[pts.length - 1]);
  };
  t.lista.forEach((nodos, pista) => {
    let pts = [];
    for (let k = 0; k < nodos.length; k += 2) {
      const x = nodos[k] * t.g, y = nodos[k + 1] * t.g;
      if (e.campo && muestrear(e.campo, x, y) < libre) { cerrar(pista, pts); pts = []; } else pts.push(x, y);
    }
    cerrar(pista, pts);
  });
  return { tramos, vias };
}

const toca = (a, b, m) => a.x - m < b.x + b.w && b.x < a.x + a.w + m && a.y - m < b.y + b.h && b.y < a.y + a.h + m;

/** Dibuja los tramos y las vías (todo, o solo lo que toca la caja). */
export function pintarPistas(c, e, pal, red, caja) {
  const [placa, pistas, , claro] = pal, px = e.px, m = 6 * px;
  c.lineWidth = 2 * px;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = conAlfa(pistas, 0.42);
  c.beginPath();
  for (const tr of red.tramos) {
    if (caja && !toca(tr.caja, caja, m)) continue;
    c.moveTo(tr.pts[0], tr.pts[1]);
    for (let k = 2; k < tr.pts.length; k += 2) c.lineTo(tr.pts[k], tr.pts[k + 1]);
  }
  c.stroke();
  // vías: anillo de cobre con su agujero
  const anillo = conAlfa(mezclar(pistas, claro, 0.35), 0.7), r = 3.2 * px;
  c.fillStyle = anillo;
  c.beginPath();
  for (let k = 0; k < red.vias.length; k += 2) {
    const x = red.vias[k], y = red.vias[k + 1];
    if (caja && (x < caja.x - m || x > caja.x + caja.w + m || y < caja.y - m || y > caja.y + caja.h + m)) continue;
    c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU);
  }
  c.fill();
  c.fillStyle = mezclar(placa, "#000000", 0.3);
  c.beginPath();
  for (let k = 0; k < red.vias.length; k += 2) {
    const x = red.vias[k], y = red.vias[k + 1];
    if (caja && (x < caja.x - m || x > caja.x + caja.w + m || y < caja.y - m || y > caja.y + caja.h + m)) continue;
    c.moveTo(x + r * 0.45, y); c.arc(x, y, r * 0.45, 0, TAU);
  }
  c.fill();
}

/** Punto a `s` px del comienzo de un tramo. */
export function puntoTramo(tr, s) {
  const p = tr.pts;
  for (let k = 2; k < p.length; k += 2) {
    const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
    if (s <= l || k === p.length - 2) { const f = l > 0 ? Math.min(1, Math.max(0, s / l)) : 0; return [p[k - 2] + (p[k] - p[k - 2]) * f, p[k - 1] + (p[k + 1] - p[k - 1]) * f]; }
    s -= l;
  }
  return [p[0], p[1]];
}
