// Medición del borde animado en la demo (W5): cuánto se mueve la franja de la costa con y sin movimiento,
// y cuánto cuesta cada cuadro con y sin él (contra su propia línea de base). Solo la importa demo.js.
const UMBRAL = Object.freeze({ mov: 0.8, calma: 4, cuadro: 3 });
const FRANJA_CSS = 8, ASENTAR_MS = 500, TANDA_MS = 1500, CALENTAR_MS = 1000;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const red = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

function lumas(e) {
  const d = e.ctx.getImageData(0, 0, e.ancho, e.alto).data, s = new Float32Array(e.ancho * e.alto);
  for (let p = 0; p < s.length; p++) s[p] = 0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2];
  return s;
}

function difMedia(a, b, mascara) {
  let s = 0, n = 0;
  for (let p = 0; p < a.length; p++) if (mascara[p]) { s += Math.abs(a[p] - b[p]); n++; }
  return n ? s / n : 0;
}

/** Máscaras de la franja de ±8 px CSS alrededor de `e.costas` (sin los rects de calma) y de los rects de calma. */
function mascaras(e) {
  const capa = document.createElement("canvas");
  capa.width = e.ancho; capa.height = e.alto;
  const c = capa.getContext("2d", { willReadFrequently: true });
  c.strokeStyle = "#fff"; c.lineWidth = 2 * FRANJA_CSS * e.px; c.lineJoin = "round";
  for (const k of e.costas) c.stroke(k.camino);
  const d = c.getImageData(0, 0, e.ancho, e.alto).data;
  const franja = new Uint8Array(e.ancho * e.alto), calma = new Uint8Array(e.ancho * e.alto);
  for (let p = 0; p < franja.length; p++) franja[p] = d[p * 4 + 3] > 127 ? 1 : 0;
  for (const r of e.calma) {
    const x0 = Math.max(0, Math.ceil(r.x)), x1 = Math.min(e.ancho, Math.floor(r.x + r.w));
    const y0 = Math.max(0, Math.ceil(r.y)), y1 = Math.min(e.alto, Math.floor(r.y + r.h));
    for (let y = y0; y < y1; y++) { calma.fill(1, y * e.ancho + x0, y * e.ancho + x1); franja.fill(0, y * e.ancho + x0, y * e.ancho + x1); }
  }
  return { franja, calma };
}

async function unSegundo(e, m) {
  const a = lumas(e);
  await esperar(1000);
  const b = lumas(e);
  return { franja: difMedia(a, b, m.franja), calma: difMedia(a, b, m.calma) };
}

/** {conMov, sinMov, calma, ok}: con el borde por defecto y con 0, diferencia media de luma entre dos cuadros a 1 s. */
export async function medirBorde(e, ponerBorde, defecto) {
  const m = mascaras(e);
  ponerBorde(defecto);
  await esperar(ASENTAR_MS);
  const con = await unSegundo(e, m);
  ponerBorde(0);
  await esperar(ASENTAR_MS);
  const sin = await unSegundo(e, m);
  ponerBorde(defecto);
  const res = { conMov: red(con.franja), sinMov: red(sin.franja), calma: red(Math.max(con.calma, sin.calma)) };
  res.ok = con.franja - sin.franja >= UMBRAL.mov && con.calma <= UMBRAL.calma && sin.calma <= UMBRAL.calma;
  return res;
}

/** Los ms de `cuadro` (los informa el SDK por los oyentes de la demo) durante `ms`. */
function tomar(oyentes, ms) {
  return new Promise((listo) => {
    const lista = [], o = { cuadro: (_ts, dur) => { if (Number.isFinite(dur)) lista.push(dur); } };
    oyentes.add(o);
    setTimeout(() => { oyentes.delete(o); listo(lista); }, ms);
  });
}

const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

/** {conMs, sinMs, ok}: ms medios por cuadro con el borde por defecto y con 0, en tandas alternadas de 1,5 s (3 s cada uno). */
export async function medirCuadro(e, oyentes, ponerBorde, defecto) {
  const con = [], sin = [];
  ponerBorde(defecto);
  await esperar(CALENTAR_MS);
  for (let i = 0; i < 2; i++) {
    ponerBorde(defecto);
    con.push(...(await tomar(oyentes, TANDA_MS)));
    ponerBorde(0);
    sin.push(...(await tomar(oyentes, TANDA_MS)));
  }
  ponerBorde(defecto);
  const res = { conMs: red(media(con)), sinMs: red(media(sin)), cuadros: con.length + sin.length };
  res.ok = con.length > 0 && sin.length > 0 && media(con) - media(sin) <= UMBRAL.cuadro;
  return res;
}
