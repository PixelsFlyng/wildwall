// Pradera en acuarela: la tierra (aguadas y la isla de pasto) se hornea, día y noche, y se redibuja solo dentro de
// las zonas cuando algo se mueve; cada cuadro suma la mancha de la orilla, el pasto, las flores, las mariposas y las luciérnagas.
// Hecho con el esqueleto de islas del SDK; la isla tiene un núcleo liso y nada animado pasa por encima.
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { crearCapa, crearAzar, crearRuido, islaPx, factorZona, pesoNucleo } from "../_sdk/wildwall.js";
import { conAlfa, aclarar, oscurecer, mezclar } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { crearBase, pintarTerreno, pintarLisa, colocar, NUCLEO } from "./acuarela.js";
import { bordeAcuarela } from "./borde.js";

const TAU = Math.PI * 2;
let geo = { pasto: [], flores: [] }, reloj = 0, ruido = crearRuido(1), hayNuevos = false, vivos = "";
let mariposas = [], luciernagas = [];
const cache = new Map(); // cielo y pigmento de cada paleta (día y noche)
const brotes = [];
const sprites = { clave: "", flores: [], luz: null };
const crece = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3));
/** Cuánto se ve algo en (x, y): según el reacomodo y sin pasar sobre el núcleo de las islas. */
const visible = (e, x, y) => factorZona(e.reacomodo, x, y) * (1 - pesoNucleo(e, x, y, NUCLEO));

/** El cielo y el pigmento de esta paleta (se guardan las últimas 3: no se rehacen en cada reacomodo). */
function capasDe(e, v, pal) {
  const clave = `${e.ancho}x${e.alto}:${e.px}:${e.semilla}:${v.manchas}:${pal.join()}`;
  if (!cache.has(clave)) {
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(clave, crearBase(e, v, pal));
  }
  return cache.get(clave);
}

/** Pasto y flores nuevos: todo, o solo lo que cae adentro de `region` (afuera de las zonas no cambia nada). */
function ubicar(e, v, region) {
  const nuevo = colocar(e, v), entera = region.length === 1 && region[0].w >= e.ancho && region[0].h >= e.alto;
  if (entera) {
    for (const f of nuevo.flores) f.t0 = reloj;
    geo = nuevo;
    return;
  }
  const dentro = (q) => region.some((z) => q.x >= z.x && q.x <= z.x + z.w && q.y >= z.y && q.y <= z.y + z.h);
  const marca = (q) => ({ ...q, nuevo: true, t0: 0 });
  geo.pasto = geo.pasto.filter((q) => !dentro(q)).concat(nuevo.pasto.filter(dentro).map(marca));
  geo.flores = geo.flores.filter((q) => !dentro(q)).concat(nuevo.flores.filter(dentro).map(marca));
  hayNuevos = true;
}

function sembrarVivos(e, v) {
  const azar = crearAzar(e.semilla + 99);
  ruido = crearRuido(e.semilla + 8);
  mariposas = Array.from({ length: v.mariposas }, (_, i) => ({
    x: azar.entre(0.2, 0.8) * e.ancho, y: azar.entre(0.2, 0.8) * e.alto, vx: 0, vy: 0, fase: azar.entre(0, TAU), orbita: azar.entre(30, 80), color: i % 2 }));
  luciernagas = Array.from({ length: 28 }, () => ({ x: azar.sig() * e.ancho, y: azar.sig() * e.alto, fase: azar.entre(0, TAU), s: azar.entre(0.5, 1) }));
  vivos = `${e.ancho}x${e.alto}:${e.semilla}:${v.mariposas}`;
}

/** Tres flores horneadas (cinco pétalos) y el brillo de las luciérnagas; se rehacen al cambiar los colores. */
function actualizarSprites(e) {
  const [, , , flor, detalle] = e.paletaActual, clave = flor + detalle + e.px;
  if (clave === sprites.clave) return;
  sprites.clave = clave;
  const px = e.px, lado = 18 * px;
  sprites.flores = [[flor, aclarar(flor, 0.6)], [detalle, aclarar(detalle, 0.6)], [aclarar(flor, 0.45), mezclar(flor, detalle, 0.5)]].map(([petalo, centro]) => {
    const capa = crearCapa(lado, lado), c = capa.ctx;
    c.translate(lado / 2, lado / 2);
    c.fillStyle = conAlfa(petalo, 0.85);
    for (let k = 0; k < 5; k++) {
      c.rotate(TAU / 5);
      c.beginPath(); c.ellipse(0, -4.2 * px, 2.8 * px, 4.2 * px, 0, 0, TAU); c.fill();
    }
    c.fillStyle = centro; c.beginPath(); c.arc(0, 0, 2.2 * px, 0, TAU); c.fill();
    return capa.canvas;
  });
  const r = 18 * px, luz = crearCapa(r * 2, r * 2), g = luz.ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, "rgba(240,255,235,1)"); g.addColorStop(0.2, "rgba(190,255,205,0.6)"); g.addColorStop(1, "rgba(150,240,190,0)");
  luz.ctx.fillStyle = g; luz.ctx.fillRect(0, 0, r * 2, r * 2);
  sprites.luz = luz.canvas;
}

