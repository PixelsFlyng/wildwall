// Jardín de arena zen: una isla de arena alrededor de cada ícono (con un núcleo liso de arena húmeda bajo los nombres),
// musgo, surcos concéntricos y piedras. Hecho con el esqueleto de islas del SDK: la tierra se hornea de día y de noche y
// se rehornea solo dentro de las zonas. Cada cuadro suma los surcos que se ondulan en la orilla (borde.js), las hojas
// que caen, el rastrillo del puntero y las gotas de los clics, siempre lejos del núcleo.
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { crearCapa, crearAzar, islaPx, factorZona, pesoNucleo, borrarNucleo } from "../_sdk/wildwall.js";
import { conAlfa, aclarar, oscurecer, mezclar } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { NUCLEO, niveles, prepararBase, pintarTierra, pintarLisa, sembrarPiedras, pintarPiedra } from "./jardin.js";
import { bordeZen } from "./borde.js";

const TAU = Math.PI * 2;
let g = null, hojas = [], reloj = 0, fx = null, tamHojas = "";
const rastro = [], gotas = [], sprites = { clave: "", hojas: [] };
const azarVivo = crearAzar(Date.now() & 0xffff); // solo para las hojas que vuelven a caer

function hoja(e, azar, arriba) {
  return { x: azar.entre(-0.1, 1.1) * e.ancho, y: arriba ? -azar.entre(10, 200) * e.px : azar.entre(0, e.alto),
    vy: azar.entre(14, 26), fase: azar.entre(0, TAU), giro: azar.entre(0, TAU), vg: azar.entre(-1.2, 1.2), tipo: azar.entero(0, 2), s: azar.entre(1, 1.6) };
}

function sembrarHojas(e, v) {
  const azar = crearAzar(e.semilla + 61);
  hojas = Array.from({ length: Math.round(v.hojas) }, () => hoja(e, azar, false));
  tamHojas = `${e.ancho}x${e.alto}:${v.hojas}`;
}

/** Tres hojas horneadas (dos tonos de la paleta); se rehacen al cambiar los colores. */
function spritesHojas(e) {
  const [, , , musgo, color] = e.paletaActual, clave = musgo + color + e.px;
  if (clave === sprites.clave) return sprites.hojas;
  sprites.clave = clave;
  const px = e.px;
  sprites.hojas = [color, mezclar(color, musgo, 0.45), aclarar(color, 0.25)].map((tono) => {
    const capa = crearCapa(22 * px, 14 * px), c = capa.ctx;
    c.translate(11 * px, 7 * px);
    c.fillStyle = tono;
    c.beginPath(); c.moveTo(-9 * px, 0);
    c.quadraticCurveTo(-2 * px, -7 * px, 9 * px, 0); c.quadraticCurveTo(-2 * px, 7 * px, -9 * px, 0); c.fill();
    c.strokeStyle = conAlfa(oscurecer(tono, 0.3), 0.6); c.lineWidth = 0.7 * px;
    c.beginPath(); c.moveTo(-9 * px, 0); c.lineTo(8 * px, 0); c.stroke();
    return capa.canvas;
  });
  return sprites.hojas;
}

/** Las hojas siguen cayendo siempre; adentro de una zona que cambia se achican y se desvanecen, y no pasan sobre el núcleo. */
function dibujarHojas(c, e, t, dt) {
  const px = e.px, lista = spritesHojas(e), viento = 1 + 3 * (e.reacciones.sonido ? e.sonido : 0);
  for (let i = 0; i < hojas.length; i++) {
    const h = hojas[i];
    h.y += h.vy * px * dt;
    h.x += (Math.sin(t * 0.8 + h.fase) * 18 + 10 * (viento - 1) + 6) * px * dt;
    h.giro += h.vg * dt * viento;
    if (h.y > e.alto + 20 * px || h.x > e.ancho + 40 * px) { hojas[i] = hoja(e, azarVivo, true); continue; }
    const a = factorZona(e.reacomodo, h.x, h.y) * (1 - pesoNucleo(e, h.x, h.y, NUCLEO));
    if (a <= 0.01) continue;
    const sp = lista[h.tipo], s = h.s * (0.6 + 0.4 * a);
    c.globalAlpha = a;
    c.save(); c.translate(h.x, h.y); c.rotate(h.giro);
    c.scale(s, s * (0.55 + 0.45 * Math.abs(Math.sin(t * 1.7 + h.fase))));
    c.drawImage(sp, -sp.width / 2, -sp.height / 2);
    c.restore();
  }
  c.globalAlpha = 1;
}

