// Lo dibujado de la playa: palmeras estilizadas vistas desde arriba, conchas, estrellas de mar y sombrillas, con su
// sombra según la hora del sol; y las texturas horneadas (grano de la arena y vetas del agua).
// Paleta: [mar, arena, núcleo (arena mojada), coral, espuma]. Todo sale de ella: de noche cambia sola.
import { crearCapa } from "../_sdk/wildwall.js";
import { mezclar, oscurecer, conAlfa } from "../../comun/color.js";

const TAU = Math.PI * 2;

/** Hacia dónde cae la sombra y cuánto se estira (0..1,25), por la hora del sol (0 = mañana, 100 = tarde). */
export function sombraDe(sol) {
  const a = Math.PI * (0.9 - (0.8 * sol) / 100), largo = 0.35 + 0.9 * Math.abs(sol / 50 - 1);
  return { dx: Math.cos(a) * largo, dy: Math.sin(a) * largo * 0.8 };
}

/** Grano de la arena: un mosaico de puntitos claros y oscuros (se rehace por color). */
const granos = new Map();
export function patronArena(c, arena, px, semilla) {
  const clave = `${arena}|${px}|${semilla}`;
  let tile = granos.get(clave);
  if (!tile) {
    if (granos.size > 6) granos.clear();
    const lado = Math.round(48 * px), capa = crearCapa(lado, lado), k = capa.ctx;
    let s = (semilla * 2654435761) >>> 0;
    const azar = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) / 4294967296);
    for (let i = 0; i < 70; i++) {
      k.fillStyle = conAlfa(i % 3 ? oscurecer(arena, 0.25) : mezclar(arena, "#ffffff", 0.6), 0.35 + 0.3 * azar());
      const r = (0.4 + 0.5 * azar()) * px;
      k.beginPath(); k.arc(azar() * lado, azar() * lado, r, 0, TAU); k.fill();
    }
    tile = capa.canvas;
    granos.set(clave, tile);
  }
  return c.createPattern(tile, "repeat");
}

/** Vetas suaves del agua (líneas onduladas casi horizontales), en la caja dada. */
export function vetasAgua(c, caja, espuma, px, semilla) {
  const paso = 26 * px, onda = 140 * px, x0 = caja.x, x1 = caja.x + caja.w;
  c.strokeStyle = conAlfa(espuma, 0.09);
  c.lineWidth = 1.1 * px;
  c.beginPath();
  for (let j = Math.floor(caja.y / paso) - 1; j * paso < caja.y + caja.h + paso; j++) {
    const y0 = j * paso, fase = ((j * 37 + semilla) % 97) * 0.4;
    for (let x = Math.floor(x0 / (8 * px)) * 8 * px; x <= x1 + 8 * px; x += 8 * px) {
      const y = y0 + Math.sin((x / onda) * TAU + fase) * 3 * px;
      if (x === Math.floor(x0 / (8 * px)) * 8 * px) c.moveTo(x, y); else c.lineTo(x, y);
    }
  }
  c.stroke();
}

function sombra(c, sx, sy, rx, ry, ang) {
  c.fillStyle = "rgba(40, 20, 30, 0.16)";
  c.beginPath(); c.ellipse(sx, sy, rx, ry, ang, 0, TAU); c.fill();
}

