// Multicolor: los tonos (repartidos en el círculo cromático según la semilla), la textura del papel, el confeti
// y el pegado de las islas de papel recortado con sus dos hojas de tonos vecinos. Paleta: [papel, 4 tonos].
import { hash01, crearAzar } from "../_sdk/wildwall.js";
import { aHsl, deHsl, mezclar, aclarar, oscurecer, colorCalma } from "../../comun/color.js";

// la rueda sin la franja del amarillo y el oliva (38° a 90°): ningún tono termina amarillo
const rueda = (u) => { const h = (((u % 1) + 1) % 1) * 308; return h < 38 ? h : h + 52; };

const cache = new Map();
/**
 * Los colores del fondo para una paleta: `n` tonos que recorren el círculo cromático desde el del primer tono,
 * corridos por la semilla, con la saturación y la luz de los 4 tonos de la paleta; cada uno oscurecido lo justo
 * para que el blanco dé 3,3 o más.
 */
export function coloresPapel(pal, n, saturacion, semilla) {
  const clave = `${pal.join()}|${n}|${saturacion}|${semilla}`;
  let c = cache.get(clave);
  if (c) return c;
  if (cache.size > 24) cache.clear();
  const base = pal.slice(1).map(aHsl), f = 0.35 + 0.65 * (saturacion / 70);
  const u0 = base[0][0] / 308 + hash01(`${semilla}|tono`);
  const tonos = Array.from({ length: n }, (_, k) => {
    const [, s, l] = base[k % 4];
    return colorCalma(deHsl(rueda(u0 + k / n), Math.min(0.95, s * f), l), 3.3);
  });
  const papel = pal[0];
  c = {
    papel, tonos, n,
    hojaA: tonos.map((t) => mezclar(t, papel, 0.14)), hojaB: tonos.map((t) => mezclar(t, papel, 0.28)),
    filo: tonos.map((t) => aclarar(t, 0.22)), confeti: tonos.map((t) => mezclar(t, papel, 0.15)),
    sombra: oscurecer(mezclar(papel, tonos[0], 0.2), 0.65),
  };
  cache.set(clave, c);
  return c;
}

const texturas = new WeakMap(); // contexto → {clave, patron}
/** Fibra del papel: una baldosa de trazos cortos claros y oscuros, muy tenue. */
function patronPapel(c, papel, px) {
  const clave = `${papel}|${px}`;
  const t = texturas.get(c);
  if (t && t.clave === clave) return t.patron;
  const lado = Math.round(160 * px), lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = lado;
  const k = lienzo.getContext("2d"), azar = crearAzar(4242);
  k.lineCap = "round";
  for (let i = 0; i < 260; i++) {
    const x = azar.sig() * lado, y = azar.sig() * lado, a = azar.sig() * Math.PI, l = (3 + azar.sig() * 9) * px;
    k.strokeStyle = azar.sig() < 0.5 ? aclarar(papel, 0.6) : oscurecer(papel, 0.25);
    k.globalAlpha = 0.18 + azar.sig() * 0.2;
    k.lineWidth = (0.5 + azar.sig() * 0.7) * px;
    k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke();
  }
  const patron = c.createPattern(lienzo, "repeat");
  texturas.set(c, { clave, patron });
  return patron;
}

/** El papel de fondo con su fibra. */
export function pintarPapel(c, e, col) {
  c.fillStyle = col.papel;
  c.fillRect(0, 0, e.ancho, e.alto);
  c.globalAlpha = 0.55;
  c.fillStyle = patronPapel(c, col.papel, e.px);
  c.fillRect(0, 0, e.ancho, e.alto);
  c.globalAlpha = 1;
}

/** Desplazamientos de las dos hojas (apiladas, corridas un poco cada una para su lado) y su sombra. */
export function corrimientos(e, grosor) {
  const k = (0.6 + grosor) * e.px;
  return { a: [1.4 * k, 1.8 * k], b: [-1.8 * k, 2.4 * k], sombra: [1.2 * e.px, 2 * e.px] };
}

/**
 * Pega las capas: hojas B, hojas A e islas, cada una con su sombra corta. `hojas` y `islas`: [{camino, tono}];
 * las islas llevan sus lagos (evenodd).
 */
export function pintarCapas(c, e, col, hojasB, hojasA, islas, corr) {
  const capa = (lista, colores, [dx, dy], regla) => {
    c.fillStyle = col.sombra;
    c.globalAlpha = 0.16;
    c.translate(dx + corr.sombra[0], dy + corr.sombra[1]);
    for (const h of lista) c.fill(h.camino, regla);
    c.setTransform(1, 0, 0, 1, dx, dy);
    c.globalAlpha = 1;
    for (const h of lista) { c.fillStyle = colores[h.tono % col.n]; c.fill(h.camino, regla); }
    c.setTransform(1, 0, 0, 1, 0, 0);
  };
  capa(hojasB, col.hojaB, corr.b, "nonzero");
  capa(hojasA, col.hojaA, corr.a, "nonzero");
  capa(islas, col.tonos, [0, 0], "evenodd");
  // el filo del corte, apenas más claro
  c.lineWidth = 1 * e.px;
  c.globalAlpha = 0.55;
  for (const i of islas) { c.strokeStyle = col.filo[i.tono % col.n]; c.stroke(i.camino); }
  c.globalAlpha = 1;
}

/** Un papelito de confeti centrado en (0, 0): tira, círculo, triángulo o espiral. */
export function pintarPapelito(c, forma, r, color) {
  c.fillStyle = color;
  c.strokeStyle = color;
  if (forma === 0) c.fillRect(-r, -r * 0.4, 2 * r, 0.8 * r);
  else if (forma === 1) { c.beginPath(); c.arc(0, 0, r * 0.7, 0, Math.PI * 2); c.fill(); }
  else if (forma === 2) { c.beginPath(); c.moveTo(-r, r * 0.7); c.lineTo(r, r * 0.7); c.lineTo(0, -r * 0.8); c.closePath(); c.fill(); }
  else {
    c.lineWidth = r * 0.45; c.lineCap = "round";
    c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(-r * 0.5, -r, 0, 0); c.quadraticCurveTo(r * 0.5, r, r, 0); c.stroke();
  }
}
