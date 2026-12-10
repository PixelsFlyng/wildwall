// Suelo de Planeta rojo: polvo de óxido en manchas, grano fino, cráteres chicos sombreados según la luz y
// bruma baja arriba. No depende de las islas: se hornea una vez por paleta y se reusa en cada rehorneado
// por zonas y en la capa liviana del reacomodo.
import { crearCapa, crearAzar, crearRuido } from "../_sdk/wildwall.js";
import { mezclar, conAlfa, aRgb } from "../../comun/color.js";

const MAX_CACHE = 2;
const cache = new Map(); // clave → canvas
let manchas = null; // {clave, w, h, datos}: el ruido de las manchas, a 1/4 de resolución

/** Dirección hacia la luz (de dónde viene), del control "Ángulo de la luz". */
export function luzDe(v) {
  const a = ((Number.isFinite(v?.luz) ? v.luz : 225) * Math.PI) / 180;
  return { lx: Math.cos(a), ly: Math.sin(a) };
}

/** Cráter sombreado: halo de eyecta, borde iluminado del lado de la luz, hoyo y pared interior del otro lado. */
export function dibujarCrater(c, x, y, r, pal, luz) {
  const [suelo, polvo] = pal, TAU = Math.PI * 2;
  const sombra = mezclar(suelo, "#000000", 0.45), fondo = mezclar(suelo, polvo, 0.12), lit = mezclar(suelo, polvo, 0.5);
  const eyecta = c.createRadialGradient(x, y, r, x, y, r * 1.9);
  eyecta.addColorStop(0, conAlfa(polvo, 0.12)); eyecta.addColorStop(1, conAlfa(polvo, 0));
  c.fillStyle = eyecta;
  c.beginPath(); c.arc(x, y, r * 1.9, 0, TAU); c.fill();
  // hoyo: la pared del lado de la luz queda en sombra y la de enfrente, iluminada
  const ax = x + luz.lx * r, ay = y + luz.ly * r, bx = x - luz.lx * r, by = y - luz.ly * r;
  const hoyo = c.createLinearGradient(ax, ay, bx, by);
  hoyo.addColorStop(0, sombra); hoyo.addColorStop(0.45, fondo); hoyo.addColorStop(0.85, mezclar(fondo, lit, 0.6)); hoyo.addColorStop(1, lit);
  c.fillStyle = hoyo;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  // labio: claro del lado de la luz, oscuro del otro
  const labio = c.createLinearGradient(ax, ay, bx, by);
  labio.addColorStop(0, mezclar(suelo, polvo, 0.6)); labio.addColorStop(0.5, mezclar(suelo, polvo, 0.3)); labio.addColorStop(1, sombra);
  c.strokeStyle = labio;
  c.lineWidth = Math.max(0.8, r * 0.16);
  c.beginPath(); c.arc(x, y, r * 1.04, 0, TAU); c.stroke();
}

/** Ruido de las manchas de polvo, cacheado por tamaño y semilla. */
function ruidoManchas(e) {
  const w = Math.ceil(e.ancho / 4), h = Math.ceil(e.alto / 4), clave = `${w}x${h}|${e.semilla}`;
  if (manchas?.clave === clave) return manchas;
  const rz = crearRuido((e.semilla | 0) + 311), datos = new Float32Array(w * h), esc = 4 / (220 * e.px);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = rz.fbm(i * esc, j * esc, 4), b = rz.r2(i * esc * 5 + 40, j * esc * 5 - 13);
      datos[j * w + i] = a * 0.8 + b * 0.2;
    }
  manchas = { clave, w, h, datos };
  return manchas;
}