const viento = (e, x, t, fuerza) => fuerza * (0.6 * Math.sin(t * 1.3 + (x * 0.006) / e.px) + 0.4 * ruido.r2((x * 0.003) / e.px + t * 0.4, 0.5));

/** Pasto y flores. Quietos van en un solo trazo; mientras la tierra cambia, agrupados por cuánto se ven (cuartos de opacidad). */
function dibujarPlantas(c, e, v, t) {
  const px = e.px, [, pasto, tallo] = e.paletaActual;
  const fuerza = (v.viento / 100) * (1 + 2 * (e.reacciones.sonido ? e.sonido : 0));
  const moviendo = e.reacomodo.etapa !== "quieto", grupos = new Map(), flores = [];
  const grupo = (a) => {
    const q = Math.round(a * 4);
    if (q <= 0) return null;
    if (!grupos.has(q)) grupos.set(q, { claro: new Path2D(), oscuro: new Path2D(), tallos: new Path2D() });
    return grupos.get(q);
  };
  const cuanto = (q) => (moviendo ? factorZona(e.reacomodo, q.x, q.y) : 1);
  for (const b of geo.pasto) {
    const gr = grupo(cuanto(b));
    if (!gr) continue;
    const w = b.lado + viento(e, b.x, t + b.fase * 0.05, fuerza) * 0.7, p = b.oscuro ? gr.oscuro : gr.claro;
    p.moveTo(b.x, b.y);
    p.quadraticCurveTo(b.x + w * b.h * 0.3, b.y - b.h * 0.6, b.x + w * b.h, b.y - b.h * (1 - 0.15 * Math.abs(w)));
  }
  const ponerFlor = (f, g, a) => {
    const gr = grupo(a);
    if (g <= 0 || !gr) return;
    const h = f.h * g, w = viento(e, f.x, t, fuerza) * 0.5, tx = f.x + w * h, ty = f.y - h;
    gr.tallos.moveTo(f.x, f.y); gr.tallos.quadraticCurveTo(f.x + w * h * 0.2, f.y - h * 0.5, tx, ty);
    flores.push({ x: tx, y: ty, s: f.tam * g, tipo: f.tipo, giro: f.fase + w, a });
  };
  for (const f of geo.flores) { const a = cuanto(f); ponerFlor(f, f.nuevo ? 0.5 + 0.5 * a : crece((reloj - f.t0 - f.demora) / 1.2), a); }
  for (let i = brotes.length - 1; i >= 0; i--) {
    const f = brotes[i], edad = reloj - f.t;
    if (edad > 9) { brotes.splice(i, 1); continue; }
    ponerFlor(f, edad > 7.5 ? 1 - (edad - 7.5) / 1.5 : crece((edad - f.demora) / 0.9), visible(e, f.x, f.y));
  }
  c.lineCap = "round";
  c.lineWidth = 1.3 * px;
  for (const [q, gr] of grupos) {
    c.globalAlpha = q / 4;
    c.strokeStyle = conAlfa(tallo, 0.8); c.stroke(gr.tallos); c.stroke(gr.oscuro);
    c.strokeStyle = conAlfa(oscurecer(pasto, 0.1), 0.9); c.stroke(gr.claro);
  }
  for (const f of flores) {
    const sp = sprites.flores[f.tipo], s = sp.width * f.s;
    c.globalAlpha = Math.round(f.a * 4) / 4;
    c.save(); c.translate(f.x, f.y); c.rotate(f.giro);
    c.drawImage(sp, -s / 2, -s / 2, s, s);
    c.restore();
  }
  c.globalAlpha = 1;
}

