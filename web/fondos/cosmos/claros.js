// Los claros del cosmos: cada ícono o ventana abre un claro de vacío liso con su anillo de polvo tenue afuera y
// planetas o lunas chicos en la orilla (nunca sobre el núcleo de la isla).
import { muestrear, enCalma, anillos, camino, sembrar, hash01, borrarNucleo } from "../_sdk/wildwall.js";
import { conAlfa, mezclar, aHsl, deHsl } from "../../comun/color.js";

const TAU = Math.PI * 2;
export const NUCLEO = { k: 6, F: 14 };

/**
 * Claro de vacío liso (el color del vacío en toda la isla), el borde que se funde con la nebulosa, el anillo de
 * polvo tenue y la orilla. Con `caja`, solo ese pedazo (el que llama recorta). La nebulosa de adentro del borde
 * se pinta en `tex` y se le borra el núcleo, así bajo los íconos queda liso.
 */
export function pintarClaros(c, e, pal, caja, tex) {
  if (!e.campo) return;
  const px = e.px, vacio = pal[3], tierra = camino(anillos(e.campo, 0, caja));
  c.strokeStyle = conAlfa(pal[0], 0.2); c.lineWidth = 30 * px; c.stroke(tierra);
  c.strokeStyle = conAlfa(pal[0], 0.3); c.lineWidth = 12 * px; c.stroke(tierra);
  c.fillStyle = vacio;
  c.fill(tierra);

  const k = tex.ctx;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.clearRect(0, 0, e.ancho, e.alto);
  k.save();
  k.clip(tierra);
  k.strokeStyle = conAlfa(mezclar(pal[1], pal[2], 0.4), 0.18); k.lineWidth = 36 * px; k.stroke(tierra);
  k.strokeStyle = conAlfa(mezclar(pal[1], pal[4], 0.25), 0.12); k.lineWidth = 12 * px; k.stroke(tierra);
  k.restore();
  borrarNucleo(k, e, NUCLEO);
  c.drawImage(tex.canvas, 0, 0);

  c.strokeStyle = conAlfa(mezclar(pal[1], pal[4], 0.3), 0.1); c.lineWidth = 14 * px; c.stroke(camino(anillos(e.campo, 10 * px, caja)));
  c.strokeStyle = conAlfa(mezclar(pal[1], pal[4], 0.5), 0.3); c.lineWidth = 1 * px; c.stroke(tierra);
}

/** Versión liviana para el reacomodo: el vacío liso y la orilla apagada. */
export function pintarClarosSimple(c, e, pal, caja) {
  if (!e.campo) return;
  const tierra = camino(anillos(e.campo, 0, caja));
  c.fillStyle = pal[3]; c.fill(tierra);
  c.strokeStyle = conAlfa(mezclar(pal[1], pal[4], 0.5), 0.18); c.lineWidth = 1 * e.px; c.stroke(tierra);
}

/**
 * Granos del anillo de polvo, afuera de la orilla. Cada grano sale de un hash de su punto de la costa,
 * así lo de afuera de las zonas queda igual en cada reacomodo. Devuelve [x, y, tamaño, alfa, tinte, ...].
 */
export function prepararPolvo(e, v) {
  const k = v.polvo / 100, salida = [];
  if (!e.campo || k <= 0) return new Float32Array(0);
  const px = e.px;
  for (const a of anillos(e.campo, 0)) {
    const n = a.length / 2;
    for (let i = 0; i < n; i++) {
      const x = a[i * 2], y = a[i * 2 + 1];
      if (x < -8 * px || y < -8 * px || x > e.ancho + 8 * px || y > e.alto + 8 * px) continue;
      const h = hash01(Math.round(x * 4) * 92821 + Math.round(y * 4));
      if (h > 0.85 * k) continue;
      const j = (i + 1) % n, p = (i + n - 1) % n;
      let nx = a[p * 2 + 1] - a[j * 2 + 1], ny = a[j * 2] - a[p * 2];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      if (muestrear(e.campo, x + nx * 4 * px, y + ny * 4 * px) < 0) { nx = -nx; ny = -ny; } // hacia afuera
      const h2 = hash01(h * 7.31 + 0.17), h3 = hash01(h * 3.97 + 0.61), dist = (3 + 26 * h2 * h2) * px;
      const gx = x + nx * dist - ny * (h3 - 0.5) * 6 * px, gy = y + ny * dist + nx * (h3 - 0.5) * 6 * px;
      if (enCalma(e, gx, gy, 2 * px)) continue;
      salida.push(gx, gy, (0.7 + h3 * 1.2) * px, (0.18 + 0.6 * (1 - h2)) * (0.5 + 0.5 * k), h < 0.3 * k ? 1 : h < 0.55 * k ? 2 : 0);
    }
  }
  return Float32Array.from(salida);
}

