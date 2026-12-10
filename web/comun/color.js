// Utilidades de color sobre hex "#rrggbb" (también contraste WCAG para la zona calma). Sin dependencias.

const HEX = /^#[0-9a-fA-F]{6}$/;
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

export const esHex = (s) => typeof s === "string" && HEX.test(s);

/** "#rrggbb" → [r, g, b] (0..255). */
export function aRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [r, g, b] → "#rrggbb" (se redondea y acota). */
export function aHex([r, g, b]) {
  const c = (v) => Math.round(acotar(v, 0, 255)).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Mezcla lineal de a hacia b: t=0 es a, t=1 es b. */
export function mezclar(a, b, t) {
  const x = aRgb(a), y = aRgb(b);
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** "rgba(r, g, b, a)" listo para el canvas. */
export function conAlfa(hex, a) {
  const [r, g, b] = aRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${acotar(a, 0, 1)})`;
}

/** "#rrggbb" → [h (0..360), s (0..1), l (0..1)]. */
export function aHsl(hex) {
  const [r, g, b] = aRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

/** h (grados, cualquier valor), s y l (0..1) → "#rrggbb". */
export function deHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = acotar(s, 0, 1);
  l = acotar(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return aHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

/** Luminancia relativa WCAG (0 negro, 1 blanco). */
export function luminancia(hex) {
  const [r, g, b] = aRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre dos colores (1 a 21). */
export function contraste(a, b) {
  const la = luminancia(a), lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** El mismo color, oscurecido en luminosidad lo justo para que el blanco contraste `minimo` o más. */
export function colorCalma(hex, minimo = 3.2) {
  if (!esHex(hex)) return "#000000";
  const tope = Math.min(Number.isFinite(minimo) ? minimo : 3.2, 21);
  const base = hex.toLowerCase();
  if (contraste(base, "#ffffff") >= tope) return base;
  const [h, s, l] = aHsl(base);
  let cumple = 0, noCumple = l;
  for (let i = 0; i < 20; i++) {
    const m = (cumple + noCumple) / 2;
    if (contraste(deHsl(h, s, m), "#ffffff") >= tope) cumple = m; else noCumple = m;
  }
  let c = deHsl(h, s, cumple);
  while (contraste(c, "#ffffff") < tope && cumple > 0) { cumple = Math.max(0, cumple - 0.005); c = deHsl(h, s, cumple); }
  return c;
}

/** Mezcla con blanco (k de 0 a 1). */
export const aclarar = (hex, k) => mezclar(hex, "#ffffff", k);
/** Mezcla con negro (k de 0 a 1). */
export const oscurecer = (hex, k) => mezclar(hex, "#000000", k);

const NOCHE = "#0a0c24";

/** Versión nocturna de una paleta de 5: más oscura y levemente azulada. */
export function paletaNocturna(paleta) {
  return paleta.map((c, i) => mezclar(c, NOCHE, i === 0 ? 0.7 : 0.5));
}

// Luminosidades por rol [fondo, tierra, borde, acento, detalle]: el fondo es el más oscuro (o el más claro si la base es clara).
const L_OSCURA = [0.12, 0.3, 0.5, 0.55, 0.72];
const L_CLARA = [0.93, 0.8, 0.4, 0.5, 0.35];

/**
 * Paleta de 5 colores [fondo, tierra, borde, acento, detalle] a partir de una base.
 * tipo: complementario | analogo | triada | monocromo.
 */
export function esquema(baseHex, tipo) {
  const [h, s0, l0] = aHsl(baseHex);
  const clara = l0 > 0.7;
  const ls = clara ? L_CLARA : L_OSCURA;
  const s = acotar(s0, 0.45, 0.9);
  if (tipo === "monocromo") {
    const orden = clara ? [0.93, 0.8, 0.62, 0.45, 0.3] : [0.1, 0.25, 0.45, 0.65, 0.85];
    return orden.map((l, i) => deHsl(h, i === 0 ? s * 0.6 : s, l));
  }
  const matices = tipo === "complementario" ? [h, h + 180]
    : tipo === "analogo" ? [h - 30, h, h + 30]
    : [h, h + 120, h + 240]; // triada (y cualquier valor desconocido)
  const n = matices.length;
  return [
    deHsl(matices[0], s * 0.6, ls[0]),
    deHsl(matices[1 % n], s, ls[1]),
    deHsl(matices[2 % n], s, ls[2]),
    deHsl(h, Math.max(s, 0.7), ls[3]),
    deHsl(matices[n - 1], s, ls[4]),
  ];
}
