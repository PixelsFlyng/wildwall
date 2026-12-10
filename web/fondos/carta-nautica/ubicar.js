// Dónde va cada cosa de la carta náutica: rosa, rótulos de las isóbatas, sondeos, boyas y las graduaciones de las esquinas.
// Todo en el agua y lejos de la zona calma. Con `r` (volver) se conserva lo que se quedó (`previos`) y lo nuevo
// solo entra si cae en las zonas y queda adentro de `region` (las zonas y lo que se fue con ellas).
import { enZona } from "../_sdk/wildwall.js";
import { toca, adentro } from "./etapas.js";

export const PROFUNDIDADES = [2, 5, 10, 15, 20, 30, 50, 100];
const BORDE = 14; // px CSS: nada pegado al borde de la pantalla

/** Azar fijo por celda: mover un ícono no revuelve toda la carta. */
export function hash01(i, j, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Nivel de cada isóbata (px de canvas desde la costa). */
export const nivelIsobata = (sep, k) => sep * k * (1 + 0.08 * k);

const fuera = (e, x, y, m) => x < m || y < m || x > e.ancho - m || y > e.alto - m;
const nuevaEn = (r, x, y) => !r || enZona(r, x, y, 0) > 0;

/** El agua más amplia, lejos de las costas y del borde. `libre(x, y)`: distancia a la costa (negativa en tierra). */
export function elegirRosa(e, libre) {
  const px = e.px, m = (BORDE + 14) * px, paso = 14 * px;
  let mejor = null, s = -Infinity;
  for (let y = m; y < e.alto - m; y += paso)
    for (let x = m; x < e.ancho - m; x += paso) {
      const l = Math.min(libre(x, y) - 10 * px, x - m, e.ancho - m - x, y - m, e.alto - m - y);
      if (l > s) { s = l; mejor = { x, y }; }
    }
  const r = Math.min(118 * px, s);
  return mejor && r >= 48 * px ? { x: mejor.x, y: mejor.y, r } : null;
}

/**
 * Un rótulo por isóbata, donde la línea va más o menos horizontal y no pisa otro.
 * `niveles`: [{anillos}]; con `r`, solo busca los niveles que perdieron el suyo, dentro de las zonas.
 */
export function rotularIsobatas(e, niveles, rosa, previos = [], r = null, region = null) {
  const px = e.px, m = (BORDE + 20) * px;
  const rotulos = r ? previos.filter((q) => q.k < niveles.length) : [];
  niveles.forEach((n, k) => {
    if (rotulos.some((q) => q.k === k)) return;
    for (const a of n.anillos) {
      if (a.length < 80) continue;
      const paso = Math.max(2, Math.floor(a.length / 2 / 24)) * 2;
      for (let i = 0; i < a.length; i += paso) {
        const x = a[i], y = a[i + 1], j = (i + 8) % a.length;
        const ang = Math.atan2(a[j + 1] - y, a[j] - x);
        if (Math.abs(Math.sin(ang)) > 0.35 || fuera(e, x, y, m)) continue;
        if (rosa && Math.hypot(x - rosa.x, y - rosa.y) < rosa.r * 1.25) continue;
        if (rotulos.some((p) => Math.hypot(p.x - x, p.y - y) < 150 * px)) continue;
        const q = { x, y, ang: Math.cos(ang) < 0 ? ang + Math.PI : ang, texto: String(PROFUNDIDADES[k]), k };
        if (r && (!nuevaEn(r, x, y) || !adentro(cajaRotulo(q, px), region))) continue;
        rotulos.push(q);
        return;
      }
    }
  });
  return rotulos;
}

export const cajaRotulo = (q, px) => ({ x: q.x - 14 * px, y: q.y - 9 * px, w: 28 * px, h: 18 * px });
export const cajaSondeo = (s, px) => ({ x: s.x - 12 * px, y: s.y - 8 * px, w: 26 * px, h: 16 * px });

/** Cifras de sondeo en una grilla con azar fijo: más hondo lejos de la costa. */
export function sondear(e, libre, cantidad, rosa, rotulos, previos = [], r = null, region = null) {
  const px = e.px, lista = r ? previos.slice() : [], ya = new Set(lista.map((s) => `${s.x},${s.y}`));
  if (cantidad <= 0) return [];
  const paso = (150 - 1.05 * cantidad) * px, m = (BORDE + 16) * px;
  const caja = r ? r.recorte : { x: 0, y: 0, w: e.ancho, h: e.alto };
  for (let j = Math.floor(caja.y / paso); j * paso < caja.y + caja.h; j++)
    for (let i = Math.floor(caja.x / paso); i * paso < caja.x + caja.w; i++) {
      if (lista.length >= 220) return lista;
      const x = (i + 0.2 + 0.6 * hash01(i, j, e.semilla + 7)) * paso, y = (j + 0.2 + 0.6 * hash01(i, j, e.semilla + 8)) * paso;
      if (fuera(e, x, y, m) || !nuevaEn(r, x, y) || ya.has(`${x},${y}`)) continue;
      const l = libre(x, y);
      if (l < 18 * px) continue;
      if (rosa && Math.hypot(x - rosa.x, y - rosa.y) < rosa.r * 1.2) continue;
      if (rotulos.some((q) => Math.hypot(q.x - x, q.y - y) < 30 * px)) continue;
      const prof = Math.min(399, Math.round(1 + (l / px) * 0.09 + 3 * hash01(i, j, e.semilla + 9)));
      const sub = prof < 12 && hash01(i, j, e.semilla + 10) < 0.4 ? String(Math.floor(hash01(i, j, e.semilla + 11) * 9) + 1) : "";
      const s = { x, y, texto: String(prof), sub };
      if (r && !adentro(cajaSondeo(s, px), region)) continue;
      lista.push(s);
    }
  return lista;
}

/** Boyas sobre una línea de agua (`anillos`), repartidas a lo largo de las costas. Con `r`, quedan las que no salieron. */
export function ubicarBoyas(e, anillosBoyas, cantidad, previas = [], r = null) {
  const px = e.px, m = (BORDE + 12) * px;
  const boyas = r ? previas.filter((b) => !b.sale).map((b) => ({ ...b, nueva: false })) : [];
  if (!cantidad || !e.obstaculos.length) return [];
  const lista = anillosBoyas.slice().sort((a, b) => b.length - a.length);
  const largo = lista.reduce((s, a) => s + a.length, 0);
  let n = boyas.length + (r ? r.n * 17 : 0);
  for (const a of lista) {
    if (boyas.length >= cantidad) break;
    const cuantas = Math.max(1, Math.round((cantidad * a.length) / largo));
    for (let q = 0; q < cuantas && boyas.length < cantidad; q++) {
      const i = Math.floor(((q + hash01(q, a.length, e.semilla + 20) * 0.5) / cuantas) * (a.length / 2)) * 2;
      const x = a[i], y = a[i + 1];
      if (fuera(e, x, y, m) || !nuevaEn(r, x, y)) continue;
      if (boyas.some((b) => Math.hypot(b.x - x, b.y - y) < 60 * px)) continue;
      n++;
      boyas.push({ x, y, roja: n % 2 === 0, periodo: 2.5 + 2 * hash01(n, 3, e.semilla), fase: hash01(n, 4, e.semilla) * 5, nueva: !!r });
    }
  }
  return boyas;
}

/** Las dos tiras de una esquina (horizontal y vertical) con su largo. */
export function cajasEsquina(e, esquina) {
  const px = e.px, b = BORDE * px, largo = 190 * px, g = 20 * px;
  const der = esquina === 1 || esquina === 2, abajo = esquina >= 2;
  const x = der ? e.ancho - b - largo : b, y = abajo ? e.alto - b - g : b;
  const vx = der ? e.ancho - b - g : b, vy = abajo ? e.alto - b - largo : b;
  return [{ x, y, w: largo, h: g }, { x: vx, y: vy, w: g, h: largo }];
}

/**
 * Las esquinas libres (0 arriba a la izquierda, 1 arriba a la derecha, 2 abajo a la derecha, 3 abajo a la izquierda):
 * las tiras en el agua y lejos de la calma. Con `r`, quedan `previas` y solo se revisan las otras que tocan las zonas.
 */
export function esquinasLibres(e, libre, previas = [], r = null) {
  const px = e.px, lejos = 30 * px;
  const calma = e.calma.map((q) => ({ x: q.x - lejos, y: q.y - lejos, w: q.w + 2 * lejos, h: q.h + 2 * lejos }));
  const libres = [];
  for (let k = 0; k < 4; k++) {
    const cajas = cajasEsquina(e, k);
    if (r && previas.includes(k)) { libres.push(k); continue; }
    if (r && !cajas.some((c) => toca(c, r.zonas))) continue;
    const ok = cajas.every((c) => !toca(c, calma)
      && [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].every(([fx, fy]) => libre(c.x + c.w * fx, c.y + c.h * fy) > 6 * px));
    if (ok) libres.push(k);
  }
  return libres;
}
