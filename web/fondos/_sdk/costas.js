// Costas estables y borde animado (W2): la costa (nivel 0 del campo) como anillos cerrados que no cambian
// afuera de las zonas de un reacomodo, y el movimiento por posición y tiempo, nunca por índice de punto.
import { anillos } from "./islas.js";
import { crearRuido } from "./azar.js";
import { muestrear } from "./geometria.js";

const rz = crearRuido(9173);
let siguienteId = 1;

const fract = (v) => v - Math.floor(v);

/** Ruido continuo en (x, y, z), en [-1, 1]: dos cortes de ruido 2D fundidos por z. */
function ruido3(x, y, z) {
  const k = Math.floor(z), f = z - k, s = f * f * (3 - 2 * f);
  return rz.r2(x + k * 31.7, y + k * 17.3) * (1 - s) + rz.r2(x + (k + 1) * 31.7, y + (k + 1) * 17.3) * s;
}

function cajaDe(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    if (p[i] < x0) x0 = p[i];
    if (p[i] > x1) x1 = p[i];
    if (p[i + 1] < y0) y0 = p[i + 1];
    if (p[i + 1] > y1) y1 = p[i + 1];
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Normal (dy, −dx) del tramo i → i+1, sin normalizar. */
const normalTramo = (p, n, i) => { const j = ((i + 1) % n) * 2; return [p[j + 1] - p[i * 2 + 1], -(p[j] - p[i * 2])]; };

/**
 * Deja el anillo en forma canónica: empieza en el punto de menor x (y menor y si empatan) y gira para que
 * la normal (dy, −dx) apunte al agua (lo mira en el campo). Así el mismo contorno da siempre los mismos puntos.
 */
function canonico(p, campo) {
  const n = p.length / 2;
  let inicio = 0;
  for (let i = 1; i < n; i++) if (p[i * 2] < p[inicio * 2] || (p[i * 2] === p[inicio * 2] && p[i * 2 + 1] < p[inicio * 2 + 1])) inicio = i;
  let votos = 0;
  const paso = Math.max(1, Math.floor(n / 8)), delta = campo.celda;
  for (let i = 0; i < n; i += paso) {
    const [nx, ny] = normalTramo(p, n, i), l = Math.hypot(nx, ny) || 1;
    const mx = (p[i * 2] + p[((i + 1) % n) * 2]) / 2, my = (p[i * 2 + 1] + p[((i + 1) % n) * 2 + 1]) / 2;
    votos += Math.sign(muestrear(campo, mx + (nx / l) * delta, my + (ny / l) * delta) - muestrear(campo, mx - (nx / l) * delta, my - (ny / l) * delta));
  }
  const s = new Float32Array(p.length), alReves = votos < 0;
  for (let k = 0; k < n; k++) {
    const i = alReves ? (inicio - k + n) % n : (inicio + k) % n;
    s[k * 2] = p[i * 2]; s[k * 2 + 1] = p[i * 2 + 1];
  }
  return s;
}

function crearCosta(crudo, campo) {
  const puntos = canonico(crudo, campo), n = puntos.length / 2;
  const acum = new Float32Array(n), normales = new Float32Array(n * 2);
  let largo = 0;
  for (let i = 0; i < n; i++) {
    acum[i] = largo;
    const j = ((i + 1) % n) * 2;
    largo += Math.hypot(puntos[j] - puntos[i * 2], puntos[j + 1] - puntos[i * 2 + 1]);
  }
  for (let i = 0; i < n; i++) {
    const [ax, ay] = normalTramo(puntos, n, (i - 1 + n) % n), [bx, by] = normalTramo(puntos, n, i);
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
    const x = ax / la + bx / lb, y = ay / la + by / lb, l = Math.hypot(x, y) || 1;
    normales[i * 2] = x / l; normales[i * 2 + 1] = y / l;
  }
  let camino = null;
  return {
    id: siguienteId++, puntos, acum, largo, caja: cajaDe(puntos), normales,
    get camino() { return (camino ??= aPath(puntos)); },
  };
}

function aPath(p, destino = new Path2D()) {
  destino.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) destino.lineTo(p[i], p[i + 1]);
  destino.closePath();
  return destino;
}

const tocan = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
const cajasIguales = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;

/**
 * Las costas de `campo`. Con `previas` y `zonas` (un reacomodo), un anillo cuya caja no toca ninguna zona
 * agrandada `margen` px y coincide (±1 px) con uno de antes es ese mismo objeto; los de las zonas son nuevos.
 */
