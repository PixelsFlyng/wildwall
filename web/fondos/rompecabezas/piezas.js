// Rompecabezas: colores, el contorno de una pieza (lengüetas y muescas con curvas), las lengüetas y muescas de
// cada obstáculo como formas extra del campo, y el tablero con las siluetas de las piezas y su cartón.
// Paleta: [tablero, 4 colores de pieza].
import { crearCapa, crearAzar } from "../_sdk/wildwall.js";
import { mezclar, aclarar, oscurecer, colorCalma, luminancia } from "../../comun/color.js";

const CREMA = "#f2e9e1";
const CALMA_CSS = 12;

const cache = new Map();
/** Colores de una paleta con `n` colores de pieza (2 a 5), cada uno con 3,3 o más de contraste con el blanco. */
export function coloresPiezas(pal, n) {
  const clave = `${pal.join()}|${n}`;
  let c = cache.get(clave);
  if (c) return c;
  if (cache.size > 24) cache.clear();
  const tablero = pal[0], oscuro = luminancia(tablero) < 0.02;
  const tonos = [pal[1], pal[2], pal[3], pal[4], mezclar(pal[1], pal[3], 0.5)].slice(0, n).map((t) => colorCalma(t, 3.3));
  c = {
    n, tablero, tonos,
    silueta: aclarar(tablero, oscuro ? 0.1 : 0.12), siluetaSombra: oscurecer(tablero, 0.25),
    sombra: oscurecer(tablero, 0.7), corte: oscurecer(tablero, 0.45),
    luz: tonos.map((t) => aclarar(t, 0.35)), filo: tonos.map((t) => oscurecer(t, 0.35)),
    sueltas: [...tonos, mezclar(CREMA, tablero, oscuro ? 0.45 : 0.08)],
  };
  cache.set(clave, c);
  return c;
}

// ---- el contorno de una pieza ----
// Un lado con su lengüeta, en fracciones del largo: [a lo largo, hacia afuera].
const LADO = [
  [0.34, 0, 0.4, 0, 0.42, 0.05, 0.38, 0.12],
  [0.38, 0.12, 0.32, 0.24, 0.4, 0.32, 0.5, 0.32],
  [0.5, 0.32, 0.6, 0.32, 0.68, 0.24, 0.62, 0.12],
  [0.62, 0.12, 0.58, 0.05, 0.6, 0, 0.66, 0],
];

/** Suma a `p` el lado de (x0, y0) a (x1, y1) (sin el moveTo): `s` 1 = lengüeta hacia la izquierda del avance, −1 = muesca, 0 = liso. */
export function sumarLado(p, x0, y0, x1, y1, s) {
  if (!s) { p.lineTo(x1, y1); return; }
  const dx = x1 - x0, dy = y1 - y0, nx = dy * s, ny = -dx * s; // (dy, −dx): afuera si se recorre en sentido horario
  const P = (a, b) => [x0 + dx * a + nx * b, y0 + dy * a + ny * b];
  p.lineTo(...P(LADO[0][0], LADO[0][1]));
  for (const c of LADO) p.bezierCurveTo(...P(c[2], c[3]), ...P(c[4], c[5]), ...P(c[6], c[7]));
  p.lineTo(x1, y1);
}

/** Path2D de una pieza de lado `l` centrada en (cx, cy), con sus 4 lados [arriba, derecha, abajo, izquierda]. */
export function caminoPieza(l, lados, cx = 0, cy = 0, p = new Path2D()) {
  const h = l / 2, v = [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]];
  p.moveTo(...v[0]);
  for (let k = 0; k < 4; k++) sumarLado(p, ...v[k], ...v[(k + 1) % 4], lados[k]);
  p.closePath();
  return p;
}

