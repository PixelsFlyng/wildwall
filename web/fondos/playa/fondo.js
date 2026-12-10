// Playa: los íconos y las ventanas son bancos de arena en un mar turquesa. Arena crema rosada con borde coral y,
// en la parte honda de cada banco (el núcleo del SDK, sin cuadrado), arena mojada donde se leen los nombres.
// Afuera: palmeras, conchas, estrellas de mar y alguna sombrilla. La espuma de la orilla va y viene (W5).
// Paleta: [mar, arena, núcleo (arena mojada), coral, espuma].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, camino, sembrar, muestrear, enNucleo, pintarNucleo } from "../_sdk/wildwall.js";
import { mezclar } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { pintarDeco, patronArena, vetasAgua } from "./dibujo.js";
import { dibujarEspuma, animarAgua, ubicarLuna } from "./agua.js";

const TAU = Math.PI * 2;
// El núcleo empieza a 22 px de la costa (lejos de los íconos): queda una franja de arena seca para las palmeras
const NUCLEO = { k: 22, F: 16 };
const estado = { luna: null, ondas: [] };
let vActual = null, reloj = 0;

/** La tierra del campo de ahora (en "crecer", el que crece). */
const tierra = (e, caja) => camino(anillos(e.campo, 0, caja));

/** El mar: degradé, vetas y los bajíos que aclaran el agua cerca de la costa. */
function mar(c, e, pal, caja) {
  const z = caja ?? { x: 0, y: 0, w: e.ancho, h: e.alto }, g = c.createLinearGradient(0, 0, 0, e.alto);
  g.addColorStop(0, mezclar(pal[0], pal[4], 0.35));
  g.addColorStop(1, pal[0]);
  c.fillStyle = g;
  c.fillRect(z.x, z.y, z.w, z.h);
  vetasAgua(c, z, pal[4], e.px, e.semilla);
  if (!e.campo) return;
  c.fillStyle = pal[1];
  c.globalAlpha = 0.14; c.fill(camino(anillos(e.campo, 26 * e.px, caja)));
  c.globalAlpha = 0.2; c.fill(camino(anillos(e.campo, 11 * e.px, caja)));
  c.globalAlpha = 1;
}

/** ¿El punto cae adentro del anillo? (par o impar de cruces) */
function enAnillo(p, x, y) {
  let dentro = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) dentro = !dentro;
  return dentro;
}

/**
 * Path2D de los bancos que tienen algún ícono (su costa encierra el centro de un rect de calma), cacheado por
 * e.costas y e.calma. La arena mojada va solo ahí: alrededor de una ventana el banco queda seco.
 */
