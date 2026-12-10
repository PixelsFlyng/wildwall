// Reacomodo de los terrenos: cajas enteras, contornos de una sola caja y el campo en el paso de antes hacia después.
import { contornos, suavizar } from "../_sdk/wildwall.js";

const MARGEN = 4; // nodos de más alrededor de cada caja: los cierres artificiales de los anillos caen afuera del recorte

/** La zona como caja de píxeles enteros dentro del lienzo (así el recorte no deja costuras). */
export function entera(z, ancho, alto) {
  const x = Math.max(0, Math.floor(z.x)), y = Math.max(0, Math.floor(z.y));
  return { x, y, w: Math.min(ancho, Math.ceil(z.x + z.w)) - x, h: Math.min(alto, Math.ceil(z.y + z.h)) - y };
}

function nodos(campo, caja, m) {
  const { cols, filas, celda } = campo;
  return {
    i0: Math.max(0, Math.floor(caja.x / celda) - m), i1: Math.min(cols - 1, Math.ceil((caja.x + caja.w) / celda) + m),
    j0: Math.max(0, Math.floor(caja.y / celda) - m), j1: Math.min(filas - 1, Math.ceil((caja.y + caja.h) / celda) + m),
  };
}

/** Path2D con los contornos suavizados de un nivel, en todo el campo o solo cerca de `caja` (coordenadas de lienzo). */
export function trazar(campo, nivel, caja = null) {
  const p = new Path2D();
  if (!campo) return p;
  let ox = 0, oy = 0, sub = campo;
  if (caja) {
    const n = nodos(campo, caja, MARGEN), w = n.i1 - n.i0 + 1, h = n.j1 - n.j0 + 1;
    if (w < 2 || h < 2) return p;
    const d = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      const desde = (n.j0 + j) * campo.cols + n.i0;
      d.set(campo.d.subarray(desde, desde + w), j * w);
    }
    sub = { cols: w, filas: h, celda: campo.celda, d };
    ox = n.i0 * campo.celda; oy = n.j0 * campo.celda;
  }
  for (const a of contornos(sub, nivel)) {
    const s = suavizar(a, 2);
    p.moveTo(s[0] + ox, s[1] + oy);
    for (let i = 2; i < s.length; i += 2) p.lineTo(s[i] + ox, s[i + 1] + oy);
    p.closePath();
  }
  return p;
}

/**
 * El campo en el paso de `antes` hacia `despues`, por niveles: D = min(A + a, B + b), con a de 0 a `rango` y b de `rango` a 0.
 * Primero la isla vieja se encoge y después la nueva crece; el desfase se elige con los valores reales de los puntos
 * (cuantiles), así el área que cambia por cuadro es pareja y ningún cuadro mueve de golpe lo que una meseta plana hubiera movido.
 * `tope` limita los valores lejanos. `poner(k)` (k de 0 a 1, lineal) lo escribe en las cajas; afuera queda el de antes.
 */
export function crearMezcla(antes, despues, cajas, tope) {
  const campo = { cols: antes.cols, filas: antes.filas, celda: antes.celda, d: Float32Array.from(antes.d) };
  const lista = cajas.map((c) => nodos(campo, c, MARGEN + 1));
  const A = antes.d, B = despues.d, D = campo.d, cols = campo.cols;
  const lim = (v) => (v > tope ? tope : v < -tope ? -tope : v);
  let rango = 0;
  const viejos = [], nuevos = [];
  for (const n of lista) for (let j = n.j0; j <= n.j1; j++) for (let i = n.i0; i <= n.i1; i++) {
    const k = j * cols + i, a = lim(A[k]), b = lim(B[k]), dif = Math.abs(a - b);
    if (dif > rango) rango = dif;
    if (a < 0 && b >= 0) viejos.push(a); // lo que la isla vieja deja libre
    if (b < 0 && a >= 0) nuevos.push(b); // lo que la isla nueva gana
  }
  const va = Float32Array.from(viejos).sort(), vb = Float32Array.from(nuevos).sort();
  const corte = viejos.length + nuevos.length ? viejos.length / (viejos.length + nuevos.length) : 0.5;
  /** Nivel que deja la fracción `f` de los puntos de `v` (ordenados, negativos) por debajo de cero. */
  const nivel = (v, f) => (f <= 0 ? rango : f >= 1 || !v.length ? 0 : -v[Math.min(v.length - 1, Math.floor(f * v.length))]);
  return {
    campo,
    poner(t) {
      let a, b;
      if (t >= 1) { a = rango; b = 0; }
      else if (t < corte) { a = nivel(va, 1 - t / corte); b = rango; } // la isla vieja se encoge
      else { a = rango; b = nivel(vb, corte >= 1 ? 1 : (t - corte) / (1 - corte)); } // la nueva crece
      for (const n of lista) for (let j = n.j0; j <= n.j1; j++) for (let i = n.i0; i <= n.i1; i++) {
        const k = j * cols + i, p = lim(A[k]), q = lim(B[k]);
        if (p < 0 && q < 0) D[k] = p + (q - p) * t; // sigue siendo isla: nunca parpadea
        else { const x = p + a, y = q + b; D[k] = x < y ? x : y; }
      }
    },
  };
}
