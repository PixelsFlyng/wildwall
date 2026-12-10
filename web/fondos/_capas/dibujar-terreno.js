// Capa `terreno`: una masa alrededor de los íconos, las ventanas o ambos, con su propio campo de distancia.
import { campoDistancia, contornos, suavizar, aPath2D } from "../_sdk/wildwall.js";
import { conAlfa, oscurecer, aclarar } from "../../comun/color.js";
import { grano, trama } from "./texturas.js";

export const caminos = (campo, nivel) => contornos(campo, nivel).map((a) => suavizar(a, 2));

/** Los obstáculos que rodea un terreno. */
export const rectsDe = (e, capa) => e.obstaculos.filter((r) => capa.alrededor === "ambos" || (capa.alrededor === "iconos") === (r.tipo === "icono"));

/** Cuánto se corre la costa por el ruido (px de canvas): lo usa también el alcance del reacomodo. */
export const amplitudDe = (e, capa) => capa.irregularidad * (8 + 0.45 * capa.radio) * e.px;

/** El campo de distancia de un terreno con los obstáculos actuales (o null si no hay a quién rodear). */
export function campoTerreno(e, capa, indice) {
  const px = e.px, rects = rectsDe(e, capa);
  if (!rects.length) return null;
  const amplitud = amplitudDe(e, capa);
  return campoDistancia(e.ancho, e.alto, Math.max(3, Math.round(6 * px)), rects, {
    redondeo: Math.min(24, 6 + capa.radio * 0.3) * px,
    ruido: amplitud > 0 ? { semilla: e.semilla + indice * 17, escala: (0.003 + 0.02 * capa.detalle) / px, amplitud } : null,
  });
}

/** Campo y contorno de un terreno. `indice` lo distingue en el azar. */
export function prepararTerreno(e, capa, indice) {
  const L = capa.radio * e.px, t = { capa, L, indice, campo: campoTerreno(e, capa, indice), path: null };
  if (t.campo) t.path = aPath2D(caminos(t.campo, L));
  return t;
}

export function pintarTerreno(c, e, t, pal, imagenes) {
  if (!t.path) return;
  const capa = t.capa, px = e.px, color = pal[capa.color];
  c.save();
  c.globalAlpha = capa.opacidad;
  c.shadowColor = "rgba(0,0,0,0.28)"; c.shadowBlur = 10 * px; c.shadowOffsetY = 3 * px;
  c.fillStyle = color; c.fill(t.path);
  c.shadowColor = "transparent";
  c.clip(t.path);
  const img = capa.textura === "imagen" ? imagenes.get(capa.imagen) : null;
  let relleno = null;
  if (capa.textura === "puntos" || capa.textura === "rayas") relleno = trama(capa.textura, conAlfa(oscurecer(color, 0.3), 0.55), px);
  else if (capa.textura === "papel") relleno = grano(0.7);
  else if (img) relleno = img;
  if (relleno) { c.fillStyle = c.createPattern(relleno, "repeat"); c.fillRect(0, 0, e.ancho, e.alto); }
  // un borde de luz por dentro, para que no quede plano
  c.strokeStyle = conAlfa(aclarar(color, 0.35), 0.35); c.lineWidth = 3 * px; c.stroke(t.path);
  c.restore();
}
