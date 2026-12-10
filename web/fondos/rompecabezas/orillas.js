// Orillas de papel y de piezas (Multicolor y Rompecabezas; la misma copia en las dos carpetas): agrupa los
// anillos en islas (la orilla de afuera con sus lagos), le da a cada isla un tono estable mientras no cambie y
// arma las cintas del borde animado sobre una orilla, que salen de la posición y del tiempo, nunca del orden.
import { muestrear, hash01, factorCalma, faseEn } from "../_sdk/wildwall.js";

export function cajaDe(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
    if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const interseccion = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const contiene = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

function area(p) {
  let s = 0;
  for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; }
  return s / 2;
}

function dentroPoligono(p, x, y) {
  let adentro = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const yi = p[i + 1], yj = p[j + 1];
    if (yi > y !== yj > y && x < ((p[j] - p[i]) * (y - yi)) / (yj - yi) + p[i]) adentro = !adentro;
  }
  return adentro;
}

/** Agrega un anillo cerrado al camino. */
export function sumarAnillo(camino, p, dx = 0, dy = 0) {
  camino.moveTo(p[0] + dx, p[1] + dy);
  for (let i = 2; i < p.length; i += 2) camino.lineTo(p[i] + dx, p[i + 1] + dy);
  camino.closePath();
}

/**
 * Signo s tal que s·(dy, −dx) apunta al agua (hacia donde el campo sube), por mayoría en hasta 24 tramos. Solo
 * votan los tramos de adentro del lienzo: afuera el campo se repite y no dice nada (una isla en un rincón tiene
 * casi todo el anillo cerrando por afuera).
 */
export function signoAgua(p, campo, d) {
  const n = p.length / 2, paso = Math.max(1, Math.floor(n / 24));
  const ancho = (campo.cols - 1) * campo.celda, alto = (campo.filas - 1) * campo.celda;
  let votos = 0;
  for (let k = 0; k < n; k += paso) {
    const i = 2 * k, j = 2 * ((k + 1) % n), dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy);
    if (!l) continue;
    const mx = (p[i] + p[j]) / 2, my = (p[i + 1] + p[j + 1]) / 2, nx = (dy / l) * d, ny = (-dx / l) * d;
    if (mx < 2 * d || my < 2 * d || mx > ancho - 2 * d || my > alto - 2 * d) continue;
    const a = muestrear(campo, mx + nx, my + ny), b = muestrear(campo, mx - nx, my - ny);
    if (a !== b) votos += a > b ? 1 : -1;
  }
  return votos >= 0 ? 1 : -1;
}

/**
 * Islas de una lista de anillos (costas de `e.costas` o Float32Array de `anillos`): [{base, caja, puntos,
 * camino}], donde `camino` lleva los lagos (pintar con "evenodd") y `base` es el anillo de afuera (su identidad).
 */
export function agruparIslas(lista, campo, d) {
  const ext = [], lagos = [];
  for (const x of lista) {
    const a = x instanceof Float32Array ? { puntos: x } : x;
    if (a.puntos.length < 6) continue;
    const item = { base: a, caja: a.caja ?? cajaDe(a.puntos), puntos: a.puntos, camino: new Path2D() };
    // con y hacia abajo y área positiva, (dy, −dx) apunta afuera: es la orilla de afuera si afuera hay agua
    (Math.sign(area(a.puntos)) === signoAgua(a.puntos, campo, d) ? ext : lagos).push(item);
  }
  for (const i of ext) sumarAnillo(i.camino, i.puntos);
  for (const l of lagos) {
    let mejor = null;
    for (const i of ext)
      if (contiene(i.caja, l.caja) && dentroPoligono(i.puntos, l.puntos[0], l.puntos[1]) && (!mejor || i.caja.w * i.caja.h < mejor.caja.w * mejor.caja.h)) mejor = i;
    if (mejor) sumarAnillo(mejor.camino, l.puntos);
  }
  return ext;
}

/**
 * Tonos de las islas: un índice por isla. Una isla nueva hereda el de la isla de antes cuya caja tiene su centro
 * (la que más pisa, si son varias): así, al mover un ícono, la isla que cambió sigue del mismo tono que lo que
 * quedó afuera de la zona, y la que crece en "crecer" tiene el mismo que tendrá al final. Si ninguna tiene su
 * centro, sale del centro y de la semilla.
 */
