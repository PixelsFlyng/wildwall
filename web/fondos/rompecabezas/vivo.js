// Rompecabezas: lo que se mueve. El borde (las lengüetas salen y las muescas se cierran apenas, cada una con su
// fase por posición), la pieza que se levanta cerca del mouse, el latido con el sonido y la pieza que salta y
// encastra en una silueta del tablero con el clic.
import { caminoTierra, faseEn, factorCalma, factorZona, muestrear } from "../_sdk/wildwall.js";
import { caminoPieza, grillaSiluetas, ladosCelda, pintarPieza } from "./piezas.js";
import { aclarar, oscurecer } from "../../comun/color.js";

const TAU = Math.PI * 2;
const parejo = (k) => k * k * (3 - 2 * k);

/** Recorta a lo que no es tierra (el tablero): lo que se dibuja después nunca tapa una pieza. */
function recortarAgua(c, e) {
  const p = new Path2D();
  p.rect(0, 0, e.ancho, e.alto);
  p.addPath(caminoTierra(e));
  c.clip(p, "evenodd");
}

/** La caja del lado de adentro de la línea `linea` (px desde el lado del obstáculo), alrededor del círculo. */
function cajaAdentro(l, margen) {
  const r = l.r + margen, x0 = l.x - r, y0 = l.y - r, x1 = l.x + r, y1 = l.y + r;
  if (l.nx > 0) return [x0, y0, Math.min(x1, l.mx + l.linea) - x0, y1 - y0];
  if (l.nx < 0) { const a = Math.max(x0, l.mx - l.linea); return [a, y0, x1 - a, y1 - y0]; }
  if (l.ny > 0) return [x0, y0, x1 - x0, Math.min(y1, l.my + l.linea) - y0];
  const a = Math.max(y0, l.my - l.linea);
  return [x0, a, x1 - x0, y1 - a];
}

/** El canto de cada pieza se corre hacia afuera y vuelve, con la fase de cada punto (muestras de muestrasOrilla). */
function pintarCantos(c, e, cintas, col, t, amp, per, alfa) {
  c.lineJoin = "round";
  for (const { m, tono } of cintas) {
    const n = m.length / 6;
    if (n < 3) continue;
    const p = new Path2D();
    for (let k = 0; k < n; k++) {
      const o = 6 * k, h = amp * m[o + 4] * (0.5 + 0.5 * Math.sin(TAU * (t / per + m[o + 5])));
      if (k === 0) p.moveTo(m[o] + m[o + 2] * h, m[o + 1] + m[o + 3] * h); else p.lineTo(m[o] + m[o + 2] * h, m[o + 1] + m[o + 3] * h);
    }
    p.closePath();
    c.globalAlpha = alfa;
    c.fillStyle = col.tonos[tono % col.n];
    c.fill(p);
    c.globalAlpha = 0.6 * alfa;
    c.strokeStyle = col.corte;
    c.lineWidth = e.px;
    c.stroke(p);
  }
}

/**
 * El borde: el canto de las piezas se corre apenas, cada lengüeta crece hasta `amp` px y vuelve, y cada muesca se
 * cierra hasta `amp` px y vuelve. Todo afuera de la tierra de ahora (nunca entra a una pieza ni a la celda de un
 * ícono) y con la fase de su posición.
 */
export function pintarBorde(c, e, lista, cintas, col, t, mov, alfa) {
  const amp = (2 + 4 * mov) * e.px, per = 10 - 4 * mov, dx = 1.5 * e.px, dy = 2.5 * e.px;
  recortarAgua(c, e);
  pintarCantos(c, e, cintas, col, t, amp, per, alfa);
  for (const l of lista) {
    const h = amp * (0.5 + 0.5 * Math.sin(TAU * (t / per + faseEn(l.x, l.y, 0, 1)))) * factorCalma(e, l.x, l.y);
    if (h < 0.2) continue;
    const tono = col.tonos[l.tono % col.n];
    if (l.suma) {
      const sombra = new Path2D();
      sombra.arc(l.x + dx, l.y + dy, l.r + h, 0, TAU);
      sombra.arc(l.x + dx, l.y + dy, l.r, 0, TAU, true);
      c.globalAlpha = 0.35 * alfa;
      c.fillStyle = col.sombra;
      c.fill(sombra);
      c.globalAlpha = alfa;
      c.fillStyle = tono;
      c.beginPath(); c.arc(l.x, l.y, l.r + h, 0, TAU); c.fill();
      c.globalAlpha = 0.6 * alfa;
      c.strokeStyle = col.corte;
      c.lineWidth = e.px;
      c.stroke();
      c.globalAlpha = 0.5 * alfa;
      c.strokeStyle = col.luz[l.tono % col.n];
      c.lineWidth = 1.6 * e.px;
      c.beginPath(); c.arc(l.x, l.y, l.r + h - 1.2 * e.px, Math.PI * 1.05, Math.PI * 1.45); c.stroke();
    } else if (l.linea > 0) {
      c.save();
      c.beginPath(); c.rect(...cajaAdentro(l, 2 * e.px)); c.clip();
      const anillo = new Path2D();
      anillo.arc(l.x, l.y, l.r + e.px, 0, TAU);
      anillo.arc(l.x, l.y, Math.max(0, l.r - h), 0, TAU, true);
      c.globalAlpha = alfa;
      c.fillStyle = tono;
      c.fill(anillo);
      c.globalAlpha = 0.6 * alfa;
      c.strokeStyle = col.corte;
      c.lineWidth = e.px;
      c.beginPath(); c.arc(l.x, l.y, Math.max(0, l.r - h), 0, TAU); c.stroke();
      c.restore();
    }
  }
  c.globalAlpha = 1;
}

