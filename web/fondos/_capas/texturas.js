// Mosaicos chicos que se repiten (grano, puntos, rayas) y formas compartidas por varias capas.
import { crearCapa, crearAzar } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";

const TAU = Math.PI * 2;
const cache = new Map();

function memo(clave, crear) {
  if (!cache.has(clave)) {
    if (cache.size > 40) cache.clear();
    cache.set(clave, crear());
  }
  return cache.get(clave);
}

/** Grano blanco y negro translúcido; `fuerza` 0..1. */
export const grano = (fuerza) => memo(`grano${Math.round(fuerza * 20)}`, () => {
  const lado = 180, capa = crearCapa(lado, lado), img = capa.ctx.createImageData(lado, lado), azar = crearAzar(31);
  for (let i = 0; i < lado * lado; i++) {
    const r = azar.sig(), a = Math.abs(r - 0.5) * 2;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = r > 0.5 ? 255 : 0;
    img.data[i * 4 + 3] = Math.round(a * a * 110 * fuerza);
  }
  capa.ctx.putImageData(img, 0, 0);
  return capa.canvas;
});

/** Puntos o rayas de un color, para rellenar un terreno. */
export const trama = (tipo, color, px) => memo(`${tipo}${color}${px}`, () => {
  const lado = Math.max(4, Math.round((tipo === "puntos" ? 9 : 8) * px)), capa = crearCapa(lado, lado), c = capa.ctx;
  c.fillStyle = color; c.strokeStyle = color;
  if (tipo === "puntos") { c.beginPath(); c.arc(lado / 2, lado / 2, Math.max(0.8, 1.2 * px), 0, TAU); c.fill(); }
  else {
    c.lineWidth = Math.max(0.8, 1.1 * px);
    c.beginPath(); c.moveTo(-1, lado + 1); c.lineTo(lado + 1, -1); c.moveTo(-1, 1); c.lineTo(1, -1); c.moveTo(lado - 1, lado + 1); c.lineTo(lado + 1, lado - 1); c.stroke();
  }
  return capa.canvas;
});

/** Brillo radial (para chispas, puntos de luz y estelas). */
export const brillo = (color, radio) => memo(`brillo${color}${Math.round(radio)}`, () => {
  const r = Math.max(2, Math.round(radio)), capa = crearCapa(r * 2, r * 2), g = capa.ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, conAlfa(color, 1)); g.addColorStop(0.3, conAlfa(color, 0.45)); g.addColorStop(1, conAlfa(color, 0));
  capa.ctx.fillStyle = g; capa.ctx.fillRect(0, 0, r * 2, r * 2);
  return capa.canvas;
});

/** Dibuja una forma centrada en (0,0), de tamaño `s`, con el color ya puesto en fillStyle/strokeStyle. */
export function forma(c, nombre, s, px, imagen = null) {
  const r = s / 2;
  switch (nombre) {
    case "estrellas": {
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU - Math.PI / 2, rr = k % 2 ? r * 0.42 : r;
        k ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath(); c.fill(); break;
    }
    case "arboles":
      c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.62, r * 0.45); c.lineTo(-r * 0.62, r * 0.45); c.closePath(); c.fill();
      c.fillRect(-r * 0.09, r * 0.4, r * 0.18, r * 0.6); break;
    case "montes":
      c.lineWidth = Math.max(1, s * 0.07); c.lineJoin = "round";
      c.beginPath(); c.moveTo(-r, r * 0.7); c.lineTo(-r * 0.1, -r * 0.7); c.lineTo(r, r * 0.7); c.stroke();
      c.globalAlpha *= 0.5;
      c.beginPath(); c.moveTo(-r * 0.1, -r * 0.7); c.lineTo(r, r * 0.7); c.lineTo(r * 0.2, r * 0.7); c.closePath(); c.fill(); break;
    case "olas":
      c.lineWidth = Math.max(1, s * 0.08); c.lineCap = "round";
      c.beginPath(); c.moveTo(-r, r * 0.15);
      c.quadraticCurveTo(-r * 0.5, -r * 0.45, 0, r * 0.05); c.quadraticCurveTo(r * 0.5, r * 0.5, r, -r * 0.2); c.stroke(); break;
    case "piedras":
      c.beginPath(); c.ellipse(0, 0, r, r * 0.68, 0.3, 0, TAU); c.fill();
      c.globalAlpha *= 0.35; c.fillStyle = "#ffffff";
      c.beginPath(); c.ellipse(-r * 0.3, -r * 0.25, r * 0.4, r * 0.22, 0.3, 0, TAU); c.fill(); break;
    case "flores":
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        c.beginPath(); c.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.42, r * 0.28, a, 0, TAU); c.fill();
      }
      c.globalAlpha *= 0.6; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(0, 0, r * 0.22, 0, TAU); c.fill(); break;
    case "imagen":
      if (imagen) {
        const k = s / Math.max(imagen.naturalWidth, imagen.naturalHeight, 1);
        c.drawImage(imagen, (-imagen.naturalWidth * k) / 2, (-imagen.naturalHeight * k) / 2, imagen.naturalWidth * k, imagen.naturalHeight * k);
      }
      break;
    default: // puntos
      c.beginPath(); c.arc(0, 0, r * 0.5, 0, TAU); c.fill();
  }
}

/** Una forma horneada en un canvas (con margen), para dibujarla rápido muchas veces. */
export const sprite = (nombre, color, s, px, imagen = null) =>
  memo(`sp${nombre}${color}${Math.round(s)}${imagen?.src ?? ""}`, () => {
    const lado = Math.ceil(s * 1.3) + 2, capa = crearCapa(lado, lado), c = capa.ctx;
    c.translate(lado / 2, lado / 2); c.fillStyle = color; c.strokeStyle = color;
    forma(c, nombre, s, px, imagen);
    return capa.canvas;
  });
