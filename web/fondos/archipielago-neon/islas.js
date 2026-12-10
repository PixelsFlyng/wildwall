// Las islas del archipiélago: placas oscuras de un solo color (liso bajo los íconos, sin cuadrado) con borde de
// neón (magenta y cyan alternados por franjas) y el halo de afuera (horneado a media resolución, nunca hacia adentro).
import { anillos, camino, borrarNucleo } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

export const NUCLEO = { k: 6, F: 14 };

/** Degradé diagonal que alterna los dos neones: cada isla queda de uno o del otro. */
export function degradeNeon(c, W, H, pal) {
  const g = c.createLinearGradient(0, 0, W * 0.85, H);
  const [, , a, b] = pal;
  for (let i = 0; i < 6; i++) {
    const t = i / 6, col = i % 2 ? b : a;
    g.addColorStop(t, col); g.addColorStop(Math.min(1, t + 0.1), col);
  }
  g.addColorStop(1, b);
  return g;
}

/**
 * Aura punteada, placa, texturas (bisel, brillo interno, líneas de pantalla) y costa de neón. Con `caja`, solo los
 * contornos de ese pedazo (el que llama recorta). Las texturas se pintan en `tex` y se les borra el núcleo.
 */
export function pintarIslas(c, e, pal, caja, tex) {
  if (!e.campo) return;
  const px = e.px, [, placa, neonA, neonB, halo] = pal;
  const tierra = camino(anillos(e.campo, 0, caja));
  const neon = degradeNeon(c, e.ancho, e.alto, pal);

  c.save();
  c.setLineDash([2 * px, 7 * px]);
  c.lineWidth = 1 * px;
  c.strokeStyle = conAlfa(halo, 0.5);
  c.stroke(camino(anillos(e.campo, 18 * px, caja)));
  c.restore();

  c.fillStyle = placa;
  c.fill(tierra);

  const k = tex.ctx;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.clearRect(0, 0, e.ancho, e.alto);
  k.save();
  k.clip(tierra);
  k.strokeStyle = neon;
  k.globalAlpha = 0.1; k.lineWidth = 16 * px; k.stroke(tierra);
  k.globalAlpha = 0.12; k.lineWidth = 6 * px; k.stroke(tierra);
  k.globalAlpha = 1;
  k.lineWidth = 1 * px;
  k.strokeStyle = conAlfa(neonB, 0.2);
  k.stroke(camino(anillos(e.campo, -7 * px, caja)));
  k.strokeStyle = conAlfa(neonA, 0.08);
  k.stroke(camino(anillos(e.campo, -22 * px, caja)));
  k.fillStyle = conAlfa(mezclar(placa, neonB, 0.5), 0.05);
  const y0 = caja ? Math.floor(caja.y / (4 * px)) * 4 * px : 0, y1 = caja ? caja.y + caja.h : e.alto;
  for (let y = y0; y < y1; y += 4 * px) k.fillRect(caja ? caja.x : 0, y, caja ? caja.w : e.ancho, 1 * px);
  k.restore();
  borrarNucleo(k, e, NUCLEO);
  c.drawImage(tex.canvas, 0, 0);

  c.strokeStyle = neon; c.lineWidth = 2 * px; c.stroke(tierra);
  c.strokeStyle = conAlfa("#ffffff", 0.45); c.lineWidth = 0.7 * px; c.stroke(tierra);
}

/** Versión liviana para el reacomodo: la placa lisa y la costa apagada, sin brillos ni líneas. */
export function pintarPlacas(c, e, pal, caja) {
  if (!e.campo) return;
  const tierra = camino(anillos(e.campo, 0, caja));
  c.fillStyle = pal[1];
  c.fill(tierra);
  c.globalAlpha = 0.3;
  c.strokeStyle = degradeNeon(c, e.ancho, e.alto, pal); c.lineWidth = 1.5 * e.px; c.stroke(tierra);
  c.globalAlpha = 1;
}

/** Halo a media resolución: violeta ancho y neón angosto, borrado adentro de la tierra. */
export function hornearBrillo(capa, e, pal) {
  const c = capa.ctx, px = e.px;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, capa.canvas.width, capa.canvas.height);
  if (!e.campo) return;
  c.scale(capa.canvas.width / e.ancho, capa.canvas.height / e.alto);
  const tierra = camino(anillos(e.campo, 0));
  c.filter = `blur(${8 * px}px)`;
  c.strokeStyle = pal[4]; c.lineWidth = 34 * px; c.stroke(tierra);
  c.filter = `blur(${3 * px}px)`;
  c.strokeStyle = degradeNeon(c, e.ancho, e.alto, pal); c.lineWidth = 9 * px; c.stroke(tierra);
  c.filter = "none";
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = "#000"; c.fill(tierra);
  c.globalCompositeOperation = "source-over";
}