/** La pieza cercana al mouse se levanta 2 px: asoma su canto claro arriba y la sombra crece abajo. */
export function pintarLevantada(c, e, isla, col, k) {
  if (!isla || k < 0.02) return;
  const t = isla.tono % col.n;
  c.save();
  const fuera = new Path2D();
  fuera.rect(0, 0, e.ancho, e.alto);
  fuera.addPath(isla.camino);
  c.clip(fuera, "evenodd");
  c.globalAlpha = 0.3 * k;
  c.fillStyle = col.sombra;
  c.translate(2 * e.px * k, 4.5 * e.px * k);
  c.fill(isla.camino, "evenodd");
  c.setTransform(1, 0, 0, 1, 0, -2 * e.px * k);
  c.globalAlpha = k;
  c.fillStyle = aclarar(col.tonos[t], 0.12);
  c.fill(isla.camino, "evenodd");
  c.restore();
}

/** Con el sonido, el corte de las piezas se ilumina. */
export function pintarLatido(c, e, col, nivel) {
  if (nivel < 0.02 || !e.costas.length) return;
  c.globalAlpha = Math.min(1, nivel) * 0.55;
  c.strokeStyle = aclarar(col.tablero, 0.7);
  c.lineWidth = 2.5 * e.px;
  c.lineJoin = "round";
  c.stroke(caminoTierra(e));
  c.globalAlpha = 1;
}

// ---- la pieza que salta y encastra ----
const SALTO = 0.7, QUEDA = 3.2, FUNDE = 0.8, MAX_SALTOS = 6;

/** ¿La celda (i, j) de la grilla está libre (la pieza con sus lengüetas cae entera sobre el tablero)? */
function celdaLibre(e, g, i, j) {
  const cx = g.ox + (i + 0.5) * g.G, cy = g.oy + (j + 0.5) * g.G, m = 0.72 * g.G;
  if (cx - m < 0 || cy - m < 0 || cx + m > e.ancho || cy + m > e.alto) return false;
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (muestrear(e.campo, cx + a * m, cy + b * m) < 6 * e.px) return false;
  return true;
}

/** Una pieza sale del punto del clic, salta y encastra en la silueta libre más cercana. */
export function crearSalto(e, saltos, x, y) {
  if (!e.campo || saltos.length >= MAX_SALTOS) return;
  const g = grillaSiluetas(e), i0 = Math.floor((x - g.ox) / g.G), j0 = Math.floor((y - g.oy) / g.G);
  let mejor = null, dist = Infinity;
  for (let j = j0 - 1; j <= j0 + 1; j++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      if (saltos.some((s) => s.i === i && s.j === j) || !celdaLibre(e, g, i, j)) continue;
      const d = Math.hypot(g.ox + (i + 0.5) * g.G - x, g.oy + (j + 0.5) * g.G - y);
      if (d < dist) { dist = d; mejor = [i, j]; }
    }
  if (!mejor) return;
  const [i, j] = mejor;
  saltos.push({ x, y, i, j, cx: g.ox + (i + 0.5) * g.G, cy: g.oy + (j + 0.5) * g.G, ang: (Math.random() - 0.5) * 1.6, u: Math.random(), t: 0 });
}

/** Dibuja y avanza las piezas que saltan; devuelve las que siguen vivas. */
export function pintarSaltos(c, e, saltos, col, carton, dt) {
  const g = grillaSiluetas(e), vivas = [];
  for (const s of saltos) {
    s.t += dt;
    if (s.t > SALTO + QUEDA + FUNDE) continue;
    vivas.push(s);
    const k = parejo(Math.min(1, s.t / SALTO)), cae = Math.min(1, s.t / SALTO);
    const x = s.x + (s.cx - s.x) * k, y = s.y + (s.cy - s.y) * k - Math.sin(Math.PI * cae) * 0.6 * g.G;
    // al encastrar, un aplastón corto
    const golpe = s.t > SALTO && s.t < SALTO + 0.18 ? Math.sin((Math.PI * (s.t - SALTO)) / 0.18) : 0;
    const esc = (0.55 + 0.45 * k) * (1 + 0.05 * golpe), escY = (0.55 + 0.45 * k) * (1 - 0.05 * golpe);
    const fin = s.t > SALTO + QUEDA ? 1 - (s.t - SALTO - QUEDA) / FUNDE : 1;
    const alfa = fin * Math.min(1, s.t * 8) * factorCalma(e, s.cx, s.cy) * factorZona(e.reacomodo, s.cx, s.cy)
      * Math.min(1, Math.max(0, muestrear(e.campo, s.cx, s.cy) / (0.7 * g.G)));
    if (alfa < 0.02) continue;
    const tono = col.sueltas[Math.floor(s.u * col.sueltas.length) % col.sueltas.length];
    c.setTransform(esc, 0, 0, escY, x, y);
    c.rotate(s.ang * (1 - k));
    pintarPieza(c, e, caminoPieza(g.G, ladosCelda(g, s.i, s.j)), tono, aclarar(tono, 0.35), oscurecer(tono, 0.35), col, carton, "nonzero", alfa);
    if (golpe > 0) {
      c.globalAlpha = 0.5 * golpe * alfa;
      c.strokeStyle = aclarar(tono, 0.7);
      c.lineWidth = 2 * e.px;
      c.stroke(caminoPieza(g.G, ladosCelda(g, s.i, s.j)));
    }
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  return vivas;
}
