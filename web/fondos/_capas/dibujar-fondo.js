// Capa `fondo`: liso, degradé, papel, ruido o imagen, con grano encima.
import { crearCapa, crearRuido, crearAzar } from "../_sdk/wildwall.js";
import { aRgb, conAlfa, mezclar, oscurecer } from "../../comun/color.js";
import { grano } from "./texturas.js";

const cacheRuido = { clave: "", canvas: null };

/** Ruido de dos colores a baja resolución (se agranda suave). */
function ruido(e, a, b) {
  const clave = `${e.ancho}x${e.alto}:${e.semilla}:${a}${b}`;
  if (cacheRuido.clave === clave) return cacheRuido.canvas;
  const red = 6, w = Math.ceil(e.ancho / red), h = Math.ceil(e.alto / red), capa = crearCapa(w, h), img = capa.ctx.createImageData(w, h);
  const r = crearRuido(e.semilla + 70), ca = aRgb(a), cb = aRgb(b), esc = (0.004 * red) / e.px;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = Math.min(1, Math.max(0, 0.5 + 0.8 * r.fbm(i * esc, j * esc, 4))), o = (j * w + i) * 4;
      for (let k = 0; k < 3; k++) img.data[o + k] = ca[k] + (cb[k] - ca[k]) * t;
      img.data[o + 3] = 255;
    }
  capa.ctx.putImageData(img, 0, 0);
  cacheRuido.clave = clave; cacheRuido.canvas = capa.canvas;
  return capa.canvas;
}

function papel(c, e, base, segundo) {
  const W = e.ancho, H = e.alto, px = e.px, azar = crearAzar(e.semilla + 5);
  c.fillStyle = base; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 18; i++) { // nubes suaves del segundo color
    const x = azar.entre(0, W), y = azar.entre(0, H), r = azar.entre(160, 420) * px;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, conAlfa(segundo, 0.16)); g.addColorStop(1, conAlfa(segundo, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.strokeStyle = conAlfa(mezclar(base, "#ffffff", 0.5), 0.05); c.lineWidth = 0.7 * px; // fibras
  c.beginPath();
  for (let i = 0; i < 260; i++) {
    const x = azar.entre(0, W), y = azar.entre(0, H), a = azar.entre(0, Math.PI), l = azar.entre(6, 22) * px;
    c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  c.stroke();
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  v.addColorStop(0, conAlfa(base, 0)); v.addColorStop(1, conAlfa(oscurecer(base, 0.45), 0.6));
  c.fillStyle = v; c.fillRect(0, 0, W, H);
}

/** Pinta la capa de fondo con la paleta `pal` (colores por índice) e `imagenes` cargadas. */
export function pintarFondo(c, e, capa, pal, imagenes) {
  const W = e.ancho, H = e.alto, a = pal[capa.color], b = pal[capa.color2];
  const img = capa.estilo === "imagen" ? imagenes.get(capa.imagen) : null;
  if (capa.estilo === "degrade") {
    const ang = ((capa.angulo - 90) * Math.PI) / 180, l = Math.abs(W * Math.cos(ang)) / 2 + Math.abs(H * Math.sin(ang)) / 2;
    const g = c.createLinearGradient(W / 2 - Math.cos(ang) * l, H / 2 - Math.sin(ang) * l, W / 2 + Math.cos(ang) * l, H / 2 + Math.sin(ang) * l);
    g.addColorStop(0, a); g.addColorStop(1, b);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  } else if (capa.estilo === "papel") papel(c, e, a, b);
  else if (capa.estilo === "ruido") { c.imageSmoothingQuality = "high"; c.drawImage(ruido(e, a, b), 0, 0, W, H); }
  else {
    c.fillStyle = a; c.fillRect(0, 0, W, H);
    if (img && capa.ajuste === "mosaico") { c.fillStyle = c.createPattern(img, "repeat"); c.fillRect(0, 0, W, H); }
    else if (img) {
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      c.drawImage(img, (W - img.naturalWidth * k) / 2, (H - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    }
  }
  if (capa.grano > 0) { c.fillStyle = c.createPattern(grano(capa.grano), "repeat"); c.fillRect(0, 0, W, H); }
}