/** Hash entero rápido, 0..1. */
export function hashEnteros(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---- lengüetas y muescas de las islas (formas extra del campo) ----
const LADOS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // arriba, derecha, abajo, izquierda

/** ¿Hay otro obstáculo del lado `k` de `o`, a menos de `lejos` px? Ahí las islas se juntan: no va nada. */
function ladoTapado(obs, o, k, lejos, aire) {
  const [nx, ny] = LADOS[k];
  const f = nx ? { x: nx > 0 ? o.x + o.w : o.x - lejos, y: o.y - aire, w: lejos, h: o.h + 2 * aire }
    : { x: o.x - aire, y: ny > 0 ? o.y + o.h : o.y - lejos, w: o.w + 2 * aire, h: lejos };
  return obs.some((q) => q !== o && q.x < f.x + f.w && f.x < q.x + q.w && q.y < f.y + f.h && f.y < q.y + q.h);
}

/**
 * Una lengüeta (sale) o una muesca (entra) por cada lado libre de cada obstáculo (`ruido`: la amplitud del ruido de la costa): [{x, y, r, suma, lado, o, nx, ny,
 * borde}], en px de canvas. Posición y tamaño salen del rect del obstáculo y de la semilla, así son estables
 * mientras el obstáculo no se mueva. Las ventanas, piezas más grandes. Una muesca nunca llega a la calma.
 */
export function lenguetas(e, v, isla, ruido) {
  const lista = [], obs = e.obstaculos ?? [], px = e.px, aire = isla;
  const sem = e.semilla | 0, base = (11 + 15 * (v.lengueta / 100)) * px;
  const lugar = Math.max(0, isla - (CALMA_CSS + 8) * px); // lo que una muesca puede comerse sin acercarse a la calma
  for (const o of obs) {
    const r0 = base * (o.tipo === "ventana" ? 1.6 : 1);
    const id = Math.imul(Math.round(o.x), 31) ^ Math.imul(Math.round(o.y), 977) ^ Math.imul(Math.round(o.w + 3 * o.h), 7919);
    for (let k = 0; k < 4; k++) {
      if (lista.length >= 2048) return lista;
      const [nx, ny] = LADOS[k], largo = nx ? o.h : o.w;
      if (ladoTapado(obs, o, k, 2 * isla + 2.6 * r0, aire)) continue;
      const h1 = hashEnteros(id, k, sem), h2 = hashEnteros(id, k + 7, sem), h3 = hashEnteros(id, k + 13, sem);
      const r = r0 * (0.85 + 0.3 * h3);
      // en el medio del lado, corrida un poco con la semilla
      const corre = (h2 - 0.5) * Math.max(0, largo - 2 * r) * 0.5;
      const mx = nx ? (nx > 0 ? o.x + o.w : o.x) : o.x + o.w / 2 + corre;
      const my = ny ? (ny > 0 ? o.y + o.h : o.y) : o.y + o.h / 2 + corre;
      // el centro, corrido `off` desde la costa hacia afuera: la lengüeta con cuello; la muesca, si hay lugar,
      // con el centro adentro (boca más angosta que la cabeza) y sin pasar de `lugar` de hondo
      // la lengüeta pisa la tierra lo que el ruido puede correr la costa y 5 px más: nunca queda suelta
      const salir = Math.min(0.7 * r, r - ruido - 5 * px);
      let suma = h1 < 0.55, off = salir;
      if (!suma) {
        off = Math.max(-0.5 * r, r - lugar);
        if (off > 0.35 * r) { suma = true; off = salir; }
      }
      const x = mx + nx * (isla + off), y = my + ny * (isla + off);
      if (x - r < 0 || y - r < 0 || x + r > e.ancho || y + r > e.alto) continue;
      lista.push({ x, y, r, suma, lado: k, nx, ny, mx, my });
    }
  }
  return lista;
}

// ---- el tablero ----
const texturas = new WeakMap(); // contexto → {clave, patron}
/** Fibra del cartón: una baldosa de trazos cortos, claros y oscuros. */
function patronCarton(c, color, px) {
  const clave = `${color}|${px}`, t = texturas.get(c);
  if (t && t.clave === clave) return t.patron;
  const lado = Math.round(128 * px), capa = crearCapa(lado, lado), k = capa.ctx, azar = crearAzar(5150);
  for (let i = 0; i < 420; i++) {
    const x = azar.sig() * lado, y = azar.sig() * lado, a = azar.sig() * Math.PI, l = (2 + azar.sig() * 6) * px;
    k.strokeStyle = azar.sig() < 0.5 ? aclarar(color, 0.5) : oscurecer(color, 0.5);
    k.globalAlpha = 0.12 + azar.sig() * 0.2;
    k.lineWidth = (0.6 + azar.sig() * 0.8) * px;
    k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke();
  }
  const patron = c.createPattern(capa.canvas, "repeat");
  texturas.set(c, { clave, patron });
  return patron;
}

/** La grilla de siluetas: lado `G` y corrimiento por la semilla. */
export function grillaSiluetas(e) {
  const G = Math.round(84 * e.px);
  return { G, ox: Math.round(hashEnteros(e.semilla | 0, 3, 11) * G), oy: Math.round(hashEnteros(e.semilla | 0, 5, 17) * G), sem: e.semilla | 0 };
}
/** Hacia dónde va la lengüeta del borde horizontal de la fila j (+1 abajo) y del vertical de la columna i (+1 a la derecha). */
export const signoH = (g, i, j) => (hashEnteros(i, j, g.sem + 101) < 0.5 ? 1 : -1);
export const signoV = (g, i, j) => (hashEnteros(i, j, g.sem + 202) < 0.5 ? 1 : -1);

/** Los lados de la celda (i, j) de la grilla, para armarla como pieza: [arriba, derecha, abajo, izquierda]. */
export const ladosCelda = (g, i, j) => [-signoH(g, i, j), signoV(g, i + 1, j), signoH(g, i, j + 1), -signoV(g, i, j)];

/** Tablero: color liso, una celda de cada tanto apenas más clara, las siluetas de las piezas y la fibra del cartón. */
export function pintarTablero(c, e, col, carton, caja) {
  const x0 = caja ? caja.x : 0, y0 = caja ? caja.y : 0, x1 = caja ? caja.x + caja.w : e.ancho, y1 = caja ? caja.y + caja.h : e.alto;
  c.fillStyle = col.tablero;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const g = grillaSiluetas(e), { G, ox, oy } = g;
  const i0 = Math.floor((x0 - ox) / G) - 1, i1 = Math.ceil((x1 - ox) / G), j0 = Math.floor((y0 - oy) / G) - 1, j1 = Math.ceil((y1 - oy) / G);
  const claras = new Path2D(), lineas = new Path2D();
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = ox + i * G, y = oy + j * G;
      if (hashEnteros(i, j, g.sem + 303) < 0.22) {
        caminoPieza(G, ladosCelda(g, i, j), x + G / 2, y + G / 2, claras);
      }
      lineas.moveTo(x, y); sumarLado(lineas, x, y, x + G, y, -signoH(g, i, j));
      lineas.moveTo(x, y); sumarLado(lineas, x, y, x, y + G, signoV(g, i, j));
    }
  c.globalAlpha = 0.35;
  c.fillStyle = col.silueta;
  c.fill(claras);
  c.lineJoin = "round";
  c.translate(0, 1.2 * e.px);
  c.globalAlpha = 0.5;
  c.strokeStyle = col.siluetaSombra;
  c.lineWidth = 1.2 * e.px;
  c.stroke(lineas);
  c.translate(0, -1.2 * e.px);
  c.globalAlpha = 0.9;
  c.strokeStyle = col.silueta;
  c.stroke(lineas);
  if (carton > 0) {
    c.globalAlpha = 0.25 + 0.5 * carton;
    c.fillStyle = patronCarton(c, col.tablero, e.px);
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  c.globalAlpha = 1;
}

/**
 * Una pieza de cartón (`camino` en px de canvas, con lagos si es una isla): sombra corta sobre el tablero,
 * relleno liso y bisel (luz arriba a la izquierda, filo abajo a la derecha) del grosor del cartón.
 */
export function pintarPieza(c, e, camino, tono, luz, filo, col, carton, regla = "evenodd", alfa = 1) {
  const d = 1.4 * e.px;
  c.fillStyle = col.sombra;
  c.globalAlpha = 0.35 * alfa;
  c.translate(1.5 * e.px, 2.5 * e.px);
  c.fill(camino, regla);
  c.translate(-1.5 * e.px, -2.5 * e.px);
  c.globalAlpha = alfa;
  c.fillStyle = tono;
  c.fill(camino, regla);
  if (carton > 0) {
    c.save();
    c.clip(camino, regla);
    c.lineWidth = 2.4 * e.px;
    c.lineJoin = "round";
    c.globalAlpha = (0.25 + 0.55 * carton) * alfa;
    c.strokeStyle = luz;
    c.translate(d, d); c.stroke(camino);
    c.strokeStyle = filo;
    c.translate(-2 * d, -2 * d); c.stroke(camino);
    c.restore();
  }
  c.globalAlpha = 0.6 * alfa;
  c.strokeStyle = col.corte;
  c.lineWidth = 1 * e.px;
  c.stroke(camino);
  c.globalAlpha = 1;
}