function pintar(c, e, v, pal) {
  const [suelo, polvo, , , luces] = pal, W = e.ancho, H = e.alto, px = e.px;
  const luz = luzDe(v), azar = crearAzar((e.semilla | 0) + 9173), tormenta = v.tormenta >= 1;

  // manchas: polvo de óxido entre 6 y 34 % sobre el suelo, y zonas más oscuras
  const m = ruidoManchas(e), chico = crearCapa(m.w, m.h), img = chico.ctx.createImageData(m.w, m.h);
  const s = aRgb(suelo), p = aRgb(polvo), negro = [0, 0, 0];
  for (let k = 0; k < m.datos.length; k++) {
    const n = m.datos[k], f = Math.min(0.34, Math.max(0.06, 0.2 + n * 0.32)), o = Math.max(0, -n - 0.25) * 0.5;
    for (let q = 0; q < 3; q++) img.data[k * 4 + q] = (s[q] + (p[q] - s[q]) * f) * (1 - o) + negro[q] * o;
    img.data[k * 4 + 3] = 255;
  }
  chico.ctx.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(chico.canvas, 0, 0, m.w * 4, m.h * 4);

  // grano fino
  const granos = Math.round((W * H) / (110 * px * px));
  for (let i = 0; i < granos; i++) {
    const claro = azar.sig() < 0.5;
    c.fillStyle = claro ? conAlfa(polvo, 0.1 + azar.sig() * 0.12) : conAlfa("#000000", 0.12 + azar.sig() * 0.14);
    c.fillRect(azar.sig() * W, azar.sig() * H, px * (claro ? 1 : 1.4), px * (claro ? 1 : 1.4));
  }

  // cráteres chicos (los grandes son decoraciones)
  const crateres = Math.round(((W * H) / (px * px) / 16000) * (v.crateres ?? 50) / 50);
  for (let i = 0; i < crateres; i++) {
    const r = (1.6 + 9 * azar.sig() ** 3) * px;
    dibujarCrater(c, azar.sig() * W, azar.sig() * H, r, pal, luz);
  }

  // bruma baja arriba (con tormenta, más alta y del color del polvo)
  const bruma = mezclar(suelo, luces, 0.2), alto = H * (tormenta ? 0.45 : 0.24);
  const g = c.createLinearGradient(0, 0, 0, alto);
  g.addColorStop(0, conAlfa(tormenta ? mezclar(bruma, polvo, 0.5) : bruma, 0.9));
  g.addColorStop(0.55, conAlfa(bruma, 0.35));
  g.addColorStop(1, conAlfa(bruma, 0));
  c.fillStyle = g;
  c.fillRect(0, 0, W, alto);
  for (let i = 0; i < 5; i++) {
    const y = alto * (0.25 + azar.sig() * 0.7), x = azar.sig() * W, ancho = W * (0.2 + azar.sig() * 0.3);
    const h = (4 + azar.sig() * 6) * px, gx = c.createLinearGradient(x - ancho / 2, 0, x + ancho / 2, 0);
    gx.addColorStop(0, conAlfa(bruma, 0)); gx.addColorStop(0.5, conAlfa(bruma, 0.35)); gx.addColorStop(1, conAlfa(bruma, 0));
    c.fillStyle = gx;
    c.fillRect(x - ancho / 2, y, ancho, h);
  }
  if (tormenta) { c.fillStyle = conAlfa(polvo, 0.1); c.fillRect(0, 0, W, H); }
}

/** El suelo para esta paleta (cacheado): un canvas del tamaño del lienzo. */
export function suelo(e, v, pal) {
  const clave = [e.ancho, e.alto, e.semilla, pal.join(), v.crateres, v.luz, v.tormenta].join("|");
  let capa = cache.get(clave);
  if (!capa) {
    capa = crearCapa(e.ancho, e.alto);
    pintar(capa.ctx, e, v, pal);
    cache.set(clave, capa);
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  }
  return capa.canvas;
}

/** Copia el suelo en `c`: entero o solo la caja. */
export function pintarSuelo(c, e, v, pal, caja, alfa = 1) {
  const s = suelo(e, v, pal);
  c.globalAlpha = alfa;
  if (!caja) c.drawImage(s, 0, 0);
  else {
    const x = Math.max(0, Math.floor(caja.x) - 1), y = Math.max(0, Math.floor(caja.y) - 1);
    const w = Math.min(e.ancho, Math.ceil(caja.x + caja.w) + 1) - x, h = Math.min(e.alto, Math.ceil(caja.y + caja.h) + 1) - y;
    if (w > 0 && h > 0) c.drawImage(s, x, y, w, h, x, y, w, h);
  }
  c.globalAlpha = 1;
}
