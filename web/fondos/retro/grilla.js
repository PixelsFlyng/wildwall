// Retro: la grilla de píxeles. Una celda de P px es tierra si el campo en su centro es negativo, y también toda
// celda que toca el rect de calma de un ícono que ya tiene su isla: el escalonado nunca deja afuera un píxel de la
// calma. La orilla lleva pasto arriba, tierra a los costados y un borde oscuro abajo; dentro de la calma la celda
// queda del color liso de la isla. Paleta: [cielo alto, cielo bajo, isla, pasto, acento].
import { muestrear, pesoNucleo, factorCalma, puntoEn, crearRuido } from "../_sdk/wildwall.js";
import { aclarar, oscurecer, mezclar } from "../../comun/color.js";

export const tamPixel = (e, v) => Math.max(2, Math.round(v.pixel * e.px));

/** Hash entero rápido de una celda, 0..1. */
export function hashCelda(i, j, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const cacheColores = new Map();
/** Colores derivados de la paleta (cacheados por paleta). */
export function coloresRetro(pal) {
  const clave = pal.join();
  let c = cacheColores.get(clave);
  if (!c) {
    if (cacheColores.size > 16) cacheColores.clear();
    const nube = aclarar(pal[0], 0.5);
    c = {
      isla: pal[2], pasto: pal[3], pastoLuz: aclarar(pal[3], 0.4), pastoSombra: oscurecer(pal[3], 0.3), brillo: aclarar(pal[3], 0.75),
      tierra: mezclar(pal[2], pal[4], 0.28), tierraLuz: aclarar(mezclar(pal[2], pal[4], 0.28), 0.18), tierraOscura: mezclar(pal[2], pal[4], 0.1), fondo: oscurecer(pal[2], 0.3), sombra: oscurecer(pal[1], 0.45),
      rejilla: aclarar(pal[0], 0.7), nube, cieloAlto: mezclar(pal[1], pal[0], 0.45), cieloBajo: aclarar(pal[0], 0.15), nubeSombra: mezclar(nube, pal[0], 0.4),
      acento: pal[4], acentoLuz: aclarar(pal[4], 0.5), acentoSombra: oscurecer(pal[4], 0.35),
      chispas: [pal[3], pal[4], aclarar(pal[0], 0.6), aclarar(pal[3], 0.7), aclarar(pal[4], 0.3)],
    };
    cacheColores.set(clave, c);
  }
  return c;
}

let ruidoOrilla = null, semillaOrilla = null;
const escFranja = 1 / 2.5; // ondas de la franja alrededor de la calma, de unas 2,5 celdas

/**
 * Grilla de tierra sobre `caja` (o el lienzo entero), con 2 celdas de más por lado para mirar los vecinos.
 * El umbral de cada celda se corre hasta ±1,4 celdas con un ruido de ondas de unas 2,5 celdas, más un salto
 * propio de cada celda de ±0,6: con píxeles grandes, la orilla escalonada sube y baja de a una celda y no corre
 * derecha junto a una columna de íconos. A 2 celdas o menos de un rect de calma solo se corre hacia afuera, y al
 * menos 0,75 celdas (toda celda que toca tierra del campo es tierra): si achicara la isla llegaría al rect, que es
 * tierra a la fuerza, y la orilla correría derecha por su borde. Además, alrededor de cada rect con isla, una
 * franja de 0,5 a 5 celdas de ancho según un ruido de ondas de 2,5 celdas y un salto por celda: con la isla al
 * 100 % el campo pasa del rect menos de 2 celdas y la plataforma era el rect con borde de píxeles (P3).
 */
export function armarGrilla(e, campo, P, caja = null) {
  const x0 = caja ? caja.x : 0, y0 = caja ? caja.y : 0;
  const x1 = caja ? caja.x + caja.w : e.ancho, y1 = caja ? caja.y + caja.h : e.alto;
  const i0 = Math.floor(x0 / P) - 2, j0 = Math.floor(y0 / P) - 2;
  const cols = Math.ceil(x1 / P) + 2 - i0, filas = Math.ceil(y1 / P) + 2 - j0;
  const t = new Uint8Array(cols * filas), calma = new Uint8Array(cols * filas), cerca = new Uint8Array(cols * filas);
  if (semillaOrilla !== e.semilla) { ruidoOrilla = crearRuido((e.semilla | 0) + 31); semillaOrilla = e.semilla; }
  const esc = 1 / (2.5 * P), amp = 1.4 * P;
  const rects = (e.calma ?? []).map((r) => [Math.floor(r.x / P), Math.ceil((r.x + r.w) / P) - 1, Math.floor(r.y / P), Math.ceil((r.y + r.h) / P) - 1]);
  for (const [A, B, C, D] of rects)
    for (let J = Math.max(C - 2, j0); J <= Math.min(D + 2, j0 + filas - 1); J++)
      for (let I = Math.max(A - 2, i0); I <= Math.min(B + 2, i0 + cols - 1); I++) cerca[(J - j0) * cols + (I - i0)] = 1;
  if (campo)
    for (let j = 0, k = 0; j < filas; j++)
      for (let i = 0; i < cols; i++, k++) {
        const x = (i0 + i + 0.5) * P, y = (j0 + j + 0.5) * P, d = muestrear(campo, x, y);
        const u = amp * ruidoOrilla.r2(x * esc, y * esc) + 1.2 * P * (hashCelda(i0 + i, j0 + j, e.semilla) - 0.5);
        t[k] = d < (cerca[k] ? Math.max(0.75 * P, u) : u) ? 1 : 0;
      }
  for (const [A, B, C, D] of rects) {
    // celdas del lienzo que tocan el rect, y un aro de una celda alrededor
    for (let J = Math.max(C - 1, j0); J <= Math.min(D + 1, j0 + filas - 1); J++)
      for (let I = Math.max(A - 1, i0); I <= Math.min(B + 1, i0 + cols - 1); I++) {
        const k = (J - j0) * cols + (I - i0), aro = I < A || I > B || J < C || J > D;
        if (!aro) calma[k] = 1;
        // tierra a la fuerza: el rect, y la mitad de las celdas del aro al azar, para que si la costa llega a la
        // calma no corra derecha por el borde del rect. Solo con la costa a menos de 2 celdas: el ícono que
        // llega en un reacomodo gana su rect de a poco, con la isla que crece (de golpe saltaría un cuadrado)
        if (campo && (!aro || hashCelda(I, J, e.semilla + 7) < 0.5) && muestrear(campo, (I + 0.5) * P, (J + 0.5) * P) < 2 * P) t[k] = 1;
      }
  }
  if (campo)
    for (const r of e.calma ?? []) {
      // la franja: tierra si la celda está a menos de 0,5..5 celdas del rect y el campo en el punto del rect más
      // cercano ya es casi tierra (como el rect: crece de a poco con la isla en un reacomodo)
      const x1 = r.x + r.w, y1 = r.y + r.h;
      const I0 = Math.max(Math.floor(r.x / P) - 5, i0), I1 = Math.min(Math.ceil(x1 / P) + 4, i0 + cols - 1);
      const J0 = Math.max(Math.floor(r.y / P) - 5, j0), J1 = Math.min(Math.ceil(y1 / P) + 4, j0 + filas - 1);
      for (let J = J0; J <= J1; J++)
        for (let I = I0; I <= I1; I++) {
          const k = (J - j0) * cols + (I - i0);
          if (t[k]) continue;
          const x = (I + 0.5) * P, y = (J + 0.5) * P;
          const qx = Math.min(Math.max(x, r.x), x1), qy = Math.min(Math.max(y, r.y), y1);
          const n = 0.5 + 0.5 * ruidoOrilla.r2(x * escFranja / P + 17, y * escFranja / P + 5) + 0.4 * (hashCelda(I, J, e.semilla + 3) - 0.5);
          if (Math.hypot(x - qx, y - qy) < (0.5 + 4.5 * n) * P && muestrear(campo, qx, qy) < 2 * P) t[k] = 1;
        }
    }
  return { i0, j0, cols, filas, P, t, calma };
}

/** ¿La celda (índices del lienzo) es tierra? Afuera de la grilla, no. */
export function esTierra(g, i, j) {
  const a = i - g.i0, b = j - g.j0;
  return a >= 0 && b >= 0 && a < g.cols && b < g.filas && g.t[b * g.cols + a] === 1;
}
export function enCalma(g, i, j) {
  const a = i - g.i0, b = j - g.j0;
  return a >= 0 && b >= 0 && a < g.cols && b < g.filas && g.calma[b * g.cols + a] === 1;
}

/** Rango de celdas interiores de la grilla que caen en `caja` (o todas). */
function rango(g, caja) {
  let a = 1, b = g.cols - 2, c = 1, d = g.filas - 2;
  if (caja) {
    a = Math.max(a, Math.floor(caja.x / g.P) - g.i0); b = Math.min(b, Math.ceil((caja.x + caja.w) / g.P) - g.i0);
    c = Math.max(c, Math.floor(caja.y / g.P) - g.j0); d = Math.min(d, Math.ceil((caja.y + caja.h) / g.P) - g.j0);
  }
  return { a, b, c, d };
}

/** Cielo en bandas de píxel (más claro abajo, así las plataformas se recortan) con un damero entre banda y banda, y la rejilla tenue. */
export function pintarCielo(c, e, P, col, caja) {
  const nb = 6, x0 = caja ? caja.x : 0, x1 = caja ? caja.x + caja.w : e.ancho;
  const y0 = caja ? caja.y : 0, y1 = caja ? caja.y + caja.h : e.alto;
  const lim = (k) => (k >= nb ? e.alto : Math.round((k * e.alto) / nb / P) * P);
  const ia = Math.floor(x0 / P), ib = Math.ceil(x1 / P);
  for (let k = 0; k < nb; k++) {
    const a = lim(k), b = lim(k + 1);
    if (b <= y0 || a >= y1) continue;
    c.fillStyle = mezclar(col.cieloAlto, col.cieloBajo, k / (nb - 1));
    c.fillRect(x0, a, x1 - x0, b - a);
    if (k === nb - 1) continue;
    // tramado hacia la banda siguiente: una fila de damero y otra rala arriba
    c.fillStyle = mezclar(col.cieloAlto, col.cieloBajo, (k + 1) / (nb - 1));
    const jf = Math.round(b / P) - 1;
    c.beginPath();
    for (let i = ia; i < ib; i++) {
      if (((i + jf) & 1) === 0) c.rect(i * P, jf * P, P, P);
      if (((i + jf) & 3) === 0) c.rect(i * P, (jf - 1) * P, P, P);
    }
    c.fill();
  }
  c.strokeStyle = col.rejilla;
  c.globalAlpha = 0.06;
  c.lineWidth = 1;
  c.beginPath();
  for (let i = ia; i <= ib; i++) { c.moveTo(i * P + 0.5, y0); c.lineTo(i * P + 0.5, y1); }
  for (let j = Math.floor(y0 / P); j * P <= y1; j++) { c.moveTo(x0, j * P + 0.5); c.lineTo(x1, j * P + 0.5); }
  c.stroke();
  c.globalAlpha = 1;
}

/**
 * Las plataformas: sombra abajo, tierra lisa del color de la isla y la orilla escalonada. `simple` (mientras
 * crecen): solo la tierra lisa, así cada celda que cambia de agua a tierra cambia poco y no se ve a saltos.
 */
export function pintarIslas(c, e, g, col, semilla, caja, simple = false) {
  const { i0, j0, cols, P, t, calma } = g, { a, b, c: ja, d: jb } = rango(g, caja);
  const T = (i, j) => t[j * cols + i] === 1, C = (i, j) => calma[j * cols + i] === 1;
  const X = (i) => (i0 + i) * P, Y = (j) => (j0 + j) * P;

  const sombra = new Path2D(), contorno = new Path2D(), tierra = new Path2D();
  for (let j = ja; j <= jb; j++) {
    let desde = -1;
    for (let i = a; i <= b + 1; i++) {
      const si = i <= b && T(i, j);
      if (si && desde < 0) desde = i;
      if (!si && desde >= 0) { tierra.rect(X(desde), Y(j), (i - desde) * P, P); desde = -1; }
      if (i > b || si) continue;
      if (T(i, j - 1)) sombra.rect(X(i), Y(j), P, P);
      else if (T(i - 1, j) || T(i + 1, j) || T(i, j + 1)) contorno.rect(X(i), Y(j), P, P);
    }
  }
  c.fillStyle = col.isla;
  c.fill(tierra);
  if (simple) return;
  c.fillStyle = col.sombra;
  c.globalAlpha = 0.4;
  c.fill(sombra);
  c.globalAlpha = 0.22;
  c.fill(contorno);
  c.globalAlpha = 1;

  // la tierra de los costados va en ladrillos de tres tonos, como en los juegos de píxeles
  const pasto = new Path2D(), luz = new Path2D(), costado = new Path2D(), claro = new Path2D(), oscuro = new Path2D();
  const fondo = new Path2D(), gota = new Path2D(), mota = new Path2D();
  const media = Math.max(1, Math.round(P / 2)), cuarto = Math.max(1, Math.round(P / 4));
  for (let j = ja; j <= jb; j++)
    for (let i = a; i <= b; i++) {
      if (!T(i, j) || C(i, j)) continue;
      const x = X(i), y = Y(j);
      if (!T(i, j - 1)) { pasto.rect(x, y, P, P); luz.rect(x, y, P, cuarto); continue; }
      const h = hashCelda(i0 + i, j0 + j, semilla);
      if (!T(i - 1, j) || !T(i + 1, j)) { (h < 0.3 ? oscuro : h < 0.55 ? claro : costado).rect(x, y, P, P); continue; }
      if (!T(i, j + 1)) { (h < 0.35 ? oscuro : fondo).rect(x, y, P, P); continue; }
      if (j > 1 && !T(i, j - 2) && !C(i, j - 1)) {
        // debajo del pasto: una banda de tierra, a veces con el pasto que cuelga
        if (h < 0.4) gota.rect(x, y, P, media); else costado.rect(x, y, P, media);
      } else if (h < 0.05) {
        const cx = x + P / 2, cy = y + P / 2;
        if (factorCalma(e, cx, cy) >= 1 && pesoNucleo(e, cx, cy) < 0.02) mota.rect(x + cuarto, y + cuarto, media, media);
      }
    }
  c.fillStyle = col.tierra; c.fill(costado); c.fill(mota);
  c.fillStyle = col.tierraLuz; c.fill(claro);
  c.fillStyle = col.tierraOscura; c.fill(oscuro);
  c.fillStyle = col.fondo; c.fill(fondo);
  c.fillStyle = col.pasto; c.fill(pasto); c.fill(gota);
  c.fillStyle = col.pastoLuz; c.fill(luz);
}

/** Las celdas de pasto (arriba de una plataforma), fuera de la calma: lo que late con el sonido. */
export function topesDe(e, g) {
  const p = new Path2D(), media = Math.max(1, Math.round(g.P / 2));
  for (let j = 1; j < g.filas - 1; j++)
    for (let i = 1; i < g.cols - 1; i++) {
      const k = j * g.cols + i;
      if (g.t[k] !== 1 || g.t[k - g.cols] === 1 || g.calma[k] === 1) continue;
      const x = (g.i0 + i) * g.P, y = (g.j0 + j) * g.P;
      if (factorCalma(e, x + g.P / 2, y + g.P / 2) >= 1) p.rect(x, y, g.P, media);
    }
  return p;
}

const cascadas = new WeakMap(); // costa → {P, celdas: [x, y, s, ...]}

/**
 * Las celdas de la orilla escalonada a lo largo de una costa (estable), con su largo `s` sobre ella: la cascada
 * sale del largo y del tiempo, así fuera de las zonas de un reacomodo no se reinicia. Sin las de la calma.
 */
export function celdasDeCosta(e, costa, g) {
  const previa = cascadas.get(costa);
  if (previa && previa.P === g.P) return previa.celdas;
  const P = g.P, lista = [];
  let ultima = null;
  for (let s = 0; s < costa.largo; s += P / 2) {
    // la celda de la orilla escalonada: la última de tierra yendo hacia el agua (la grilla puede pasar la costa)
    const p = puntoEn(costa, s);
    let x = p.x - p.nx * P, y = p.y - p.ny * P, i = -1, j = -1;
    for (let k = 0; k < 7; k++, x += p.nx * P, y += p.ny * P) {
      const a = Math.floor(x / P), b = Math.floor(y / P);
      if (esTierra(g, a, b)) { i = a; j = b; } else if (i >= 0) break;
    }
    if (i < 0) continue;
    const id = `${i},${j}`;
    if (id === ultima || enCalma(g, i, j) || factorCalma(e, (i + 0.5) * P, (j + 0.5) * P) < 1) continue;
    ultima = id;
    lista.push(i * P, j * P, s);
  }
  const celdas = Float32Array.from(lista);
  cascadas.set(costa, { P, celdas });
  return celdas;
}

const fract = (x) => x - Math.floor(x);

/** El borde: los píxeles de la orilla se encienden en cascada, a saltos de 4 por segundo. */
export function pintarCascada(c, e, g, col, t, mov, alfa) {
  const P = g.P, paso = Math.floor(t * 4) / 4, per = 14 - 8 * mov, lam = (2 + 3 * mov) * P * per;
  const cabeza = new Path2D(), estela = new Path2D();
  for (const costa of e.costas) {
    const k = celdasDeCosta(e, costa, g);
    for (let n = 0; n < k.length; n += 3) {
      const f = fract(paso / per - k[n + 2] / lam);
      if (f < 0.04) cabeza.rect(k[n], k[n + 1], P, P);
      else if (f < 0.16) estela.rect(k[n], k[n + 1], P, P);
    }
  }
  c.globalAlpha = alfa * (0.5 + 0.5 * mov);
  c.fillStyle = col.pastoLuz; c.fill(estela);
  c.fillStyle = col.brillo; c.fill(cabeza);
}

/**
 * Puntos del cielo en una red de `paso` px (con su hash): estrellas y destellos. Salen de la posición, no de un
 * azar en orden, así un reacomodo no mueve los de afuera de las zonas.
 */
export function puntosCielo(e, P, paso, densidad, semilla) {
  const lista = [], u = Math.max(1, Math.round(P / 4));
  if (!e.campo || densidad <= 0) return Float32Array.from(lista);
  for (let y = 0; y < e.alto; y += paso)
    for (let x = 0; x < e.ancho; x += paso) {
      const a = x / paso, b = y / paso, h = hashCelda(a, b, semilla);
      if (h > densidad) continue;
      const px = Math.round((x + hashCelda(b, a, semilla + 1) * paso) / u) * u;
      const py = Math.round((y + hashCelda(a + 7, b, semilla + 2) * paso) / u) * u;
      if (muestrear(e.campo, px, py) < 2.5 * P || factorCalma(e, px, py) < 1) continue;
      lista.push(px, py, h / densidad);
    }
  return Float32Array.from(lista);
}
