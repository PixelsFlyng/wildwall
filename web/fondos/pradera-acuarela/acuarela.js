// Lo estático de la pradera: papel de acuarela con manchas, aguadas de pasto alrededor de cada isla y la isla lisa
// (con su núcleo liso, sin cuadrado). Todo se pinta con el campo actual, entero o solo dentro de una caja. También ubica el pasto y las flores.
import { crearCapa, contornos, suavizar, crearAzar, crearRuido, muestrear, enNucleo, anillos, camino, pintarNucleo } from "../_sdk/wildwall.js";
import { conAlfa, mezclar, oscurecer } from "../../comun/color.js";
import { colorIsla } from "./colores.js";

const TAU = Math.PI * 2;
export const NUCLEO = { k: 6, F: 20 };
const AGUADAS = [14, 26, 36]; // px CSS de la costa hacia afuera: las tres pasadas de aguada
const caminos = (campo, nivel) => contornos(campo, nivel).map((a) => suavizar(a, 2));
const textura = { clave: "", papel: null };

/** Papel de grano grueso (manchitas translúcidas), independiente de la paleta. */
function papel(px) {
  if (textura.clave === String(px)) return textura.papel;
  const lado = 256, capa = crearCapa(lado, lado), c = capa.ctx, azar = crearAzar(23);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = azar.sig() < 0.5 ? `rgba(60,50,40,${azar.entre(0.01, 0.04)})` : `rgba(255,255,255,${azar.entre(0.02, 0.06)})`;
    c.beginPath(); c.arc(azar.entre(0, lado), azar.entre(0, lado), azar.entre(0.5, 2.2), 0, TAU); c.fill();
  }
  textura.clave = String(px); textura.papel = capa.canvas;
  return capa.canvas;
}

/** Una mancha de acuarela: polígono irregular con varias pasadas y el borde más oscuro. */
function mancha(c, azar, ruido, x, y, r, color, px) {
  for (let pasada = 0; pasada < 3; pasada++) {
    const p = new Path2D(), rr = r * (1 - pasada * 0.18), ox = azar.entre(-0.08, 0.08) * r, oy = azar.entre(-0.08, 0.08) * r;
    for (let k = 0; k <= 36; k++) {
      const a = (k / 36) * TAU, d = rr * (0.78 + 0.32 * ruido.fbm(Math.cos(a) * 1.3 + x * 0.01 + pasada, Math.sin(a) * 1.3 + y * 0.01, 3));
      k ? p.lineTo(x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d) : p.moveTo(x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d);
    }
    p.closePath();
    c.fillStyle = conAlfa(color, 0.11); c.fill(p);
    c.strokeStyle = conAlfa(oscurecer(color, 0.2), 0.16); c.lineWidth = 1.6 * px; c.stroke(p);
  }
}

/**
 * Lo que no depende de dónde estén los íconos, con una paleta [cielo, pasto, tallo, flor, detalle]:
 * el cielo con sus manchas y el pigmento que se junta dentro de las aguadas (a media resolución: es blando).
 */
export function crearBase(e, v, pal) {
  const px = e.px, W = e.ancho, H = e.alto;
  const base = crearCapa(W, H), c = base.ctx;
  c.fillStyle = pal[0]; c.fillRect(0, 0, W, H);
  const azar = crearAzar(e.semilla + 3), ruido = crearRuido(e.semilla + 4);
  const n = Math.round((v.manchas / 100) * 26);
  const tonos = [oscurecer(pal[0], 0.12), pal[4], mezclar(pal[1], pal[0], 0.3), pal[3]];
  for (let i = 0; i < n; i++)
    mancha(c, azar, ruido, azar.entre(-0.1, 1.1) * W, azar.entre(-0.1, 1.1) * H, azar.entre(90, 320) * px, tonos[i % (i % 7 === 6 ? 4 : 3)], px);
  const pigmento = crearCapa(W / 2, H / 2), p = pigmento.ctx, az2 = crearAzar(e.semilla + 5);
  p.scale(0.5, 0.5);
  for (let i = 0; i < 14; i++)
    mancha(p, az2, ruido, az2.entre(0, W), az2.entre(0, H), az2.entre(60, 180) * px, i % 2 ? oscurecer(pal[1], 0.25) : pal[4], px);
  return { base, pigmento };
}