export function crearTonos() {
  let firmes = [], tonos = new WeakMap(), previstas = null;
  // por el centro (no por el tamaño): una isla nueva que crece desde un ícono no cambia de tono cuadro a cuadro
  const deCaja = (caja, semilla) =>
    Math.floor(hash01(`${semilla}|${Math.round((caja.x + caja.w / 2) / 64)}|${Math.round((caja.y + caja.h / 2) / 64)}`) * 9973);
  const masPisada = (lista, caja) => {
    let mejor = null, max = 0;
    for (const a of lista) { const s = interseccion(a.caja, caja); if (s > max) { max = s; mejor = a; } }
    return mejor;
  };
  const deLista = (lista, caja) => {
    const cx = caja.x + caja.w / 2, cy = caja.y + caja.h / 2;
    let mejor = null, max = -1;
    for (const a of lista) {
      if (!contiene(a.caja, { x: cx, y: cy, w: 0, h: 0 })) continue;
      const s = interseccion(a.caja, caja);
      if (s > max) { max = s; mejor = a; }
    }
    return mejor;
  };
  return {
    /** `parcial`: un reacomodo (hereda); si no, todo de nuevo (misma geometría y semilla, mismos tonos). */
    asignar(islas, semilla, parcial) {
      const antes = parcial ? firmes : [];
      if (!parcial) tonos = new WeakMap();
      for (const isla of islas) {
        if (tonos.has(isla.base)) continue;
        const prevista = previstas && masPisada(previstas, isla.caja);
        const de = prevista ? null : deLista(antes, isla.caja);
        tonos.set(isla.base, prevista ? prevista.tono : de ? tonos.get(de.base) : deCaja(isla.caja, semilla));
      }
      firmes = islas;
      previstas = null;
    },
    /**
     * Al empezar un reacomodo, con las islas del campo final: el tono que va a tener cada una (el de la isla de
     * antes que más pisa: una ventana que se corre sigue de su color). Mientras crecen, porCaja usa estos primero,
     * así una isla que se arma juntando otras no cambia de tono a mitad de camino.
     */
    prever(islas, semilla) {
      previstas = islas.map((isla) => {
        const de = masPisada(firmes, isla.caja);
        return { caja: isla.caja, tono: de ? tonos.get(de.base) : deCaja(isla.caja, semilla) };
      });
    },
    de: (isla) => tonos.get(isla.base) ?? 0,
    /** El tono de una caja cualquiera (una isla que crece, una hoja), con la misma regla. */
    porCaja(caja, semilla) {
      const prevista = previstas && deLista(previstas, caja);
      if (prevista) return prevista.tono;
      const de = deLista(firmes, caja);
      return de ? tonos.get(de.base) : deCaja(caja, semilla);
    },
    /** La isla firme más cercana a (x, y), a `margen` px de su caja como mucho. */
    cerca(x, y, margen) {
      let mejor = null, dist = margen;
      for (const i of firmes) {
        const d = Math.hypot(Math.max(i.caja.x - x, 0, x - i.caja.x - i.caja.w), Math.max(i.caja.y - y, 0, y - i.caja.y - i.caja.h));
        if (d <= dist) { dist = d; mejor = i; }
      }
      return mejor;
    },
  };
}

/**
 * Muestras de una orilla cada `paso` px: Float32Array [x, y, nx, ny, peso, fase] por muestra, con la normal
 * hacia el agua. El peso lleva factorCalma (y `peso(x, y)` si viene); la fase es la parte fija de faseEn.
 */
export function muestrasOrilla(e, puntos, campo, paso, peso = null) {
  const n = puntos.length / 2;
  if (n < 6 || !campo) return new Float32Array(0);
  const s = signoAgua(puntos, campo, 2 * e.px), lista = [];
  let acum = paso;
  for (let k = 0; k < n; k++) {
    const i = 2 * k;
    if (k > 0) acum += Math.hypot(puntos[i] - puntos[i - 2], puntos[i + 1] - puntos[i - 1]);
    if (acum < paso) continue;
    acum = 0;
    const a = 2 * ((k - 2 + n) % n), b = 2 * ((k + 2) % n);
    const dx = puntos[b] - puntos[a], dy = puntos[b + 1] - puntos[a + 1], l = Math.hypot(dx, dy) || 1;
    const x = puntos[i], y = puntos[i + 1];
    lista.push(x, y, (s * dy) / l, (-s * dx) / l, factorCalma(e, x, y) * (peso ? peso(x, y) : 1), faseEn(x, y, 0, 1));
  }
  return Float32Array.from(lista);
}

/**
 * Suma a `p` la cinta que sale de la orilla `m` hacia el agua: en cada muestra, amp · peso · (½ + ½ sen(2π
 * (t/per + fase + desfase))) px. La orilla misma es el otro lado de la cinta (pintar con "nonzero").
 */
export function sumarCinta(p, m, amp, t, per, desfase, dx = 0, dy = 0) {
  const n = m.length / 6;
  if (n < 3) return;
  const base = t / per + desfase;
  for (let k = 0; k < n; k++) {
    const o = 6 * k, h = amp * m[o + 4] * (0.5 + 0.5 * Math.sin(2 * Math.PI * (base + m[o + 5])));
    const x = m[o] + m[o + 2] * h + dx, y = m[o + 1] + m[o + 3] * h + dy;
    if (k === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  p.closePath();
  for (let k = n - 1; k >= 0; k--) {
    const o = 6 * k;
    if (k === n - 1) p.moveTo(m[o] + dx, m[o + 1] + dy); else p.lineTo(m[o] + dx, m[o + 1] + dy);
  }
  p.closePath();
}
