// Kit de islas (W2): contornos de un pedazo del campo, decoraciones que se van o llegan, y cuánto se ve
// lo animado dentro de las zonas. Era el etapas.js copiado en Archipiélago neón y Cosmos; mismos nombres.
import { contornos, suavizar } from "./geometria.js";
import { enZona } from "./reacomodo.js";

const EXTRA = 4; // celdas de más afuera del lienzo: la costa cierra fuera de la vista y no corre por el borde

/**
 * Anillos suavizados del nivel dado. El campo se estira `EXTRA` celdas afuera del lienzo (repitiendo
 * el borde), así una isla pegada al borde sigue de largo. Con `zona`, solo un pedazo alrededor de ella.
 */
export function anillos(campo, nivel, zona = null, margen = 3) {
  if (!campo) return [];
  const { cols, filas, celda, d } = campo;
  let i0 = -EXTRA, i1 = cols - 1 + EXTRA, j0 = -EXTRA, j1 = filas - 1 + EXTRA;
  if (zona) {
    i0 = Math.max(i0, Math.floor(zona.x / celda) - margen); i1 = Math.min(i1, Math.ceil((zona.x + zona.w) / celda) + margen);
    j0 = Math.max(j0, Math.floor(zona.y / celda) - margen); j1 = Math.min(j1, Math.ceil((zona.y + zona.h) / celda) + margen);
  }
  const w = i1 - i0 + 1, h = j1 - j0 + 1;
  if (w < 2 || h < 2) return [];
  const sub = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const fila = Math.min(filas - 1, Math.max(0, j0 + j)) * cols;
    for (let i = 0; i < w; i++) sub[j * w + i] = d[fila + Math.min(cols - 1, Math.max(0, i0 + i))];
  }
  const dx = i0 * celda, dy = j0 * celda;
  return contornos({ cols: w, filas: h, celda, d: sub }, nivel).map((a) => {
    const s = suavizar(a, 2);
    for (let k = 0; k < s.length; k += 2) { s[k] += dx; s[k + 1] += dy; }
    return s;
  });
}

/** Path2D de los anillos. */
export function camino(lista) {
  const p = new Path2D();
  for (const a of lista) {
    p.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
    p.closePath();
  }
  return p;
}

const toca = (z, d) => d.x + d.rad > z.x && d.x - d.rad < z.x + z.w && d.y + d.rad > z.y && d.y - d.rad < z.y + z.h;
const contiene = (z, d) => d.x - d.rad >= z.x && d.x + d.rad <= z.x + z.w && d.y - d.rad >= z.y && d.y + d.rad <= z.y + z.h;

/** ¿La caja de la decoración (centro ± rad) toca alguna zona? */
export const tocaZona = (zonas, d) => zonas.some((z) => toca(z, d));
/** ¿La caja de la decoración cae entera dentro de una zona? */
export const dentroZona = (zonas, d) => zonas.some((z) => contiene(z, d));

/** Progreso propio de cada decoración: escalonado de hasta 120 ms y curva suave. */
export function progreso(r, d, duracion) {
  const demora = (Math.abs(Math.sin(d.x * 12.9898 + d.y * 78.233)) * 120) / duracion;
  const k = Math.min(1, Math.max(0, (r.k - demora) / (1 - 120 / duracion)));
  return k * k * (3 - 2 * k);
}

/** Cuánto se ve una decoración según su estado: "fija", "sale" (salir) o "llega" (volver). */
export function alfaDeco(r, d) {
  if (d.estado === "sale") return r.etapa === "salir" ? 1 - progreso(r, d, 450) : 0;
  if (d.estado === "llega") return r.etapa === "volver" ? progreso(r, d, 600) : r.etapa === "quieto" ? 1 : 0;
  return 1;
}

/** Cuánto se ve lo animado que no depende de los íconos (partículas, estrellas) en (x, y). */
export function factorZona(r, x, y) {
  if (r.etapa !== "salir" && r.etapa !== "crecer" && r.etapa !== "volver") return 1;
  const z = enZona(r, x, y);
  if (!z) return 1;
  if (r.etapa === "salir") return 1 - r.suave * z;
  if (r.etapa === "crecer") return 1 - z;
  return 1 - (1 - r.suave) * z;
}

