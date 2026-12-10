// Lo vivo del agua de la playa: la espuma de la orilla que avanza y retrocede (el borde animado, W5), destellos,
// crestas de olas, las ondas de los clics y, de noche, el reflejo de la luna. Todo va en el agua: la espuma se
// corre solo hacia afuera de la costa y lo demás mira el campo (y las zonas de un reacomodo con factorZona).
import { muestrear, factorZona, caminoTierra, hash01 } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

const TAU = Math.PI * 2, OLA = 9; // la espuma va y viene en 9 s
const fases = new WeakMap(); // costa → {px, sen, cos}: fase de cada punto según su lugar

/** Seno y coseno de la fase de cada punto (depende de la posición, nunca del índice). */
function faseDe(costa, px) {
  let f = fases.get(costa);
  if (f && f.px === px) return f;
  const p = costa.puntos, n = p.length / 2, sen = new Float32Array(n), cos = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = ((p[i * 2] * 0.7 + p[i * 2 + 1]) * 0.011) / px; sen[i] = Math.sin(a); cos[i] = Math.cos(a); }
  f = { px, sen, cos };
  fases.set(costa, f);
  return f;
}

/**
 * La espuma: dos líneas corridas por la normal hacia el agua, d = amp · (½ + ½ sen(ola + fase)), hasta 8 px CSS.
 * El mouse cerca la empuja hacia afuera. `alfa`: el del esqueleto (zonas de un reacomodo).
 */
export function dibujarEspuma(c, e, v, t, mov, alfa) {
  const px = e.px, son = e.reacciones.sonido ? e.sonido : 0;
  const amp = Math.min(7 * px, (2 + 4 * mov) * (0.75 + 0.5 * (v.oleaje / 100)) * (1 + 0.35 * son) * px);
  const w = (TAU * t) / OLA, sw = Math.sin(w), cw = Math.cos(w);
  const p0 = e.reacciones.puntero && e.puntero.dentro ? e.puntero : null;
  const espuma = e.paletaActual[4];
  c.lineJoin = "round";
  c.strokeStyle = espuma;
  c.globalAlpha = 0.32 * alfa; c.lineWidth = 3 * px; trazarEspuma(c, e, amp, sw, cw, p0, 0.45); c.stroke();
  c.globalAlpha = 0.85 * alfa; c.lineWidth = 1.5 * px; trazarEspuma(c, e, amp, sw, cw, p0, 1); c.stroke();
  c.globalAlpha = 1;
}

/**
 * Una línea de espuma (`k` de la ola: 1 el borde, 0,45 la suave) en el camino del contexto. No un Path2D por
 * cuadro: cada Path2D deja memoria nativa que el GC tarda en soltar.
 */
function trazarEspuma(c, e, amp, sw, cw, p0, k) {
  const px = e.px, R = 90 * px;
  c.beginPath();
  for (const costa of e.costas) {
    const { puntos: p, normales: n } = costa, { sen, cos } = faseDe(costa, px);
    const cerca = p0 && p0.x > costa.caja.x - R && p0.x < costa.caja.x + costa.caja.w + R && p0.y > costa.caja.y - R && p0.y < costa.caja.y + costa.caja.h + R;
    for (let i = 0, m = sen.length; i < m; i++) {
      const x = p[i * 2], y = p[i * 2 + 1];
      let d = amp * 0.5 * (1 + sen[i] * cw + cos[i] * sw);
      if (cerca) { const q = Math.hypot(x - p0.x, y - p0.y); if (q < R) d += 4 * px * (1 - q / R) ** 2; }
      const dd = 1 * px + d * k;
      if (i) c.lineTo(x + n[i * 2] * dd, y + n[i * 2 + 1] * dd); else c.moveTo(x + n[i * 2] * dd, y + n[i * 2 + 1] * dd);
    }
    c.closePath();
  }
}

/** Cuánto se ve algo del agua en (x, y): lejos de la tierra (`margen`) y afuera de las zonas que cambian. */
function enAgua(e, x, y, margen) {
  if (e.campo && e.obstaculos.length && muestrear(e.campo, x, y) < margen) return 0;
  return factorZona(e.reacomodo, x, y);
}

/** Destellos del sol (o de la luna) en el agua, por celdas con azar fijo. `brillo`: 0..100. */
function destellos(c, e, t, brillo) {
  if (brillo <= 0) return;
  const px = e.px, celda = 64 * px, color = mezclar(e.paletaActual[4], "#ffffff", 0.5), dens = brillo / 100;
  c.fillStyle = color; c.strokeStyle = color;
  for (let j = 0; j * celda < e.alto; j++)
    for (let i = 0; i * celda < e.ancho; i++) {
      if (hash01(i * 7919 + j + e.semilla) > dens) continue;
      const x = (i + 0.15 + 0.7 * hash01(i * 31 + j * 17 + 3)) * celda, y = (j + 0.15 + 0.7 * hash01(i * 13 + j * 29 + 5)) * celda;
      const k = Math.max(0, Math.sin(t * (0.6 + 0.5 * hash01(i + j * 101)) + hash01(i * 5 + j * 3) * TAU)) ** 10;
      if (k < 0.02) continue;
      const f = enAgua(e, x, y, 14 * px);
      if (f <= 0) continue;
      const l = (2 + 3 * k) * px * (0.6 + 0.4 * dens);
      c.globalAlpha = k * f * (0.5 + 0.5 * dens);
      c.lineWidth = 0.8 * px;
      c.beginPath(); c.moveTo(x - l, y); c.lineTo(x + l, y); c.moveTo(x, y - l * 0.7); c.lineTo(x, y + l * 0.7); c.stroke();
      c.beginPath(); c.arc(x, y, 0.9 * px, 0, TAU); c.fill();
    }
  c.globalAlpha = 1;
}