const islas = { costas: null, calma: null, camino: null };
function islasConIconos(e) {
  if (islas.costas === e.costas && islas.calma === e.calma) return islas.camino;
  const p = new Path2D(), centros = e.calma.map((q) => [q.x + q.w / 2, q.y + q.h / 2]);
  for (const costa of e.costas) {
    const b = costa.caja;
    if (centros.some(([x, y]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && enAnillo(costa.puntos, x, y))) p.addPath(costa.camino);
  }
  Object.assign(islas, { costas: e.costas, calma: e.calma, camino: p });
  return p;
}

/** Hacia dónde está el agua desde (x, y) (gradiente del campo), como ángulo. */
function haciaElAgua(e, x, y) {
  const d = 3 * e.px;
  return Math.atan2(muestrear(e.campo, x, y + d) - muestrear(e.campo, x, y - d), muestrear(e.campo, x + d, y) - muestrear(e.campo, x - d, y));
}

/** Una decoración en (x, y) o null: palmera (inclinada hacia el agua), sombrilla, estrella de mar o concha. */
function crearDeco(e, v, x, y, azar) {
  const px = e.px, hondo = -muestrear(e.campo, x, y), r = azar.sig(), pPalma = 0.06 + 0.5 * (v.palmeras / 100);
  let d = null;
  if (r < pPalma) {
    if (hondo < 2 * px || hondo > 9 * px) return null;
    const h = (15 + 6 * azar.sig()) * px, ang = haciaElAgua(e, x, y) + (azar.sig() - 0.5) * 0.7;
    const cx = x + Math.cos(ang) * h * 0.75, cy = y + Math.sin(ang) * h * 0.75;
    d = { tipo: "palma", x: cx, y: cy, rad: (6 + 0.25 * h / px + 11) * px, bx: x - cx, by: y - cy, h, ang, giro: azar.sig() * TAU, k: azar.sig() };
  } else if (r < pPalma + 0.03) {
    if (hondo < 11 * px) return null;
    d = { tipo: "sombrilla", x, y, rad: 9.5 * px, r: 8 * px, giro: azar.sig() * TAU };
  } else if (r < pPalma + 0.15) {
    if (hondo < 6 * px) return null;
    d = { tipo: "estrella", x, y, rad: 5 * px, r: 4.5 * px, giro: azar.sig() * TAU };
  } else if (r < pPalma + 0.32) {
    if (hondo < 5 * px) return null;
    d = { tipo: "concha", x, y, rad: 4 * px, r: 3.4 * px, giro: azar.sig() * TAU };
  }
  return d && !enNucleo(e, d.x, d.y, d.rad + 2 * px, NUCLEO) ? d : null;
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 14 * e.px,
    // ≥ 10 px CSS y de ondas cortas: el borde del núcleo no corre paralelo a una columna de íconos
    ruido: { escala: 0.014 / e.px, amplitud: 16 * e.px },
  }),

  preparar(e, v, r) {
    vActual = v;
    const l = estado.luna;
    if (r.etapa === "quieto" || !l || (e.campo && e.obstaculos.length && muestrear(e.campo, l.x, l.y) < 40 * e.px)) estado.luna = ubicarLuna(e);
  },

  pintarBase(c, e, v, pal, caja) {
    mar(c, e, pal, caja);
    if (!e.campo) return;
    const p = tierra(e, caja), px = e.px;
    c.fillStyle = pal[1]; c.fill(p);
    c.fillStyle = patronArena(c, pal[1], px, e.semilla); c.fill(p);
    // la orilla de la arena se tiñe de coral, por dentro
    c.save(); c.clip(p); c.strokeStyle = mezclar(pal[1], pal[3], 0.35); c.lineWidth = 7 * px; c.stroke(p); c.restore();
    c.save(); c.clip(islasConIconos(e)); pintarNucleo(c, e, pal[2], NUCLEO, 1, caja); c.restore();
    c.lineJoin = "round"; c.strokeStyle = pal[3]; c.lineWidth = 1.4 * px; c.stroke(p);
  },

  // Mientras la isla crece, la arena va lisa del color del núcleo: si la franja clara barriera el agua cuadro a
  // cuadro, cada píxel iría de turquesa a claro y a oscuro (se ve a saltos). Vuelve al fundirse en "volver".
  pintarLiviana(c, e, v, pal, caja) {
    mar(c, e, pal, caja);
    if (!e.campo) return;
    const p = tierra(e, caja);
    c.fillStyle = pal[2]; c.fill(p);
    c.lineJoin = "round"; c.strokeStyle = pal[3]; c.lineWidth = 1.4 * e.px; c.stroke(p);
  },

  sembrar(e, v, region, azar, otras) {
    if (!e.campo || !e.obstaculos.length) return [];
    return sembrar({ region, azar, paso: 10 * e.px, otras, separacion: 2 * e.px, crear: (x, y) => crearDeco(e, v, x, y, azar) });
  },

  pintarDeco(c, e, d, pal, alfa, escala) {
    pintarDeco(c, e, d, pal, alfa, escala, vActual?.sol ?? 35);
  },

  borde(c, e, v, t, mov, alfa) {
    dibujarEspuma(c, e, v, t, mov, alfa);
  },

  animar(c, e, v, t) {
    reloj = t;
    animarAgua(c, e, v, t, estado);
  },

  clic(e, x, y) {
    if (!e.reacciones.clic || (e.campo && e.obstaculos.length && muestrear(e.campo, x, y) < 4 * e.px)) return;
    estado.ondas.push({ x, y, t: reloj });
    if (estado.ondas.length > 6) estado.ondas.shift();
  },

  config(e, v) { vActual = v; },
});