export function calcularCostas(campo, previas = null, zonas = null, margen = 8) {
  if (!campo) return [];
  const crudos = anillos(campo, 0);
  if (!previas?.length || !zonas) return crudos.map((p) => crearCosta(p, campo));
  const grandes = zonas.map((z) => ({ x: z.x - margen, y: z.y - margen, w: z.w + 2 * margen, h: z.h + 2 * margen }));
  const libres = previas.filter((c) => !grandes.some((z) => tocan(c.caja, z)));
  return crudos.map((p) => {
    const caja = cajaDe(p);
    if (!grandes.some((z) => tocan(caja, z))) {
      const i = libres.findIndex((c) => cajasIguales(c.caja, caja));
      if (i >= 0) return libres.splice(i, 1)[0];
    }
    return crearCosta(p, campo);
  });
}

/**
 * Pone `e.costas` (se calcula recién cuando alguien la lee). `marcar(campo, zonas)` la invalida con la
 * geometría firme (zonas null = todo nuevo) o al empezar "volver" (las zonas del reacomodo).
 */
export function seguirCostas(e) {
  let lista = [], campo = null, zonas = null, sucio = false;
  Object.defineProperty(e, "costas", {
    enumerable: true, configurable: true,
    get() {
      if (sucio) { lista = calcularCostas(campo, lista, zonas, 8 * (e.px ?? 1)); sucio = false; campo = null; }
      return lista;
    },
  });
  return {
    marcar(c, z) {
      zonas = !z || (sucio && !zonas) ? null : sucio ? zonas.concat(z) : z.slice();
      campo = c; sucio = true;
    },
  };
}

const caminos = new WeakMap(); // e.costas → Path2D

/** Path2D de todas las costas (la tierra entera), cacheado por `e.costas`. */
export function caminoTierra(e) {
  const lista = e.costas;
  let p = caminos.get(lista);
  if (!p) {
    p = new Path2D();
    for (const c of lista) aPath(c.puntos, p);
    caminos.set(lista, p);
  }
  return p;
}

/** Punto en el largo `s` (módulo largo) de una costa: {x, y, nx, ny}, con la normal hacia el agua. */
export function puntoEn(costa, s) {
  const { puntos, acum, largo, normales } = costa, n = acum.length;
  if (!(largo > 0)) return { x: puntos[0], y: puntos[1], nx: normales[0], ny: normales[1] };
  s = ((s % largo) + largo) % largo;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (acum[m] <= s) lo = m; else hi = m - 1; }
  const j = (lo + 1) % n, tramo = (lo === n - 1 ? largo : acum[lo + 1]) - acum[lo], f = tramo > 0 ? (s - acum[lo]) / tramo : 0;
  const nx = normales[lo * 2] * (1 - f) + normales[j * 2] * f, ny = normales[lo * 2 + 1] * (1 - f) + normales[j * 2 + 1] * f;
  const l = Math.hypot(nx, ny) || 1;
  return { x: puntos[lo * 2] + (puntos[j * 2] - puntos[lo * 2]) * f, y: puntos[lo * 2 + 1] + (puntos[j * 2 + 1] - puntos[lo * 2 + 1]) * f, nx: nx / l, ny: ny / l };
}

/** Los puntos de la costa corridos por su normal amp · ruido(x·escala, y·escala, t/periodo). */
export function ondularPuntos(costa, t, amp, escala, periodo, destino = null) {
  const { puntos, normales } = costa, z = t / (periodo > 0 ? periodo : 1);
  const s = destino && destino.length === puntos.length ? destino : new Float32Array(puntos.length);
  for (let i = 0; i < puntos.length; i += 2) {
    const x = puntos[i], y = puntos[i + 1], d = amp * ruido3(x * escala, y * escala, z);
    s[i] = x + normales[i] * d; s[i + 1] = y + normales[i + 1] * d;
  }
  return s;
}

/** Path2D de la costa ondulada (ver ondularPuntos). */
export function ondular(costa, t, amp, escala, periodo) {
  return aPath(ondularPuntos(costa, t, amp, escala, periodo));
}

/** Fase 0..1 en (x, y) al tiempo t: avanza con t/periodo y se corre suave con la posición. */
export function faseEn(x, y, t, periodo) {
  return fract(t / (periodo > 0 ? periodo : 1) + 0.5 + 0.5 * rz.r2(x * 0.004 + 91.3, y * 0.004 + 47.9));
}
