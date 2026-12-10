// Movimiento de la capa `borde` (v3): olas, luz, ondulado y escalones.
// Todo sale de `t` (el reloj del SDK) y de la posición sobre la costa, nunca del índice de un punto ni de cuándo se armó:
// un reacomodo fuera de las zonas no reinicia nada. Con movimiento 0 no se dibuja nada animado.
import { crearRuido, muestrear, factorCalma } from "../_sdk/wildwall.js";
import { aclarar } from "../../comun/color.js";

const TAU = Math.PI * 2;
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

/** Movimiento efectivo 0..1: el valor de la capa por lo que permite el SDK (reduce-motion y ahorro lo dejan en 0). */
export const movimientoDe = (e, capa) => acotar((capa.movimiento ?? 0) / 100, 0, 1) * (e.movPermitido ?? 1);

/** Segundos de un ciclo: 6 a 14 s, más corto con más velocidad. */
export const periodoDe = (capa) => acotar(10 / Math.max(capa.velocidad ?? 1, 0.1), 6, 14);

export const crearRuidoBorde = (e) => crearRuido(e.semilla + 991);

/** Lo fijo de un anillo (puntos [x0,y0,...] en px de canvas): normales hacia afuera, factor de calma y largo acumulado. */
export function prepararAnillo(e, p, campo) {
  const n = p.length / 2, px = e.px, nx = new Float32Array(n), ny = new Float32Array(n), fc = new Float32Array(n), acum = new Float32Array(n);
  const hayCalma = (e.calma?.length ?? 0) > 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + n - 1) % n) * 2, b = ((i + 1) % n) * 2;
    let tx = p[b] - p[a], ty = p[b + 1] - p[a + 1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    let ax = ty, ay = -tx;
    const x = p[i * 2], y = p[i * 2 + 1];
    if (campo && muestrear(campo, x + ax * 3 * px, y + ay * 3 * px) < muestrear(campo, x - ax * 3 * px, y - ay * 3 * px)) { ax = -ax; ay = -ay; }
    nx[i] = ax; ny[i] = ay;
    // el borde animado nunca entra en el rect de calma: se apaga de a poco al acercarse
    fc[i] = hayCalma ? factorCalma(e, x, y) : 1;
    if (i) acum[i] = acum[i - 1] + Math.hypot(x - p[i * 2 - 2], y - p[i * 2 - 1]);
  }
  const largo = acum[n - 1] + Math.hypot(p[0] - p[n * 2 - 2], p[1] - p[n * 2 - 1]);
  return { p, n, nx, ny, fc, acum, largo };
}

/** El anillo corrido según el estilo: Path2D nuevo para este cuadro. `k` = número de anillo (desfasa las olas). */
export function caminoMovido(a, estilo, t, mov, px, periodo, k, ruido) {
  const { p, n, nx, ny, fc } = a, path = new Path2D(), amp = 6 * px * mov, fase = TAU * t / periodo;
  const g = 4 * px, paso = Math.floor(t * 4), ox = (paso % 4) * px, oy = ((paso * 3) % 4) * px;
  for (let i = 0; i < n; i++) {
    const x = p[i * 2], y = p[i * 2 + 1];
    let px2 = x, py2 = y;
    if (estilo === "olas") {
      const d = amp * fc[i] * (0.5 + 0.5 * Math.sin(fase - k * 0.9 - (x * 0.004 + y * 0.003) / px));
      px2 += nx[i] * d; py2 += ny[i] * d;
    } else if (estilo === "ondulado") {
      const d = amp * fc[i] * ruido.r2(x / px * 0.02 + 2 * t / periodo, y / px * 0.02 + k * 3.7);
      px2 += nx[i] * d; py2 += ny[i] * d;
    } else if (estilo === "escalones") {
      const m = mov * fc[i];
      px2 += (Math.round((x + ox) / g) * g - ox - x) * m;
      py2 += (Math.round((y + oy) / g) * g - oy - y) * m;
    }
    if (i) path.lineTo(px2, py2); else path.moveTo(px2, py2);
  }
  path.closePath();
  return path;
}

/** Un tramo brillante de ~15 % del largo que recorre cada anillo; el principio depende del tiempo y del largo del anillo. */
export function pintarLuz(c, a, t, periodo, k, color, ancho, alfa, px) {
  if (a.largo < 8 * px) return;
  const { p, n, acum, fc } = a, tramo = a.largo * 0.15;
  const s0 = (((t / periodo + k * 0.31) % 1) + 1) % 1 * a.largo;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (acum[m] < s0) lo = m + 1; else hi = m; }
  const i = lo;
  const path = new Path2D();
  let recorrido = 0, prev = -1;
  for (let j = 0; j < n && recorrido < tramo; j++) {
    const q = (i + j) % n;
    if (fc[q] === 0) { prev = -1; continue; }
    const x = p[q * 2], y = p[q * 2 + 1];
    if (prev < 0) path.moveTo(x, y);
    else { path.lineTo(x, y); recorrido += Math.hypot(x - p[prev * 2], y - p[prev * 2 + 1]); }
    prev = q;
  }
  const claro = aclarar(color, 0.55);
  c.save();
  c.lineCap = "round"; c.lineJoin = "round";
  c.strokeStyle = color; c.lineWidth = ancho * 3.4; c.globalAlpha = alfa * 0.16; c.stroke(path);
  c.lineWidth = ancho * 1.9; c.globalAlpha = alfa * 0.45; c.stroke(path);
  c.strokeStyle = claro; c.lineWidth = ancho * 1.1; c.globalAlpha = alfa * 0.95; c.stroke(path);
  c.restore();
}