function dibujarMariposas(c, e, t, dt) {
  const px = e.px, [, , tallo, flor, detalle] = e.paletaActual;
  const sigue = e.reacciones.puntero && e.puntero.dentro;
  for (const m of mariposas) {
    let ox, oy;
    if (sigue) { const a = t * 0.9 + m.fase; ox = e.puntero.x + Math.cos(a) * m.orbita * px; oy = e.puntero.y + Math.sin(a * 1.3) * m.orbita * 0.6 * px; }
    else { ox = (0.5 + 0.45 * ruido.r2(t * 0.05 + m.fase, 1)) * e.ancho; oy = (0.5 + 0.45 * ruido.r2(2, t * 0.05 + m.fase)) * e.alto; }
    m.vx += ((ox - m.x) * 1.6 - m.vx * 1.2) * dt + ruido.r2(t * 2 + m.fase, 3) * 90 * px * dt;
    m.vy += ((oy - m.y) * 1.6 - m.vy * 1.2) * dt + ruido.r2(4, t * 2 + m.fase) * 90 * px * dt;
    const vel = Math.hypot(m.vx, m.vy), max = 140 * px;
    if (vel > max) { m.vx *= max / vel; m.vy *= max / vel; }
    m.x += m.vx * dt; m.y += m.vy * dt;
    const vis = visible(e, m.x, m.y);
    if (vis <= 0.02) continue;
    const aleteo = 0.25 + 0.75 * Math.abs(Math.sin(t * 13 + m.fase)), color = m.color ? flor : detalle;
    c.save(); c.translate(m.x, m.y + Math.sin(t * 6 + m.fase) * 2 * px); c.rotate(Math.atan2(m.vy, m.vx) * 0.25); c.scale(1.5, 1.5);
    c.fillStyle = conAlfa(color, 0.9 * vis);
    for (const lado of [-1, 1]) {
      c.beginPath(); c.ellipse(lado * 4.5 * px * aleteo, -2 * px, 4.8 * px * aleteo, 5.5 * px, lado * 0.5, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(lado * 3.5 * px * aleteo, 3.5 * px, 3.2 * px * aleteo, 3.5 * px, -lado * 0.4, 0, TAU); c.fill();
    }
    c.strokeStyle = conAlfa(tallo, vis); c.lineWidth = 1.4 * px;
    c.beginPath(); c.moveTo(0, -5 * px); c.lineTo(0, 6 * px); c.stroke();
    c.restore();
  }
}

function dibujarLuciernagas(c, e, t, dt) {
  if (e.noche <= 0.02) return;
  const px = e.px, l = sprites.luz;
  c.globalCompositeOperation = "lighter";
  for (const f of luciernagas) {
    f.x += ruido.r2(f.fase, t * 0.3) * 30 * px * dt; f.y += ruido.r2(t * 0.3, f.fase) * 30 * px * dt;
    if (f.x < 0) f.x += e.ancho; if (f.x > e.ancho) f.x -= e.ancho; if (f.y < 0) f.y += e.alto; if (f.y > e.alto) f.y -= e.alto;
    const k = Math.max(0, Math.sin(t * 1.1 + f.fase)) * e.noche * visible(e, f.x, f.y);
    if (k < 0.03) continue;
    c.globalAlpha = k; const s = l.width * f.s;
    c.drawImage(l, f.x - s / 2, f.y - s / 2, s, s);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
}

function animar(c, e, v, t, dt) {
  reloj = t;
  if (vivos !== `${e.ancho}x${e.alto}:${e.semilla}:${v.mariposas}`) sembrarVivos(e, v);
  if (hayNuevos && e.reacomodo.etapa === "quieto") { // lo que llegó en el reacomodo queda como el resto
    for (const q of geo.pasto) q.nuevo = false;
    for (const q of geo.flores) if (q.nuevo) { q.nuevo = false; q.t0 = -100; }
    hayNuevos = false;
  }
  actualizarSprites(e);
  dibujarPlantas(c, e, v, t);
  dibujarMariposas(c, e, t, dt);
  dibujarLuciernagas(c, e, t, dt);
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo(e, v) {
    const px = e.px, amplitud = 14 * px;
    return { celda: Math.max(3, Math.round(6 * px)), radio: 26 * px, ruido: { escala: 0.006 / px, amplitud }, alcance: islaPx(e, v.isla) + amplitud + 60 * px };
  },

  pintarBase(c, e, v, pal, caja) { pintarTerreno(c, e, pal, caja, capasDe(e, v, pal)); },
  pintarLiviana(c, e, v, pal, caja) { pintarLisa(c, e, pal, caja, capasDe(e, v, pal)); },

  // el pasto y las flores no son decoraciones fijas (se mecen cada cuadro): el esqueleto solo avisa dónde cambian
  sembrar(e, v, region) { ubicar(e, v, region); return []; },

  borde(c, e, v, t, mov, alfa) { bordeAcuarela(c, e, t, mov, alfa); },
  animar,

  puntero() {},
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    const azar = crearAzar(Math.floor(reloj * 1000) + e.semilla);
    for (let k = 0; k < 7; k++) {
      const a = azar.entre(0, TAU), d = azar.entre(4, 38) * e.px;
      brotes.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.5 + 10 * e.px, h: azar.entre(10, 24) * e.px, tam: azar.entre(0.8, 1.3), tipo: azar.entero(0, 2), demora: k * 0.08, fase: azar.entre(0, TAU), t: reloj });
    }
    while (brotes.length > 42) brotes.shift();
  },
});