/**
 * Siembra decoraciones al azar dentro de `region` (rects), con la misma densidad en el lienzo entero
 * que en una zona: un intento cada `paso`² px². `crear(x, y, azar)` devuelve {x, y, rad, ...} o null.
 * Con `soloDentro`, cada una tiene que caer entera en una zona; ninguna se pisa con `otras`.
 */
export function sembrar({ region, azar, paso, crear, otras = [], separacion = 0, soloDentro = false, tope = 600 }) {
  const areas = region.map((z) => Math.max(0, z.w) * Math.max(0, z.h));
  const total = areas.reduce((a, b) => a + b, 0);
  const lista = [];
  if (total <= 0) return lista;
  const intentos = Math.min(tope * 8, Math.round(total / (paso * paso)));
  for (let i = 0; i < intentos && lista.length < tope; i++) {
    let u = azar.sig() * total, k = 0;
    while (k < areas.length - 1 && u > areas[k]) u -= areas[k++];
    const z = region[k];
    const d = crear(z.x + azar.sig() * z.w, z.y + azar.sig() * z.h, azar);
    if (!d || (soloDentro && !dentroZona(region, d))) continue;
    const pisa = (o) => (o.x - d.x) ** 2 + (o.y - d.y) ** 2 < (o.rad + d.rad + separacion) ** 2;
    if (otras.some(pisa) || lista.some(pisa)) continue;
    lista.push(d);
  }
  return lista;
}

/**
 * Máscara suave de las zonas en `capa` (más chica que el lienzo): blanca adentro, transparente afuera,
 * con un borde difuso de `borde` px hacia adentro. Donde una zona toca el borde del lienzo, no se difumina.
 */
export function mascaraZonas(capa, zonas, ancho, alto, borde) {
  const c = capa.ctx, f = capa.canvas.width / ancho, m = borde / 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, capa.canvas.width, capa.canvas.height);
  c.filter = `blur(${Math.max(0.5, (borde * f) / 4)}px)`;
  c.fillStyle = "#fff";
  for (const z of zonas) {
    const x0 = z.x <= 1 ? -borde * 2 : z.x + m, y0 = z.y <= 1 ? -borde * 2 : z.y + m;
    const x1 = z.x + z.w >= ancho - 1 ? ancho + borde * 2 : z.x + z.w - m, y1 = z.y + z.h >= alto - 1 ? alto + borde * 2 : z.y + z.h - m;
    if (x1 > x0 && y1 > y0) c.fillRect(x0 * f, y0 * f, (x1 - x0) * f, (y1 - y0) * f);
  }
  c.filter = "none";
}

/**
 * Deja en `capa` solo lo de adentro de la máscara (con `afuera`, lo de afuera). `caja` (px del lienzo,
 * que mide `ancho`) limita el trabajo: lo de afuera de la caja no se toca.
 */
export function enmascarar(capa, mascara, { afuera = false, caja = null, ancho = 0 } = {}) {
  const c = capa.ctx, f = capa.canvas.width / mascara.canvas.width;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (caja && ancho) { const k = capa.canvas.width / ancho; c.beginPath(); c.rect(caja.x * k - 2, caja.y * k - 2, caja.w * k + 4, caja.h * k + 4); c.clip(); }
  c.globalCompositeOperation = afuera ? "destination-out" : "destination-in";
  c.drawImage(mascara.canvas, 0, 0, mascara.canvas.width * f, mascara.canvas.height * f);
  c.restore();
}

/** Recorta a las zonas (`afuera` = lo de afuera de ellas). Usar entre save() y restore(). */
export function recortarZonas(c, zonas, ancho, alto, afuera) {
  const p = new Path2D();
  if (afuera) p.rect(0, 0, ancho, alto);
  for (const z of zonas) p.rect(z.x, z.y, z.w, z.h);
  c.clip(p, "evenodd");
}

/** Hash estable 0..1 de un número o texto. */
export function hash01(v) {
  let h = 2166136261;
  const s = String(v);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