/** Crestas de olas: trazos curvos que aparecen y se van despacio; el oleaje (y el sonido) las suben. */
function crestas(c, e, t, oleaje) {
  if (oleaje <= 0) return;
  const px = e.px, celda = 96 * px, son = e.reacciones.sonido ? e.sonido : 0, fuerza = (oleaje / 100) * (1 + 0.8 * son);
  c.strokeStyle = e.paletaActual[4]; c.lineWidth = 1.1 * px; c.lineCap = "round";
  for (let j = 0; j * celda < e.alto; j++)
    for (let i = 0; i * celda < e.ancho; i++) {
      const h = hash01(i * 4099 + j * 7 + e.semilla * 3);
      if (h > 0.25 + 0.5 * (oleaje / 100)) continue;
      const fase = (t / (5 + 3 * h) + h) % 1, k = Math.sin(fase * Math.PI) ** 2;
      if (k < 0.03) continue;
      const x = (i + 0.2 + 0.6 * hash01(i * 3 + j * 11 + 1)) * celda + (fase - 0.5) * 10 * px, y = (j + 0.2 + 0.6 * hash01(i * 19 + j * 5 + 2)) * celda;
      const f = enAgua(e, x, y, 26 * px);
      if (f <= 0) continue;
      const l = (10 + 8 * h) * px, a = (2 + 2.5 * fuerza) * px;
      c.globalAlpha = Math.min(0.55, 0.3 * k * f * (0.5 + fuerza));
      c.beginPath(); c.moveTo(x - l, y + a * 0.4); c.quadraticCurveTo(x - l * 0.3, y - a, x, y - a * 0.2); c.quadraticCurveTo(x + l * 0.4, y + a * 0.6, x + l, y); c.stroke();
    }
  c.globalAlpha = 1;
}

/** Ondas de los clics, recortadas al agua (nunca sobre una isla). */
function ondas(c, e, t, lista) {
  const px = e.px;
  if (!lista.length) return;
  c.save();
  const agua = new Path2D();
  agua.rect(0, 0, e.ancho, e.alto);
  if (e.costas.length) agua.addPath(caminoTierra(e));
  c.clip(agua, "evenodd");
  c.strokeStyle = e.paletaActual[4];
  for (let i = lista.length - 1; i >= 0; i--) {
    const o = lista[i], edad = t - o.t;
    if (edad > 2.4 || edad < 0) { lista.splice(i, 1); continue; }
    const k = edad / 2.4;
    for (const [f, a] of [[1, 0.6], [0.62, 0.4], [0.3, 0.25]]) {
      c.globalAlpha = a * (1 - k) ** 1.5; c.lineWidth = (1.6 - k) * px;
      c.beginPath(); c.ellipse(o.x, o.y, (6 + 80 * k * f) * px, (4 + 52 * k * f) * px, 0, 0, TAU); c.stroke();
    }
  }
  c.restore();
}

/** De noche: el reflejo de la luna en el agua, con su estela que tiembla. */
function luna(c, e, t, l) {
  if (!l || e.noche <= 0.02) return;
  const px = e.px, f = enAgua(e, l.x, l.y, 30 * px) * e.noche;
  if (f <= 0.01) return;
  const claro = mezclar(e.paletaActual[4], "#ffffff", 0.55);
  const g = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, 46 * px);
  g.addColorStop(0, conAlfa(claro, 0.35 * f)); g.addColorStop(1, conAlfa(claro, 0));
  c.fillStyle = g; c.fillRect(l.x - 46 * px, l.y - 46 * px, 92 * px, 92 * px);
  c.globalAlpha = 0.9 * f; c.fillStyle = claro;
  c.beginPath(); c.arc(l.x, l.y, 13 * px, 0, TAU); c.fill();
  c.globalAlpha = 0.25 * f; c.fillStyle = e.paletaActual[0];
  for (const [dx, dy, r] of [[-4, -3, 3], [3, 4, 2.2], [5, -4, 1.6]]) { c.beginPath(); c.arc(l.x + dx * px, l.y + dy * px, r * px, 0, TAU); c.fill(); }
  c.fillStyle = claro;
  for (let k = 0; k < 9; k++) {
    const y = l.y + (22 + k * 8) * px, ancho = (11 - k * 0.8) * (0.55 + 0.45 * Math.sin(t * 1.7 + k * 1.3)) * px, a = enAgua(e, l.x, y, 6 * px);
    if (a <= 0 || ancho <= 0) continue;
    c.globalAlpha = (0.55 - k * 0.05) * f * a;
    c.fillRect(l.x - ancho + Math.sin(t * 1.1 + k) * 2 * px, y, ancho * 2, 1.4 * px);
  }
  c.globalAlpha = 1;
}

/** Todo lo vivo del agua, encima de lo horneado y de la espuma. */
export function animarAgua(c, e, v, t, estado) {
  crestas(c, e, t, v.oleaje);
  destellos(c, e, t, v.brillo * (1 - 0.6 * e.noche));
  luna(c, e, t, estado.luna);
  ondas(c, e, t, estado.ondas);
}

/** Dónde va la luna: el punto de agua más lejos de la tierra en la mitad de arriba (o null). */
export function ubicarLuna(e) {
  const px = e.px, m = 70 * px;
  let mejor = null, s = 50 * px;
  for (let y = m; y < e.alto * 0.6; y += 24 * px)
    for (let x = m; x < e.ancho - m; x += 24 * px) {
      const d = e.campo && e.obstaculos.length ? muestrear(e.campo, x, y) : 1e6, q = Math.min(d, x - 20 * px, e.ancho - x, y);
      if (q > s) { s = q; mejor = { x, y }; }
    }
  return mejor;
}
