// Lo de la carta: dónde van la rosa, los nombres y la escala, y cómo se dibujan (rosa de 32 rumbos,
// líneas de rumbo, marco graduado, escala de leguas y nombres inventados).
// `m` = {e, px, libre(x, y)}: libre es la distancia al agua libre (negativa en tierra).
import { crearAzar } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";
import { crearNombres } from "./nombres.js";
import { toca, adentro } from "./etapas.js";

export const FUENTE = '"Palatino Linotype", "Book Antiqua", Gabriola, Georgia, serif';
const TAU = Math.PI * 2;

/** Margen del marco, en px de canvas. */
export const margenMarco = (px) => 30 * px;

/** ¿La caja está entera en el agua, dentro del marco y sin pisar lo ya ubicado? */
export function cajaLibre(m, b, ocupadas, holgura) {
  const { e, px } = m, mm = margenMarco(px);
  if (b.x < mm || b.y < mm || b.x + b.w > e.ancho - mm || b.y + b.h > e.alto - mm) return false;
  if (toca(b, ocupadas)) return false;
  for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [0.25, 0.5], [0.75, 0.5]])
    if (m.libre(b.x + b.w * fx, b.y + b.h * fy) < holgura) return false;
  return true;
}

/** El agua más amplia: el punto más lejos de las tierras y del marco. Devuelve {x, y, r} o null. */
export function elegirRosa(m) {
  const { e, px } = m, mm = margenMarco(px) + 8 * px, paso = 12 * px;
  let mejor = null, puntaje = -Infinity;
  for (let y = mm; y < e.alto - mm; y += paso)
    for (let x = mm; x < e.ancho - mm; x += paso) {
      const s = Math.min(m.libre(x, y) - 14 * px, x - mm, e.ancho - mm - x, y - mm, e.alto - mm - y);
      if (s > puntaje) { puntaje = s; mejor = { x, y }; }
    }
  if (!mejor) return null;
  const r = Math.min(120 * px, puntaje);
  return r >= 40 * px ? { x: mejor.x, y: mejor.y, r } : null;
}

/** Caja de la rosa con su flor de lis. */
export const cajaRosa = (rosa) => ({ x: rosa.x - rosa.r * 1.1, y: rosa.y - rosa.r * 1.45, w: rosa.r * 2.2, h: rosa.r * 2.55 });

/** ¿La rosa sigue en agua libre? */
export const rosaLibre = (m, rosa) => m.libre(rosa.x, rosa.y) - 14 * m.px >= rosa.r * 0.9;

/** La escala de leguas: abajo a la derecha o a la izquierda, si hay agua. */
export function ubicarEscala(m, ocupadas) {
  const { e, px } = m, mm = margenMarco(px), ew = 170 * px, eh = 30 * px;
  for (const x of [e.ancho - mm - ew - 16 * px, mm + 16 * px]) {
    const b = { x, y: e.alto - mm - eh - 14 * px, w: ew, h: eh };
    if (cajaLibre(m, b, ocupadas, 6 * px)) return b;
  }
  return null;
}

/** El nombre del mar en el agua más amplia que quede: {texto, x, y, tam, mar, caja} o null. */
export function ubicarMar(m, ocupadas, gen, c) {
  const { e, px } = m, mm = margenMarco(px);
  const texto = gen.mar().toUpperCase(), tam = Math.round(17 * px);
  c.font = `italic ${tam}px ${FUENTE}`;
  c.letterSpacing = `${5 * px}px`;
  const w = c.measureText(texto).width + 6 * px, h = tam * 1.2;
  c.letterSpacing = "0px";
  let mejor = null, puntaje = -Infinity;
  const paso = 16 * px;
  for (let y = mm; y < e.alto - mm - h; y += paso)
    for (let x = mm; x < e.ancho - mm - w; x += paso) {
      const b = { x, y, w, h };
      if (!cajaLibre(m, b, ocupadas, 22 * px)) continue;
      const s = Math.min(m.libre(x, y + h / 2), m.libre(x + w, y + h / 2), m.libre(x + w / 2, y + h / 2));
      if (s > puntaje) { puntaje = s; mejor = b; }
    }
  return mejor ? { texto, x: mejor.x + 3 * px, y: mejor.y + h * 0.8, tam, mar: true, caja: mejor } : null;
}