/** Pinta la tierra (aguadas, pigmento, papel y la isla con su núcleo liso) con una paleta; el que llama ya recortó a `caja`. */
export function pintarTerreno(c, e, pal, caja, capas) {
  const px = e.px, W = e.ancho, H = e.alto;
  c.lineJoin = "round";
  c.drawImage(capas.base.canvas, 0, 0);
  const aguadas = AGUADAS.map((d) => camino(anillos(e.campo, d * px, caja))), isla = camino(anillos(e.campo, 0, caja));
  for (const a of aguadas) { c.fillStyle = conAlfa(pal[1], 0.38); c.fill(a); }
  c.save(); c.clip(aguadas[1]); c.drawImage(capas.pigmento.canvas, 0, 0, W, H); c.restore();
  c.strokeStyle = conAlfa(oscurecer(pal[1], 0.25), 0.25); c.lineWidth = 2 * px; c.stroke(aguadas[2]);
  const patron = c.createPattern(papel(px), "repeat");
  c.save(); c.globalCompositeOperation = "multiply"; c.fillStyle = patron; c.fillRect(0, 0, W, H); c.restore();
  c.globalAlpha = 0.6; c.fillStyle = patron; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  // la isla: pasto más claro que se oscurece hacia adentro hasta el núcleo liso (el color legible bajo los nombres)
  const nucleo = colorIsla(pal);
  c.fillStyle = mezclar(pal[1], nucleo, 0.7); c.fill(isla);
  c.save(); c.clip(isla); c.globalAlpha = 0.15; c.fillStyle = patron; c.fillRect(0, 0, W, H); c.restore();
  pintarNucleo(c, e, nucleo, NUCLEO, 1, caja);
  c.strokeStyle = conAlfa(oscurecer(pal[1], 0.35), 0.28); c.lineWidth = 2.5 * px; c.stroke(isla);
}

/** Versión liviana para el reacomodo: papel, aguadas llanas y la isla lisa del color del núcleo (sin saltos al crecer). */
export function pintarLisa(c, e, pal, caja, capas) {
  c.drawImage(capas.base.canvas, 0, 0);
  for (const d of AGUADAS) { c.fillStyle = conAlfa(pal[1], 0.38); c.fill(camino(anillos(e.campo, d * e.px, caja))); }
  const isla = camino(anillos(e.campo, 0, caja));
  c.fillStyle = colorIsla(pal); c.fill(isla);
  c.strokeStyle = conAlfa(oscurecer(pal[1], 0.35), 0.4); c.lineWidth = 2.5 * e.px; c.stroke(isla);
}

/** Puntos a lo largo de los anillos, cada `paso` px de recorrido: {x, y, nx, ny} (normal hacia afuera de la isla). */
function aLoLargo(campo, anillos, paso, azar) {
  const puntos = [];
  for (const a of anillos) {
    let falta = azar.entre(0, paso);
    for (let i = 2; i < a.length; i += 2) {
      const dx = a[i] - a[i - 2], dy = a[i + 1] - a[i - 1], l = Math.hypot(dx, dy);
      falta -= l;
      if (falta > 0) continue;
      falta = paso * azar.entre(0.5, 1.5);
      let nx = dy / (l || 1), ny = -dx / (l || 1);
      if (muestrear(campo, a[i] + nx * 4, a[i + 1] + ny * 4) < muestrear(campo, a[i], a[i + 1])) { nx = -nx; ny = -ny; }
      puntos.push({ x: a[i], y: a[i + 1], nx, ny });
      if (puntos.length > 2500) return puntos;
    }
  }
  return puntos;
}

/** Dónde crecen el pasto y las flores: a lo largo de la costa, casi todo del lado de la isla y nunca sobre el núcleo de la isla. */
export function colocar(e, v) {
  const px = e.px, azar = crearAzar(e.semilla + 15), g = { pasto: [], flores: [] };
  if (!e.campo || !e.obstaculos.length) return g;
  const costa = caminos(e.campo, 0), libre = (x, y, h) => !enNucleo(e, x, y, 8 * px, NUCLEO) && !enNucleo(e, x, y - h, 8 * px, NUCLEO);
  if (v.pasto > 0)
    for (const p of aLoLargo(e.campo, costa, (14 - 0.11 * v.pasto) * px, azar)) {
      const n = azar.entero(2, 4);
      for (let k = 0; k < n; k++) {
        const hacia = azar.entre(-24, 6) * px;
        const b = { x: p.x + p.nx * hacia + azar.entre(-4, 4) * px, y: p.y + p.ny * hacia, h: azar.entre(9, 22) * px,
          lado: azar.entre(-0.25, 0.25), fase: azar.entre(0, TAU), oscuro: azar.sig() < 0.4 };
        if (libre(b.x, b.y, b.h)) g.pasto.push(b);
      }
    }
  if (v.flores > 0)
    for (const p of aLoLargo(e.campo, costa, (110 - 0.9 * v.flores) * px, azar)) {
      const f = { x: p.x + p.nx * azar.entre(-16, 6) * px, y: p.y + p.ny * azar.entre(-16, 6) * px, h: azar.entre(12, 26) * px,
        tam: azar.entre(0.7, 1.2), tipo: azar.entero(0, 2), demora: azar.entre(0, 0.9), fase: azar.entre(0, TAU) };
      if (libre(f.x, f.y, f.h)) g.flores.push(f);
    }
  return g;
}
