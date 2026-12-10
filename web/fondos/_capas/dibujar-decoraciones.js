// Capa `decoraciones`: formas repartidas en el agua, la tierra, el borde o en todo; quietas o animadas.
import { sprite } from "./texturas.js";

const TAU = Math.PI * 2;
const MAX_QUIETAS = 1500, MAX_VIVAS = 450;
const DERECHAS = new Set(["arboles", "montes"]); // no se giran

/** Azar fijo por celda: mover un ícono no revuelve las decoraciones lejanas. */
export function hash01(i, j, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** ¿El punto con distancia `s` a la costa (negativa en tierra) cae en la zona pedida? */
export function enZona(donde, s, margen) {
  if (donde === "agua") return s > margen;
  if (donde === "tierra") return s < -margen * 0.6;
  if (donde === "borde") return Math.abs(s) < margen * 1.2;
  return true;
}

/** Lugares de las decoraciones. `zona(x, y)` = distancia con signo a la costa más cercana. */
export function prepararDecoraciones(e, capa, indice, zona) {
  const px = e.px, tam = capa.tamano * px, d = { capa, items: [] };
  if (capa.densidad <= 0) return d;
  const paso = tam * (1.15 + 5 * (1 - capa.densidad)), semilla = e.semilla + 300 + indice * 41;
  const tope = capa.animado ? MAX_VIVAS : MAX_QUIETAS;
  for (let j = 0; j * paso < e.alto + paso; j++)
    for (let i = 0; i * paso < e.ancho + paso; i++) {
      const x = (i + 0.1 + 0.8 * hash01(i, j, semilla)) * paso, y = (j + 0.1 + 0.8 * hash01(i, j, semilla + 1)) * paso;
      if (x > e.ancho || y > e.alto || !enZona(capa.donde, zona(x, y), tam * 0.6)) continue;
      const vari = capa.variacion;
      d.items.push({ x, y, s: 1 + vari * (hash01(i, j, semilla + 2) - 0.5),
        giro: DERECHAS.has(capa.forma) ? (hash01(i, j, semilla + 3) - 0.5) * 0.2 * vari : (hash01(i, j, semilla + 3) - 0.5) * TAU * vari,
        fase: hash01(i, j, semilla + 4) * TAU });
      if (d.items.length >= tope) return d;
    }
  return d;
}

export function pintarDecoraciones(c, e, d, pal, imagenes, t = 0) {
  const capa = d.capa, px = e.px, tam = capa.tamano * px;
  const img = capa.forma === "imagen" ? imagenes.get(capa.imagen) : null;
  if (capa.forma === "imagen" && !img) return;
  const sp = sprite(capa.forma, pal[capa.color], tam, px, img), w = sp.width;
  const vivo = capa.animado;
  for (const it of d.items) {
    let alfa = capa.opacidad, dx = 0, dy = 0, giro = it.giro, s = it.s;
    if (vivo) {
      const f = t + it.fase;
      if (capa.forma === "olas") { dx = Math.sin(f * 0.7) * 4 * px; alfa *= 0.55 + 0.45 * Math.sin(f * 0.9); }
      else if (capa.forma === "estrellas" || capa.forma === "puntos") { alfa *= 0.45 + 0.55 * Math.abs(Math.sin(f * 1.3)); s *= 0.9 + 0.1 * Math.sin(f * 2); }
      else if (capa.forma === "arboles" || capa.forma === "flores") giro += Math.sin(f * 1.4) * 0.08;
      else dy = Math.sin(f) * 1.5 * px;
    }
    if (alfa <= 0.01) continue;
    c.globalAlpha = Math.min(1, alfa);
    const ws = w * s;
    if (giro) {
      c.save(); c.translate(it.x + dx, it.y + dy); c.rotate(giro);
      c.drawImage(sp, -ws / 2, -ws / 2, ws, ws); c.restore();
    } else c.drawImage(sp, it.x + dx - ws / 2, it.y + dy - ws / 2, ws, ws);
  }
  c.globalAlpha = 1;
}