/** El rastrillo: tres púas que siguen al puntero y se borran solas. */
function dibujarRastro(c, e) {
  const px = e.px, [arena, surco] = e.paletaActual, vida = 4;
  while (rastro.length && reloj - rastro[0].t > vida) rastro.shift();
  if (rastro.length < 2) return;
  c.lineCap = "round";
  for (let i = 1; i < rastro.length; i++) {
    const a = rastro[i - 1], b = rastro[i];
    if (b.t - a.t > 0.4) continue; // el puntero se fue y volvió: no unir
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const k = 1 - (reloj - b.t) / vida;
    for (const o of [-7, 0, 7]) {
      const ox = nx * o * px, oy = ny * o * px;
      c.globalAlpha = 0.8 * k; c.strokeStyle = oscurecer(surco, 0.08); c.lineWidth = 3 * px;
      c.beginPath(); c.moveTo(a.x + ox + 0.7 * px, a.y + oy + 0.9 * px); c.lineTo(b.x + ox + 0.7 * px, b.y + oy + 0.9 * px); c.stroke();
      c.globalAlpha = 0.7 * k; c.strokeStyle = aclarar(arena, 0.5); c.lineWidth = 1.4 * px;
      c.beginPath(); c.moveTo(a.x + ox - 0.6 * px, a.y + oy - 0.8 * px); c.lineTo(b.x + ox - 0.6 * px, b.y + oy - 0.8 * px); c.stroke();
    }
  }
  c.globalAlpha = 1;
}

function dibujarGotas(c, e, t) {
  const px = e.px, [arena, surco] = e.paletaActual;
  for (let i = gotas.length - 1; i >= 0; i--) {
    const q = gotas[i], edad = t - q.t;
    if (edad > 3.2) { gotas.splice(i, 1); continue; }
    for (let k = 0; k < 4; k++) {
      const ek = edad - k * 0.3;
      if (ek <= 0) continue;
      const r = (6 + 34 * Math.sqrt(ek)) * px * (1 + k * 0.15), a = Math.max(0, 1 - ek / 2.6);
      c.globalAlpha = 0.85 * a; c.strokeStyle = oscurecer(surco, 0.1); c.lineWidth = 2.6 * px;
      c.beginPath(); c.arc(q.x + 0.7 * px, q.y + 0.9 * px, r, 0, TAU); c.stroke();
      c.globalAlpha = 0.7 * a; c.strokeStyle = aclarar(arena, 0.55); c.lineWidth = 1.2 * px;
      c.beginPath(); c.arc(q.x - 0.6 * px, q.y - 0.8 * px, r, 0, TAU); c.stroke();
    }
  }
  c.globalAlpha = 1;
}

function animar(c, e, v, t, dt) {
  reloj = t;
  if (tamHojas !== `${e.ancho}x${e.alto}:${v.hojas}`) sembrarHojas(e, v);
  dibujarHojas(c, e, t, dt);
  // rastrillo y gotas, en una capa a la que se le borra el núcleo: nunca pasan por abajo de un ícono
  if (!rastro.length && !gotas.length) return;
  if (!fx || fx.canvas.width !== e.ancho || fx.canvas.height !== e.alto) fx = crearCapa(e.ancho, e.alto);
  fx.ctx.setTransform(1, 0, 0, 1, 0, 0);
  fx.ctx.clearRect(0, 0, e.ancho, e.alto);
  dibujarRastro(fx.ctx, e);
  dibujarGotas(fx.ctx, e, t);
  borrarNucleo(fx.ctx, e, NUCLEO);
  c.drawImage(fx.canvas, 0, 0);
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo(e, v) {
    const px = e.px, amplitud = 12 * px; // ≥ 10 px: el contorno del núcleo es orgánico
    return { celda: Math.max(3, Math.round(5 * px)), radio: 24 * px, ruido: { escala: 0.005 / px, amplitud }, alcance: islaPx(e, v.isla) + amplitud + niveles(v, px).afuera + 16 * px };
  },

  preparar(e, v, r) {
    if (r.etapa === "quieto" || !g) g = prepararBase(e, v);
  },

  pintarBase(c, e, v, pal, caja) { pintarTierra(c, e, g, v, pal, pal === e.paletaNoche, caja); },
  pintarLiviana(c, e, v, pal, caja) { pintarLisa(c, e, pal, caja); },
  sembrar: sembrarPiedras,
  pintarDeco(c, e, d, pal, alfa, escala) { pintarPiedra(c, e, d, pal, alfa, escala); },
  borde(c, e, v, t, mov, alfa) { bordeZen(c, e, t, mov, alfa); },
  animar,

  puntero(e, x, y, dentro) {
    if (!e.reacciones.puntero || !dentro) return;
    const u = rastro[rastro.length - 1];
    if (u && Math.hypot(x - u.x, y - u.y) < 5 * e.px) return;
    rastro.push({ x, y, t: reloj });
    if (rastro.length > 160) rastro.shift();
  },
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    gotas.push({ x, y, t: reloj });
    if (gotas.length > 5) gotas.shift();
  },
  config(e, v, cambios) {
    if (cambios.has("semilla") || cambios.has("valores")) sembrarHojas(e, v);
  },
});
