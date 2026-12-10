// Zona calma (V2 y V3): el rect de cada ícono con su aro, la garantía en el campo y los recortes para dibujar.
import { dentro } from "./geometria.js";
import { crearRuido } from "./azar.js";

/** Aro de calma alrededor de la celda de cada ícono, en px CSS. */
export const CALMA_CSS = 12;
const PENDIENTE = 8; // afuera del rect, el término de calma sube rápido para no tocar la costa lejana

/** Tamaño de isla en px de canvas para el control estándar `isla` (100 a 200 %). */
export function islaPx(e, pct) {
  const p = Number.isFinite(pct) ? Math.min(200, Math.max(100, pct)) : 120;
  return (CALMA_CSS + (p - 100) * 1.6) * (e?.px ?? 1);
}

/** Rects de calma: cada celda agrandada `calma` por lado. */
export function rectsCalma(celdas, calma) {
  return celdas.map((r) => ({ x: r.x - calma, y: r.y - calma, w: r.w + 2 * calma, h: r.h + 2 * calma }));
}

/**
 * Garantía de calma sobre un campo con la costa en el nivel 0: d = min(d, término de calma).
 * El término es negativo en todo el rect de calma y también en los nodos vecinos que usa la
 * interpolación (por eso el margen de una diagonal de celda), así muestrear() da < 0 en cualquier
 * punto del rect, con cualquier ruido. Afuera sube con pendiente alta: no cambia la costa lejana.
 * Con `ruido` ({semilla, escala}, el mismo del campo), la garantía suma un margen orgánico de 0 a
 * min(amplitud, 2·calma) px, al revés del ruido del campo: donde la isla se achica, la garantía crece, y
 * la costa nunca corre por el borde recto del rect (con la isla al 100 % se vería un cuadrado). Lleva una
 * octava más que el campo: a lo largo de un lado de una columna de íconos siempre hay ondas.
 * opciones: {mascara, isla, amplitud, radio, calma, ruido} en px de canvas.
 */
export function aplicarCalma(campo, calmas, { mascara = null, isla = 0, amplitud = 0, radio = 0, calma = CALMA_CSS, ruido = null } = {}) {
  const { cols, filas, celda, d } = campo;
  const s0 = celda * Math.SQRT2 + 0.01, m = s0 + 0.5;
  const margen = ruido && amplitud > 0 ? Math.min(amplitud, 2 * calma) : 0;
  const rz = margen > 0 ? crearRuido(ruido.semilla ?? 0) : null, esc = ruido?.escala ?? 0.01;
  const exceso = Math.max(0, calma * 1.42 + radio * 0.42 + amplitud - isla);
  const ventana = s0 + (m + exceso) / (PENDIENTE - 1) + celda + margen;
  for (const R of calmas) {
    const x1 = R.x + R.w, y1 = R.y + R.h;
    const i0 = Math.max(0, Math.floor((R.x - ventana) / celda)), i1 = Math.min(cols - 1, Math.ceil((x1 + ventana) / celda));
    const j0 = Math.max(0, Math.floor((R.y - ventana) / celda)), j1 = Math.min(filas - 1, Math.ceil((y1 + ventana) / celda));
    for (let j = j0; j <= j1; j++) {
      const y = j * celda;
      for (let i = i0; i <= i1; i++) {
        const idx = j * cols + i;
        if (mascara && mascara[idx] !== 1) continue;
        const x = i * celda;
        let s;
        if (x >= R.x && x <= x1 && y >= R.y && y <= y1) s = -Math.min(x - R.x, x1 - x, y - R.y, y1 - y);
        else {
          const dx = Math.max(R.x - x, 0, x - x1), dy = Math.max(R.y - y, 0, y - y1);
          s = Math.sqrt(dx * dx + dy * dy);
          if (s > ventana) continue;
        }
        if (rz) s -= margen * (0.5 - 0.5 * rz.fbm(x * esc, y * esc, 2));
        const t = s <= s0 ? s - m : s0 - m + PENDIENTE * (s - s0);
        if (t < d[idx]) d[idx] = t;
      }
    }
  }
  return campo;
}

/** ¿El punto (px de canvas) cae en la zona calma de algún ícono? */
export function enCalma(e, x, y, margen = 0) {
  return dentro(e?.calma ?? [], x, y, margen);
}

/**
 * Lo que queda afuera de la unión de los rects, dentro de [0, ancho] × [0, alto], como rects sin superponerse.
 * Barrido por franjas verticales; las franjas vecinas iguales se juntan.
 */
export function rectsFuera(rects, ancho, alto) {
  const xs = new Set([0, ancho]);
  for (const r of rects) {
    xs.add(Math.min(ancho, Math.max(0, r.x)));
    xs.add(Math.min(ancho, Math.max(0, r.x + r.w)));
  }
  const cortes = [...xs].sort((a, b) => a - b);
  const salida = [];
  let abiertos = []; // [{y0, y1, x0}] de la franja anterior
  for (let k = 0; k < cortes.length - 1; k++) {
    const xa = cortes[k], xb = cortes[k + 1];
    if (xb <= xa) continue;
    const tramos = rects
      .filter((r) => r.x <= xa && r.x + r.w >= xb && r.h > 0)
      .map((r) => [Math.max(0, r.y), Math.min(alto, r.y + r.h)])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    const libres = [];
    let y = 0;
    for (const [a, b] of tramos) {
      if (a > y) libres.push([y, a]);
      if (b > y) y = b;
    }
    if (y < alto) libres.push([y, alto]);
    const siguen = [];
    for (const [y0, y1] of libres) {
      const previo = abiertos.find((t) => t.y0 === y0 && t.y1 === y1);
      siguen.push(previo ?? { y0, y1, x0: xa });
    }
    for (const t of abiertos) if (!siguen.includes(t)) salida.push({ x: t.x0, y: t.y0, w: xa - t.x0, h: t.y1 - t.y0 });
    abiertos = siguen;
  }
  for (const t of abiertos) salida.push({ x: t.x0, y: t.y0, w: ancho - t.x0, h: t.y1 - t.y0 });
  return salida;
}

const recortes = new WeakMap(); // e.calma → {ancho, alto, camino}

/** Pone un clip que deja afuera los rects de `e.calma`. Usarlo entre save() y restore(). */
export function recortarCalma(ctx, e) {
  const calma = e.calma ?? [];
  let c = recortes.get(calma);
  if (!c || c.ancho !== e.ancho || c.alto !== e.alto) {
    const camino = new Path2D();
    for (const r of rectsFuera(calma, e.ancho, e.alto)) camino.rect(r.x, r.y, r.w, r.h);
    c = { ancho: e.ancho, alto: e.alto, camino };
    recortes.set(calma, c);
  }
  ctx.clip(c.camino);
}
