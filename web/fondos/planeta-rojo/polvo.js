// Lo vivo de Planeta rojo: polvo en el aire (y la tormenta), nubes de polvo del clic y del mouse, las luces
// de la estación y el borde animado (granos de polvo claro que se deslizan por la ladera de cada meseta).
// Todo sale del reloj `t` y de la posición, y se apaga cerca de los íconos con factorCalma.
import { puntoEn, factorCalma, muestrear } from "../_sdk/wildwall.js";
import { mezclar } from "../../comun/color.js";
import { LADERA_CSS } from "./rocas.js";

const TAU = Math.PI * 2;
const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
const NIVELES = 4; // alfas agrupados para dibujar los granos en pocas llamadas

export function crearPolvo() {
  let aire = null, claveAire = "";
  const nubes = []; // {x, y, t0, chica}
  let pendientes = [], ultimaEstela = { x: -1e9, y: -1e9 };
  const granos = new WeakMap(); // costa → {calma, px, g: Float32Array [x, y, nx, ny, fase, f]...}

  function particulas(e, v) {
    const tormenta = v.tormenta >= 1, cuanto = tormenta ? (3 * Math.max(v.polvo, 40)) / 40 : v.polvo / 40;
    const n = Math.min(tormenta ? 1400 : 600, Math.round(((e.ancho * e.alto) / (e.px * e.px) / 9000) * cuanto));
    const clave = `${n}|${e.semilla}|${tormenta}`;
    if (clave === claveAire) return aire;
    aire = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      const s = e.semilla * 0.001 + i * 1.618;
      aire.set([hash(s, 1), hash(s, 2), hash(s, 3), hash(s, 4), hash(s, 5)], i * 5);
    }
    claveAire = clave;
    return aire;
  }

  /** Polvo suspendido que deriva con el viento (con tormenta, más, más rápido y en estelas). */
  function dibujarAire(c, e, v, t, pal) {
    if (!(v.polvo > 0) && !(v.tormenta >= 1)) return;
    const a = particulas(e, v), W = e.ancho + 40 * e.px, H = e.alto, px = e.px, tormenta = v.tormenta >= 1;
    const color = mezclar(pal[1], "#ffffff", 0.25), noche = 1 - 0.45 * e.noche;
    c.fillStyle = color;
    for (let k = 0; k < a.length; k += 5) {
      const vel = (tormenta ? 70 + 110 * a[k + 2] : 6 + 14 * a[k + 2]) * px;
      const x = ((a[k] * W + vel * t) % W) - 20 * px;
      const y = a[k + 1] * H + 7 * px * Math.sin(t * (0.25 + 0.3 * a[k + 3]) + a[k + 4] * TAU);
      const f = factorCalma(e, x, y);
      if (f <= 0.01) continue;
      c.globalAlpha = (0.1 + 0.28 * a[k + 3]) * f * noche;
      const lado = (0.9 + 1.4 * a[k + 4]) * px;
      if (tormenta) c.fillRect(x, y, lado * (3 + 5 * a[k + 2]), lado * 0.7);
      else c.fillRect(x, y, lado, lado);
    }
    c.globalAlpha = 1;
  }

  /** Nubes de polvo: del clic (grandes) y del mouse (chicas). */
  function dibujarNubes(c, e, t, pal) {
    for (const n of pendientes) n.t0 = t;
    nubes.push(...pendientes);
    pendientes = [];
    const color = mezclar(pal[1], "#ffffff", 0.2), px = e.px;
    c.fillStyle = color;
    for (let i = nubes.length - 1; i >= 0; i--) {
      const n = nubes[i], dur = n.chica ? 1.1 : 2.4, k = (t - n.t0) / dur;
      if (k >= 1 || k < 0) { nubes.splice(i, 1); continue; }
      const puntos = n.chica ? 7 : 26, lejos = (n.chica ? 14 : 46) * px * (1 - (1 - k) ** 3);
      for (let j = 0; j < puntos; j++) {
        const h = hash(n.x + j * 3.1, n.y - j * 1.7), ang = h * TAU + j;
        const x = n.x + Math.cos(ang) * lejos * (0.4 + 0.6 * hash(j, n.y)), y = n.y + Math.sin(ang) * lejos * 0.6 - k * 6 * px;
        const f = factorCalma(e, x, y);
        if (f <= 0.01) continue;
        c.globalAlpha = (n.chica ? 0.3 : 0.42) * (1 - k) ** 1.5 * f;
        c.beginPath(); c.arc(x, y, (3 + (n.chica ? 6 : 12) * k * (0.5 + h)) * px, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  /** La estación lejana: cúpula, módulos y un mástil; sus luces brillan de noche y con el sonido. */
  function dibujarEstacion(c, e, t, pal, est) {
    if (!est) return;
    const px = e.px, { x, y } = est, linea = mezclar(pal[1], "#9aa4b0", 0.5);
    const f = Math.min(factorCalma(e, x - 18 * px, y - 18 * px), factorCalma(e, x + 18 * px, y), factorCalma(e, x, y)); // en un reacomodo puede quedar bajo una isla nueva
    if (f <= 0.02) return;
    c.globalAlpha = 0.75 * f;
    c.strokeStyle = linea; c.fillStyle = mezclar(pal[0], linea, 0.25); c.lineWidth = 1 * px;
    c.beginPath(); c.arc(x, y, 8 * px, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.fillRect(x + 9 * px, y - 4 * px, 9 * px, 4 * px); c.strokeRect(x + 9 * px, y - 4 * px, 9 * px, 4 * px);
    c.fillRect(x - 17 * px, y - 3 * px, 7 * px, 3 * px); c.strokeRect(x - 17 * px, y - 3 * px, 7 * px, 3 * px);
    c.beginPath(); c.moveTo(x + 14 * px, y - 4 * px); c.lineTo(x + 14 * px, y - 18 * px); c.stroke();
    const luces = [[0, -8], [14, -18], [-13, -3], [12, -4], [17, -4], [-4, -1]];
    const fuerza = Math.min(1.6, 0.18 + 0.82 * e.noche + 0.9 * e.sonido);
    c.fillStyle = pal[4];
    for (let i = 0; i < luces.length; i++) {
      const lx = x + luces[i][0] * px, ly = y + luces[i][1] * px;
      const titila = 0.65 + 0.35 * Math.sin(t * TAU / (1.3 + i * 0.37) + i * 2.1);
      const a = Math.min(1, fuerza * titila);
      c.globalAlpha = a * 0.22 * f;
      c.beginPath(); c.arc(lx, ly, (4 + 5 * fuerza) * px, 0, TAU); c.fill();
      c.globalAlpha = Math.min(1, 0.4 + a) * f;
      c.fillRect(lx - 0.9 * px, ly - 0.9 * px, 1.8 * px, 1.8 * px);
    }
    c.globalAlpha = 1;
  }

  /** Granos de una costa (cacheados): cada 6 px CSS, con su fase por posición y su factor de calma. */
  function granosDe(e, costa) {
    let g = granos.get(costa);
    if (g && g.calma === e.calma && g.px === e.px) return g.g;
    const px = e.px, paso = 6 * px, lista = [], ladera = LADERA_CSS * px, m = 12 * px;
    for (let s = 0; s < costa.largo; s += paso) {
      const p = puntoEn(costa, s);
      if (p.x < -m || p.y < -m || p.x > e.ancho + m || p.y > e.alto + m) continue;
      const f = Math.min(factorCalma(e, p.x, p.y), factorCalma(e, p.x - p.nx * ladera, p.y - p.ny * ladera));
      if (f < 0.02) continue;
      lista.push(p.x, p.y, p.nx, p.ny, hash(Math.round(p.x / px), Math.round(p.y / px)), f);
    }
    g = { calma: e.calma, px: e.px, g: Float32Array.from(lista) };
    granos.set(costa, g);
    return g.g;
  }

  /** Borde (W5): granos claros que bajan del canto de la meseta hasta el pie de la ladera, una y otra vez. */
  function dibujarBorde(c, e, t, mov, alfa, pal) {
    const px = e.px, periodo = 9 - 3 * mov, arriba = (LADERA_CSS - 1) * px, recorrido = (5 + 6 * mov) * px;
    const lado = (1.6 + 0.8 * mov) * px, caminos = Array.from({ length: NIVELES }, () => new Path2D());
    for (const costa of e.costas) {
      const g = granosDe(e, costa);
      for (let k = 0; k < g.length; k += 6) {
        const ph = fract(t / periodo + g[k + 4]), d = -arriba + ph * recorrido;
        const a = Math.sin(Math.PI * ph) * g[k + 5];
        if (a < 0.08) continue;
        const nivel = Math.min(NIVELES - 1, Math.floor(a * NIVELES));
        caminos[nivel].rect(g[k] + g[k + 2] * d - lado / 2, g[k + 1] + g[k + 3] * d - lado / 2, lado, lado);
      }
    }
    c.fillStyle = mezclar(pal[1], "#ffffff", 0.45);
    for (let n = 0; n < NIVELES; n++) {
      c.globalAlpha = alfa * (0.35 + 0.65 * mov) * ((n + 0.5) / NIVELES);
      c.fill(caminos[n]);
    }
    c.globalAlpha = 1;
  }

  const cuantas = (chica) => nubes.filter((n) => n.chica === chica).length + pendientes.filter((n) => n.chica === chica).length;

  return {
    dibujarAire, dibujarNubes, dibujarEstacion, dibujarBorde,
    clic(x, y) { if (cuantas(false) < 6) pendientes.push({ x, y, chica: false }); },
    puntero(e, x, y) {
      if ((x - ultimaEstela.x) ** 2 + (y - ultimaEstela.y) ** 2 < (22 * e.px) ** 2 || cuantas(true) >= 14) return;
      ultimaEstela = { x, y };
      if (muestrear(e.campo, x, y) > 0) pendientes.push({ x, y, chica: true });
    },
  };
}

/** El mejor lugar libre para la estación (lejos de las islas, en la mitad de arriba), o null. */
export function ubicarEstacion(e, semilla) {
  if (!e.campo) return null;
  let mejor = null, dist = 60 * e.px;
  for (let i = 0; i < 48; i++) {
    const x = e.ancho * (0.08 + 0.84 * hash(semilla + i, 7)), y = e.alto * (0.12 + 0.4 * hash(semilla - i, 3));
    const d = muestrear(e.campo, x, y);
    if (d > dist) { dist = d; mejor = { x, y }; }
  }
  return mejor;
}
