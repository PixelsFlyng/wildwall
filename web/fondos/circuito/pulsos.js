// Lo vivo de Circuito: pulsos de luz por las pistas de la placa, el del clic por la pista más cercana, las
// vías que se encienden cerca del mouse y el borde animado (pulsos que dan la vuelta por la pista que rodea
// cada isla). Todo sale de `t` y de la posición; cerca de los íconos se apaga con factorCalma.
import { puntoEn, factorCalma } from "../_sdk/wildwall.js";
import { mezclar } from "../../comun/color.js";
import { puntoTramo } from "./pistas.js";

export const ANILLO_CSS = 7;
const TAU = Math.PI * 2, VUELTA_CSS = 420, COLA = 7;
const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);

/** Un pulso: halo, cola de puntos y la cabeza clara. `en(s)` da [x, y] a lo largo del camino. */
function pulso(c, e, en, s, color, claro, alfa, dir = 1) {
  const px = e.px;
  for (let k = COLA; k >= 0; k--) {
    const [x, y] = en(s - dir * k * 3.5 * px), f = factorCalma(e, x, y);
    if (f <= 0.02) continue;
    const a = alfa * f * (1 - k / (COLA + 1));
    if (k === 0) {
      c.globalAlpha = Math.min(1, a * 0.3);
      c.fillStyle = color;
      c.beginPath(); c.arc(x, y, 7 * px, 0, TAU); c.fill();
      c.globalAlpha = Math.min(1, a * 0.6);
      c.beginPath(); c.arc(x, y, 3.6 * px, 0, TAU); c.fill();
      c.globalAlpha = Math.min(1, a);
      c.fillStyle = claro;
      c.beginPath(); c.arc(x, y, 2 * px, 0, TAU); c.fill();
    } else {
      c.globalAlpha = Math.min(1, a * 0.85);
      c.fillStyle = color;
      c.fillRect(x - 1.5 * px, y - 1.5 * px, 3 * px, 3 * px);
    }
  }
}

export function crearPulsos() {
  const disparos = []; // {tramo, s0, t0, dir}
  let pendientes = [];

  /** Borde (W5): pulsos que recorren la pista que rodea cada isla. */
  function dibujarBorde(c, e, t, mov, alfa, pal) {
    const px = e.px, periodo = 12 - 5 * mov, afuera = ANILLO_CSS * px, color = pal[4], claro = mezclar(pal[4], "#ffffff", 0.6);
    const fuerza = alfa * (0.55 + 0.45 * mov) * (1 + 0.6 * e.sonido);
    for (const costa of e.costas) {
      if (!(costa.largo > 0)) continue;
      const n = Math.max(1, Math.round(costa.largo / (VUELTA_CSS * px))), tramo = costa.largo / n;
      const cx = costa.caja.x + costa.caja.w / 2, cy = costa.caja.y + costa.caja.h / 2;
      const inicio = fract(t / periodo * (VUELTA_CSS * px / tramo) + hash(Math.round(cx / px), Math.round(cy / px))) * tramo;
      const en = (s) => { const p = puntoEn(costa, s); return [p.x + p.nx * afuera, p.y + p.ny * afuera]; };
      for (let j = 0; j < n; j++) {
        const [x, y] = en(inicio + j * tramo);
        if (x < -20 * px || y < -20 * px || x > e.ancho + 20 * px || y > e.alto + 20 * px) continue;
        pulso(c, e, en, inicio + j * tramo, color, claro, fuerza);
      }
    }
    c.globalAlpha = 1;
  }

  /** Pulsos por las pistas de la placa: cada uno elige una pista por su número (estable) y su tramo más largo. */
  function dibujarPlaca(c, e, v, t, pal, red, cuantas) {
    const n = Math.round(((v.pulsos ?? 40) / 100) * 36);
    if (!n || !red.tramos.length) return;
    const porPista = new Map();
    for (const tr of red.tramos) { const o = porPista.get(tr.pista); if (!o || tr.largo > o.largo) porPista.set(tr.pista, tr); }
    const color = pal[4], claro = mezclar(pal[4], "#ffffff", 0.6), vel = 90 * e.px * (1 + 0.8 * e.sonido);
    const fuerza = (0.7 + 0.5 * e.sonido) * (1 - 0.3 * e.noche);
    for (let k = 0; k < n; k++) {
      const pista = Math.floor(hash(k * 7.3, e.semilla * 0.01) * cuantas), tr = porPista.get(pista);
      if (!tr || tr.largo < 60 * e.px) continue;
      const ciclo = tr.largo + 200 * e.px, s = fract(t * vel / ciclo + hash(k, 3.1)) * ciclo;
      if (s > tr.largo + COLA * 3.5 * e.px) continue;
      pulso(c, e, (q) => puntoTramo(tr, Math.min(tr.largo, Math.max(0, q))), s, color, claro, fuerza);
    }
    c.globalAlpha = 1;
  }

  /** El pulso del clic: sale del punto más cercano de la pista más cercana hacia las dos puntas. */
  function dibujarDisparos(c, e, t, pal, red) {
    for (const p of pendientes) {
      let mejor = null, d2 = (160 * e.px) ** 2;
      for (const tr of red.tramos)
        for (let k = 0, s = 0; k < tr.pts.length; k += 2) {
          if (k) s += Math.hypot(tr.pts[k] - tr.pts[k - 2], tr.pts[k + 1] - tr.pts[k - 1]);
          const q = (tr.pts[k] - p.x) ** 2 + (tr.pts[k + 1] - p.y) ** 2;
          if (q < d2) { d2 = q; mejor = { tramo: tr, s0: s }; }
        }
      if (mejor) for (const dir of [1, -1]) disparos.push({ ...mejor, t0: t, dir });
    }
    pendientes = [];
    const color = pal[4], claro = mezclar(pal[4], "#ffffff", 0.7), vel = 320 * e.px;
    for (let i = disparos.length - 1; i >= 0; i--) {
      const d = disparos[i], s = d.s0 + d.dir * (t - d.t0) * vel;
      if (t < d.t0 || s < -40 * e.px || s > d.tramo.largo + 40 * e.px || !red.tramos.includes(d.tramo)) { disparos.splice(i, 1); continue; }
      pulso(c, e, (q) => puntoTramo(d.tramo, Math.min(d.tramo.largo, Math.max(0, q))), s, color, claro, 1.2, d.dir);
    }
    c.globalAlpha = 1;
  }

  /** Las vías cerca del mouse se encienden. */
  function dibujarVias(c, e, pal, red) {
    if (!e.reacciones.puntero || !e.puntero.dentro) return;
    const { x: mx, y: my } = e.puntero, radio = 130 * e.px;
    c.fillStyle = pal[4];
    for (let k = 0; k < red.vias.length; k += 2) {
      const x = red.vias[k], y = red.vias[k + 1], d = Math.hypot(x - mx, y - my);
      if (d > radio) continue;
      const f = factorCalma(e, x, y) * (1 - d / radio);
      if (f <= 0.02) continue;
      c.globalAlpha = 0.25 * f;
      c.beginPath(); c.arc(x, y, 6 * e.px, 0, TAU); c.fill();
      c.globalAlpha = 0.9 * f;
      c.beginPath(); c.arc(x, y, 2.2 * e.px, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  return {
    dibujarBorde, dibujarPlaca, dibujarDisparos, dibujarVias,
    clic(x, y) { if (disparos.length + pendientes.length < 12) pendientes.push({ x, y }); },
  };
}