/**
 * Nombres de las tierras: primero uno por tierra (las grandes primero), después más en las grandes.
 * tierras: [{puntos, caja}]. Con `r` y `region` (volver), solo prueba tierras que tocan las zonas y cajas
 * que quedan adentro de la región. Devuelve [{texto, x, y, tam, mar:false, caja}].
 */
export function ubicarNombres(m, tierras, cantidad, ocupadas, gen, c, r = null, region = null) {
  const { px } = m, nombres = [];
  const grandes = tierras.filter((a) => a.caja.w * a.caja.h > 1800 * px * px && (!r || toca(a.caja, r.zonas)))
    .sort((a, b) => b.caja.w * b.caja.h - a.caja.w * a.caja.h);
  const candidatos = (a, texto, tam) => {
    c.font = `italic ${tam}px ${FUENTE}`;
    const w = c.measureText(texto).width + 4 * px, h = tam * 1.15, bx = a.caja;
    const lista = [
      { x: bx.x + bx.w / 2 - w / 2, y: bx.y + bx.h + 5 * px },
      { x: bx.x + bx.w / 2 - w / 2, y: bx.y - h - 5 * px },
    ];
    // Puntos de la costa, con el rótulo corrido hacia afuera
    const p = a.puntos, n = p.length / 2, salto = Math.max(1, Math.floor(n / 14));
    for (let k = 0; k < n; k += salto) {
      const x = p[k * 2], y = p[k * 2 + 1], d = 3 * px;
      let gx = m.libre(x + d, y) - m.libre(x - d, y), gy = m.libre(x, y + d) - m.libre(x, y - d);
      const g = Math.hypot(gx, gy) || 1; gx /= g; gy /= g;
      const sep = 8 * px + (Math.abs(gx) * w) / 2 + (Math.abs(gy) * h) / 2;
      lista.push({ x: x + gx * sep - w / 2, y: y + gy * sep - h / 2 });
    }
    return lista.map((q) => ({ x: q.x, y: q.y, w, h }));
  };
  const intentar = (a, propias) => {
    const tam = Math.round((a.caja.w * a.caja.h > 120000 * px * px ? 16 : 13.5) * px);
    const texto = gen.tierra();
    for (const b of candidatos(a, texto, tam)) {
      if (propias.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < 220 * px)) continue;
      if (region && !adentro(b, region)) continue;
      if (cajaLibre(m, b, ocupadas, 3 * px)) {
        ocupadas.push(b); propias.push(b);
        nombres.push({ texto, x: b.x + 2 * px, y: b.y + b.h * 0.8, tam, mar: false, caja: b });
        return true;
      }
    }
    return false;
  };
  const porTierra = grandes.map(() => []);
  for (let vuelta = 0; vuelta < 4 && nombres.length < cantidad; vuelta++)
    for (let i = 0; i < grandes.length && nombres.length < cantidad; i++) {
      if (vuelta > 0 && grandes[i].caja.w * grandes[i].caja.h < 60000 * px * px) continue;
      intentar(grandes[i], porTierra[i]);
    }
  return nombres;
}

/** Generador de nombres de la carta; en cada reacomodo, otro, sin repetir los que quedan. */
export const generador = (semilla, n = 0, usados = []) => crearNombres(crearAzar(semilla + 404 + n * 7919), usados);

/** 32 líneas de rumbo desde la rosa, por debajo de las tierras (negro, verde y rojo como en las cartas viejas). */
export function dibujarRumbos(c, rosa, pal, px, ancho, alto) {
  const largo = Math.hypot(ancho, alto);
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * TAU;
    c.strokeStyle = k % 4 === 0 ? conAlfa(pal[2], 0.34) : k % 2 === 0 ? conAlfa(pal[4], 0.36) : conAlfa(pal[3], 0.26);
    c.lineWidth = (k % 4 === 0 ? 0.9 : 0.7) * px;
    c.beginPath();
    c.moveTo(rosa.x + Math.cos(a) * rosa.r * 0.98, rosa.y + Math.sin(a) * rosa.r * 0.98);
    c.lineTo(rosa.x + Math.cos(a) * largo, rosa.y + Math.sin(a) * largo);
    c.stroke();
  }
}