function palmera(c, d, pal, px, s) {
  const [mar, arena, tronco] = pal, hoja = oscurecer(mezclar(mar, "#2e7a3c", 0.62), 0.18), claro = mezclar(hoja, arena, 0.3);
  const bx = d.bx, by = d.by, cx = bx + Math.cos(d.ang) * d.h, cy = by + Math.sin(d.ang) * d.h;
  sombra(c, cx + s.dx * 3 * px, cy + s.dy * 3 * px, 11 * px, 9 * px, d.giro);
  // tronco curvo con anillos
  const qx = bx + Math.cos(d.ang + 0.35 * (d.k - 0.5)) * d.h * 0.55, qy = by + Math.sin(d.ang + 0.35 * (d.k - 0.5)) * d.h * 0.55;
  c.strokeStyle = mezclar(tronco, arena, 0.25); c.lineWidth = 2.4 * px; c.lineCap = "round";
  c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(qx, qy, cx, cy); c.stroke();
  c.strokeStyle = conAlfa(oscurecer(tronco, 0.35), 0.8); c.lineWidth = 0.7 * px;
  for (let i = 1; i < 6; i++) {
    const t = i / 6, x = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * qx + t * t * cx, y = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * qy + t * t * cy;
    const n = d.ang + Math.PI / 2;
    c.beginPath(); c.moveTo(x - Math.cos(n) * 1.4 * px, y - Math.sin(n) * 1.4 * px); c.lineTo(x + Math.cos(n) * 1.4 * px, y + Math.sin(n) * 1.4 * px); c.stroke();
  }
  // copa: hojas largas que se curvan, con su nervio y el borde dentado
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = d.giro + (i / n) * TAU + 0.25 * Math.sin(i * 1.7 + d.k * 9), l = (11 + 2.5 * Math.sin(i * 2.3 + d.k * 5)) * px;
    const curva = 0.35 * (i % 2 ? 1 : -1), w = 3.2 * px;
    const tx = cx + Math.cos(a + curva * 0.5) * l, ty = cy + Math.sin(a + curva * 0.5) * l;
    const mx = cx + Math.cos(a) * l * 0.55, my = cy + Math.sin(a) * l * 0.55, ox = -Math.sin(a) * w, oy = Math.cos(a) * w;
    c.fillStyle = i % 2 ? hoja : oscurecer(hoja, 0.12);
    c.beginPath(); c.moveTo(cx, cy);
    c.quadraticCurveTo(mx + ox, my + oy, tx, ty);
    c.quadraticCurveTo(mx - ox * 0.5, my - oy * 0.5, cx, cy);
    c.fill();
    c.strokeStyle = claro; c.lineWidth = 0.6 * px;
    c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(mx + ox * 0.2, my + oy * 0.2, tx, ty); c.stroke();
  }
  c.fillStyle = oscurecer(tronco, 0.15);
  for (let i = 0; i < 3; i++) { const a = d.giro + i * 2.1; c.beginPath(); c.arc(cx + Math.cos(a) * 1.8 * px, cy + Math.sin(a) * 1.8 * px, 1.4 * px, 0, TAU); c.fill(); }
}

function concha(c, d, pal, px) {
  const [, , , coral, espuma] = pal, r = d.r;
  c.save(); c.rotate(d.giro);
  c.fillStyle = mezclar(espuma, coral, 0.25); c.strokeStyle = conAlfa(oscurecer(coral, 0.2), 0.9); c.lineWidth = 0.6 * px;
  c.beginPath(); c.moveTo(0, r * 0.6); c.arc(0, r * 0.6, r, Math.PI * 1.12, Math.PI * 1.88); c.closePath(); c.fill(); c.stroke();
  c.beginPath();
  for (let i = 1; i < 5; i++) { const a = Math.PI * (1.12 + 0.76 * (i / 5)); c.moveTo(0, r * 0.6); c.lineTo(Math.cos(a) * r, r * 0.6 + Math.sin(a) * r); }
  c.stroke();
  c.restore();
}

function estrella(c, d, pal, px) {
  const [, , , coral] = pal, r = d.r;
  c.save(); c.rotate(d.giro);
  c.fillStyle = coral; c.strokeStyle = oscurecer(coral, 0.25); c.lineWidth = 0.5 * px;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.42 : r;
    i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = conAlfa(mezclar(coral, "#ffffff", 0.5), 0.9);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; c.beginPath(); c.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 0.5 * px, 0, TAU); c.fill(); }
  c.restore();
}

function sombrilla(c, d, pal, px, s) {
  const [, , , coral, espuma] = pal, r = d.r;
  sombra(c, s.dx * 2.5 * px, s.dy * 2.5 * px, r, r * 0.92, 0);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? espuma : coral;
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, d.giro + (i / 8) * TAU, d.giro + ((i + 1) / 8) * TAU); c.closePath(); c.fill();
  }
  c.strokeStyle = conAlfa(oscurecer(coral, 0.35), 0.7); c.lineWidth = 0.7 * px;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.fillStyle = oscurecer(coral, 0.3); c.beginPath(); c.arc(0, 0, 1.4 * px, 0, TAU); c.fill();
}

/** Una decoración, centrada en (d.x, d.y), con `alfa` y `escala` (llegan y se van achicándose). */
export function pintarDeco(c, e, d, pal, alfa, escala, sol) {
  const px = e.px, s = sombraDe(sol);
  c.globalAlpha = alfa;
  c.translate(d.x, d.y);
  c.scale(escala, escala);
  if (d.tipo === "palma") palmera(c, d, pal, px, s);
  else if (d.tipo === "sombrilla") sombrilla(c, d, pal, px, s);
  else if (d.tipo === "estrella") estrella(c, d, pal, px);
  else concha(c, d, pal, px);
}