export function pintarPolvo(c, granos, pal) {
  const colores = [pal[4], mezclar(pal[4], pal[1], 0.5), mezclar(pal[4], pal[2], 0.5)];
  for (let i = 0; i < granos.length; i += 5) {
    c.fillStyle = conAlfa(colores[granos[i + 4]], granos[i + 3]);
    c.fillRect(granos[i] - granos[i + 2] / 2, granos[i + 1] - granos[i + 2] / 2, granos[i + 2], granos[i + 2]);
  }
}

// ---- planetas y lunas de la orilla ----

function crearPlaneta(e, x, y, azar) {
  const px = e.px, r = azar.entre(4, 10) * px, d = muestrear(e.campo, x, y);
  if (!(d > r + 12 * px && d < r + 36 * px)) return null; // en la orilla, del lado de la nebulosa
  const luna = azar.sig() < 0.5, anillo = azar.sig() < (luna ? 0.15 : 0.45);
  const orbita = luna ? r * azar.entre(2.2, 3) : 0;
  const rad = Math.max(r * (anillo ? 2.3 : 1.25), orbita + 3 * px) + 2 * px;
  if (enCalma(e, x, y, rad + 4 * px) || x - rad < 0 || y - rad < 0 || x + rad > e.ancho || y + rad > e.alto) return null;
  return {
    x, y, rad, r, color: azar.entero(0, 2), anillo, inclinacion: azar.entre(-0.45, 0.45), luna, orbita,
    vel: azar.entre(0.25, 0.6) * (azar.sig() < 0.5 ? -1 : 1), fase: azar.entre(0, TAU), luz: azar.entre(-2.7, -1.9),
  };
}

/** Siembra planetas en la orilla dentro de `region`. Con `soloDentro`, cada uno cae entero en una zona. */
export function sembrarPlanetas(e, v, region, azar, otras, soloDentro) {
  const k = v.planetas / 100;
  if (!e.campo || k <= 0) return [];
  return sembrar({
    region, azar, otras, soloDentro, tope: 40,
    separacion: (230 - 120 * k) * e.px, paso: (24 * e.px) / Math.sqrt(k),
    crear: (x, y, a) => crearPlaneta(e, x, y, a),
  });
}

/** Tres colores de planeta con los tonos de la nebulosa, más vivos y claros (el tercero, entre los dos). */
function coloresPlaneta(pal) {
  const [h1, s1] = aHsl(pal[1]), [h2, s2] = aHsl(pal[2]);
  const medio = (h1 + h2) / 2 + (Math.abs(h1 - h2) > 180 ? 180 : 0) + 30;
  return [deHsl(h1, Math.min(0.75, s1 * 1.4), 0.58), deHsl(h2, Math.min(0.7, s2 * 1.4), 0.6), deHsl(medio % 360, 0.45, 0.66)];
}

/** Un planeta con su luz, su sombra y (algunos) su anillo. `alfa` y `escala` para salir y volver. */
export function dibujarPlaneta(c, d, pal, px, alfa = 1, escala = 1) {
  const col = coloresPlaneta(pal)[d.color], r = d.r, claro = mezclar(col, "#ffffff", 0.4);
  c.save();
  c.translate(d.x, d.y);
  if (escala !== 1) c.scale(escala, escala);
  c.globalAlpha *= alfa;
  const anillo = (desde, hasta) => {
    c.beginPath(); c.ellipse(0, 0, r * 2.1, r * 0.6, d.inclinacion, desde, hasta);
    c.strokeStyle = conAlfa(claro, 0.22); c.lineWidth = 3 * px; c.stroke();
    c.strokeStyle = conAlfa(claro, 0.6); c.lineWidth = 1 * px; c.stroke();
  };
  if (d.anillo) anillo(Math.PI, TAU); // la mitad de atrás
  const lx = Math.cos(d.luz) * r * 0.5, ly = Math.sin(d.luz) * r * 0.5;
  const g = c.createRadialGradient(lx, ly, r * 0.1, lx * 0.4, ly * 0.4, r * 1.25);
  g.addColorStop(0, claro); g.addColorStop(0.45, col); g.addColorStop(1, mezclar(col, pal[0], 0.85));
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = conAlfa(claro, 0.35); c.lineWidth = 0.8 * px; // atmósfera del lado de la luz
  c.beginPath(); c.arc(0, 0, r, d.luz - 1.2, d.luz + 1.2); c.stroke();
  if (d.anillo) anillo(0, Math.PI); // la de adelante
  c.restore();
}

/** Dónde está la luna en el instante `t`: [x, y, detrás]. */
export function posLuna(d, t) {
  const a = t * d.vel + d.fase, ox = Math.cos(a) * d.orbita, oy = Math.sin(a) * d.orbita * 0.35;
  const ci = Math.cos(d.inclinacion), si = Math.sin(d.inclinacion);
  return [d.x + ox * ci - oy * si, d.y + ox * si + oy * ci, Math.sin(a) < 0];
}