function punta(c, a, largo, ancho, izq, der, tinta, px) {
  const tx = Math.cos(a) * largo, ty = Math.sin(a) * largo;
  const nx = Math.cos(a + Math.PI / 2) * ancho, ny = Math.sin(a + Math.PI / 2) * ancho;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(tx, ty); c.lineTo(nx, ny); c.closePath();
  c.fillStyle = izq; c.fill();
  c.beginPath(); c.moveTo(0, 0); c.lineTo(tx, ty); c.lineTo(-nx, -ny); c.closePath();
  c.fillStyle = der; c.fill();
  c.beginPath(); c.moveTo(nx, ny); c.lineTo(tx, ty); c.lineTo(-nx, -ny);
  c.strokeStyle = tinta; c.lineWidth = 0.8 * px; c.stroke();
}

/** Flor del norte: tres pétalos y una banda (diseño propio y simple). */
function flor(c, y, s, tinta, relleno, px) {
  c.save();
  c.translate(0, y);
  c.fillStyle = relleno; c.strokeStyle = tinta; c.lineWidth = 0.9 * px;
  c.beginPath();
  c.moveTo(0, -s);
  c.bezierCurveTo(s * 0.32, -s * 0.62, s * 0.26, -s * 0.18, 0, 0);
  c.bezierCurveTo(-s * 0.26, -s * 0.18, -s * 0.32, -s * 0.62, 0, -s);
  c.fill(); c.stroke();
  for (const lado of [-1, 1]) {
    c.beginPath();
    c.moveTo(lado * s * 0.08, -s * 0.12);
    c.bezierCurveTo(lado * s * 0.5, -s * 0.62, lado * s * 0.78, -s * 0.2, lado * s * 0.48, -s * 0.02);
    c.bezierCurveTo(lado * s * 0.4, -s * 0.2, lado * s * 0.28, -s * 0.2, lado * s * 0.08, -s * 0.06);
    c.fill(); c.stroke();
  }
  c.fillStyle = tinta;
  c.fillRect(-s * 0.3, -s * 0.02, s * 0.6, s * 0.12);
  c.restore();
}

/** Rosa de los vientos de 32 rumbos con anillo graduado. pal = [mar, tierra, tinta, lacre, bosque]. */
export function dibujarRosa(c, rosa, pal, px) {
  const { x, y, r } = rosa, [, papel, tinta, lacre, bosque] = pal;
  c.save();
  c.translate(x, y);
  c.fillStyle = conAlfa(papel, 0.88);
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = tinta;
  c.lineWidth = 1.3 * px; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.lineWidth = 0.7 * px;
  c.beginPath(); c.arc(0, 0, r * 0.93, 0, TAU); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.86, 0, TAU); c.stroke();
  // Anillo de 32 casillas alternadas y graduación fina
  for (let k = 0; k < 32; k += 2) {
    c.beginPath();
    c.arc(0, 0, r * 0.895, (k / 32) * TAU, ((k + 1) / 32) * TAU);
    c.lineWidth = r * 0.07; c.strokeStyle = conAlfa(tinta, 0.75); c.stroke();
  }
  c.strokeStyle = tinta;
  c.lineWidth = 0.5 * px;
  c.beginPath();
  for (let k = 0; k < 128; k++) {
    const a = (k / 128) * TAU, r0 = k % 4 === 0 ? r * 0.93 : r * 0.965;
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.stroke();
  // Puntas: cuartas, medios vientos, laterales y cardinales (de atrás hacia adelante)
  const niveles = [
    { cada: 1, largo: 0.36, ancho: 0.045, izq: conAlfa(tinta, 0.8), der: papel },
    { cada: 2, largo: 0.5, ancho: 0.065, izq: bosque, der: papel },
    { cada: 4, largo: 0.66, ancho: 0.09, izq: lacre, der: papel },
    { cada: 8, largo: 0.84, ancho: 0.115, izq: tinta, der: papel },
  ];
  for (const n of niveles)
    for (let k = 0; k < 32; k += n.cada) {
      if (n.cada < 8 && k % (n.cada * 2) === 0) continue; // las del nivel siguiente van encima
      punta(c, (k / 32) * TAU - Math.PI / 2, r * n.largo, r * n.ancho, n.izq, n.der, tinta, px);
    }
  c.beginPath(); c.arc(0, 0, r * 0.07, 0, TAU); c.fillStyle = papel; c.fill(); c.strokeStyle = tinta; c.lineWidth = 0.9 * px; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.025, 0, TAU); c.fillStyle = tinta; c.fill();
  flor(c, -r * 1.02, r * 0.3, tinta, lacre, px);
  c.restore();
}

/** Marco doble con graduación alternada, como el borde de una carta. Lo corta la tierra (`agua` es el recorte). */
export function dibujarMarco(c, ancho, alto, pal, px, agua) {
  const tinta = pal[2], a = 10 * px, b = 22 * px, paso = 46 * px;
  c.save();
  c.clip(agua, "evenodd");
  c.strokeStyle = tinta;
  c.lineWidth = 2.2 * px;
  c.strokeRect(a, a, ancho - 2 * a, alto - 2 * a);
  c.lineWidth = 0.8 * px;
  c.strokeRect(b, b, ancho - 2 * b, alto - 2 * b);
  const medio = (a + b) / 2;
  c.lineWidth = 0.6 * px;
  c.strokeRect(medio, medio, ancho - 2 * medio, alto - 2 * medio);
  c.fillStyle = conAlfa(tinta, 0.8);
  const g = b - medio - 1.4 * px;
  for (let x = b, k = 0; x < ancho - b; x += paso, k++) {
    if (k % 2) continue;
    const w = Math.min(paso, ancho - b - x);
    c.fillRect(x, medio + 0.7 * px, w, g);
    c.fillRect(x, alto - b + 0.7 * px, w, g);
  }
  for (let y = b, k = 0; y < alto - b; y += paso, k++) {
    if (k % 2) continue;
    const h = Math.min(paso, alto - b - y);
    c.fillRect(medio + 0.7 * px, y, g, h);
    c.fillRect(ancho - b + 0.7 * px, y, g, h);
  }
  c.restore();
}

/** Escala de leguas con regla alternada. */
export function dibujarEscala(c, b, pal, px, titulo) {
  const tinta = pal[2], papel = pal[1], n = 5, w = b.w - 20 * px, x0 = b.x + 10 * px, y0 = b.y + b.h - 10 * px;
  for (let i = 0; i < n; i++) {
    c.fillStyle = i % 2 ? papel : tinta;
    c.fillRect(x0 + (w / n) * i, y0, w / n, 4 * px);
  }
  c.strokeStyle = tinta; c.lineWidth = 0.8 * px;
  c.strokeRect(x0, y0, w, 4 * px);
  c.fillStyle = tinta;
  c.font = `italic ${Math.round(11 * px)}px ${FUENTE}`;
  c.textAlign = "center";
  c.fillText(titulo, x0 + w / 2, y0 - 6 * px);
  c.textAlign = "start";
}

/** Nombres a pluma: con un halo del color del papel para que se lean sobre el rayado. */
export function dibujarNombres(c, nombres, pal, px) {
  const tinta = pal[2];
  c.lineJoin = "round";
  for (const n of nombres) {
    c.font = `italic ${n.tam}px ${FUENTE}`;
    c.letterSpacing = n.mar ? `${5 * px}px` : "0px";
    c.strokeStyle = conAlfa(pal[0], 0.85);
    c.lineWidth = 3 * px;
    c.strokeText(n.texto, n.x, n.y);
    c.fillStyle = conAlfa(tinta, n.mar ? 0.75 : 0.92);
    c.fillText(n.texto, n.x, n.y);
  }
  c.letterSpacing = "0px";
}
