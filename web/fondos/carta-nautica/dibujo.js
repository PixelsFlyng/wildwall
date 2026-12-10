// Lo estático de la carta náutica: bandas de profundidad, isóbatas, grilla, rosa graduada, islas lisas
// (la zona calma) con su orilla de sondas, cifras de sondeo, rótulos y graduación en las esquinas libres.
// Sin marco (C33). `pintarCarta` hornea con una paleta [papel, isla, líneas, rumbo, verde].
import { mezclar, conAlfa, colorCalma } from "../../comun/color.js";
import { anillos, aCamino } from "./etapas.js";
import { hash01, nivelIsobata, cajasEsquina } from "./ubicar.js";

export const FUENTE = '"Palatino Linotype", Georgia, serif';
const TAU = Math.PI * 2;

/** Color de la isla: el de la paleta, oscurecido lo justo para que el blanco de los nombres se lea. */
export const colorIsla = (pal) => colorCalma(pal[1]);

/**
 * Caminos de la costa, la orilla y las isóbatas (corridos ox, oy si el campo es un pedazo).
 * En crecer, el campo del SDK tiene el agua acotada a `tope`: las isóbatas más lejanas salen de `lejano`.
 */
export function caminosCarta(campo, v, px, ox = 0, oy = 0, lejano = campo, tope = Infinity) {
  const sep = v.separacion * px, niveles = [];
  for (let k = 1; k <= v.isobatas; k++) {
    const nivel = nivelIsobata(sep, k), an = anillos(nivel < tope ? campo : lejano, nivel, ox, oy);
    niveles.push({ path: aCamino(an), anillos: an });
  }
  return { costa: aCamino(anillos(campo, 0, ox, oy)), orilla: aCamino(anillos(campo, 3 * px, ox, oy)), niveles };
}

/** Puntitos de sonda pegados a la costa, en el agua (azar fijo por lugar). `libre(x, y)`: distancia a la costa. */
export function puntosOrilla(libre, caja, px, semilla) {
  const paso = 3.4 * px, salida = [];
  for (let j = Math.floor(caja.y / paso); j * paso < caja.y + caja.h; j++)
    for (let i = Math.floor(caja.x / paso); i * paso < caja.x + caja.w; i++) {
      const x = (i + hash01(i, j, semilla + 61)) * paso, y = (j + hash01(j, i, semilla + 62)) * paso;
      const l = libre(x, y);
      if (l < 4.5 * px || l > 11 * px) continue;
      if (hash01(i, j, semilla + 63) < 0.62 * (1 - (l - 4.5 * px) / (6.5 * px))) salida.push(x, y);
    }
  return Float32Array.from(salida);
}

function grilla(c, ancho, alto, pal, px, agua) {
  const paso = 190 * px;
  c.save();
  c.clip(agua, "evenodd");
  c.strokeStyle = conAlfa(pal[2], 0.2); c.lineWidth = 0.8 * px;
  c.beginPath();
  for (let x = paso; x < ancho; x += paso) { c.moveTo(x, 0); c.lineTo(x, alto); }
  for (let y = paso; y < alto; y += paso) { c.moveTo(0, y); c.lineTo(ancho, y); }
  c.stroke();
  c.restore();
}

/** Graduación de minutos (barras alternadas) y los grados, solo en las esquinas libres. */
function esquinas(c, e, lista, pal, px) {
  const lat = 20 + (e.semilla % 37), lon = 40 + (e.semilla % 71), g = 5 * px;
  c.font = `${Math.round(10 * px)}px ${FUENTE}`; c.textBaseline = "middle";
  for (const k of lista) {
    const [h, vt] = cajasEsquina(e, k), der = k === 1 || k === 2, abajo = k >= 2;
    const yb = abajo ? h.y + h.h - g : h.y, xb = der ? vt.x + vt.w - g : vt.x, sub = h.w / 6;
    c.fillStyle = pal[2];
    for (let i = 0; i < 6; i += 2) { c.fillRect(h.x + i * sub, yb, sub, g); c.fillRect(xb, vt.y + i * sub, g, sub); }
    c.strokeStyle = pal[2]; c.lineWidth = 0.8 * px;
    c.strokeRect(h.x, yb, h.w, g); c.strokeRect(xb, vt.y, g, vt.h);
    const ty = abajo ? yb - 7 * px : yb + g + 7 * px;
    c.textAlign = der ? "right" : "left";
    c.fillText(`${lon + k}°${String((k * 20) % 60).padStart(2, "0")}'`, der ? h.x + h.w - 8 * px - g : h.x + 8 * px + g, ty);
    c.save();
    c.translate(abajo ? xb + (der ? -7 * px : g + 7 * px) : der ? xb - 7 * px : xb + g + 7 * px, abajo ? vt.y + 8 * px : vt.y + vt.h - 8 * px);
    c.rotate(-Math.PI / 2);
    c.textAlign = abajo ? "right" : "left";
    c.fillText(`${lat + k}°${String((k * 15) % 60).padStart(2, "0")}'`, 0, 0);
    c.restore();
  }
  c.textAlign = "start"; c.textBaseline = "alphabetic";
}

function rosaGraduada(c, r, pal, px, variacion) {
  const tinta = conAlfa(pal[3], 0.85);
  c.save(); c.translate(r.x, r.y);
  c.strokeStyle = tinta; c.fillStyle = tinta; c.lineWidth = 0.9 * px;
  for (const k of [1, 0.84, 0.6]) { c.beginPath(); c.arc(0, 0, r.r * k, 0, TAU); c.stroke(); }
  // Anillo verdadero: un grado por marca; cifras cada 30
  c.beginPath();
  for (let g = 0; g < 360; g++) {
    const a = (g * Math.PI) / 180 - Math.PI / 2, l = g % 10 === 0 ? 0.1 : g % 5 === 0 ? 0.065 : 0.035;
    c.moveTo(Math.cos(a) * r.r, Math.sin(a) * r.r);
    c.lineTo(Math.cos(a) * r.r * (1 - l), Math.sin(a) * r.r * (1 - l));
  }
  c.stroke();
  c.font = `${Math.round(Math.max(8, r.r * 0.085))}px ${FUENTE}`; c.textAlign = "center"; c.textBaseline = "middle";
  for (let g = 0; g < 360; g += 30) {
    const a = (g * Math.PI) / 180 - Math.PI / 2;
    c.save(); c.translate(Math.cos(a) * r.r * 0.76, Math.sin(a) * r.r * 0.76); c.rotate(a + Math.PI / 2);
    c.fillText(String(g), 0, 0); c.restore();
  }
  // Anillo magnético, corrido por la variación
  c.rotate((variacion * Math.PI) / 180);
  c.beginPath();
  for (let g = 0; g < 360; g += 5) {
    const a = (g * Math.PI) / 180 - Math.PI / 2, l = g % 30 === 0 ? 0.08 : 0.04;
    c.moveTo(Math.cos(a) * r.r * 0.6, Math.sin(a) * r.r * 0.6);
    c.lineTo(Math.cos(a) * r.r * (0.6 - l), Math.sin(a) * r.r * (0.6 - l));
  }
  c.stroke();
  c.beginPath(); // flecha del norte magnético
  c.moveTo(0, -r.r * 0.5); c.lineTo(r.r * 0.04, -r.r * 0.12); c.lineTo(-r.r * 0.04, -r.r * 0.12); c.closePath(); c.fill();
  c.rotate((-variacion * Math.PI) / 180);
  c.beginPath(); // estrella del norte verdadero
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU - Math.PI / 2, rr = k % 2 === 0 ? r.r * (k === 0 ? 0.34 : 0.22) : r.r * 0.07;
    k ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath(); c.fill();
  c.beginPath(); c.arc(0, 0, 2.2 * px, 0, TAU); c.fillStyle = pal[0]; c.fill();
  c.restore();
  c.textAlign = "start"; c.textBaseline = "alphabetic";
}

/** Tono de la banda k (0 = la más cercana a la costa, la más azul). */
const banda = (pal, k, n) => mezclar(pal[0], pal[2], 0.04 + (0.18 * (n - k)) / Math.max(n, 3));

/** Hornea la carta. `d` = {e, v, cam, puntos, rosa, rotulos, sondeos, esquinas}; `e.campo.celda` da la franja del borde. */
export function pintarCarta(c, pal, d) {
  const { e, v, cam } = d, px = e.px, ancho = c.canvas.width, alto = c.canvas.height;
  c.fillStyle = pal[0];
  c.fillRect(0, 0, ancho, alto);
  const agua = new Path2D();
  agua.rect(0, 0, ancho, alto);
  if (cam) {
    agua.addPath(cam.costa);
    const n = cam.niveles.length;
    for (let k = n - 1; k >= 0; k--) { c.fillStyle = banda(pal, k, n); c.fill(cam.niveles[k].path); }
    c.lineWidth = 0.8 * px;
    cam.niveles.forEach((nv, k) => {
      c.setLineDash(k % 2 ? [7 * px, 4 * px] : []);
      c.strokeStyle = conAlfa(pal[2], 0.5);
      c.stroke(nv.path);
    });
    c.setLineDash([]);
  }
  if (v.grilla) grilla(c, ancho, alto, pal, px, agua);
  if (d.rosa) rosaGraduada(c, d.rosa, pal, px, -4 - (e.semilla % 9)); // debajo de las islas: si una crece encima, la tapa
  if (cam) {
    c.fillStyle = colorIsla(pal); c.fill(cam.costa);
    c.fillStyle = conAlfa(pal[2], 0.55);
    const p = d.puntos, t = 1.1 * px;
    for (let i = 0; i < p.length; i += 2) c.fillRect(p[i] - t / 2, p[i + 1] - t / 2, t, t);
    // Sin la franja del borde de la pantalla: ahí los contornos cierran contra el borde y no son costa
    const borde = 1.5 * (e.campo?.celda ?? 6 * px);
    c.save();
    c.beginPath(); c.rect(borde, borde, ancho - 2 * borde, alto - 2 * borde); c.clip();
    c.lineWidth = 0.7 * px; c.strokeStyle = conAlfa(pal[2], 0.45); c.stroke(cam.orilla);
    c.lineWidth = 1.5 * px; c.strokeStyle = pal[2]; c.stroke(cam.costa);
    c.restore();
  }
  c.fillStyle = conAlfa(pal[2], 0.75);
  c.textAlign = "center"; c.textBaseline = "middle";
  for (const s of d.sondeos) {
    c.font = `italic ${Math.round(11 * px)}px ${FUENTE}`;
    c.fillText(s.texto, s.x, s.y);
    if (s.sub) { const w = c.measureText(s.texto).width; c.font = `italic ${Math.round(8 * px)}px ${FUENTE}`; c.fillText(s.sub, s.x + w / 2 + 3 * px, s.y + 4 * px); }
  }
  c.font = `${Math.round(10 * px)}px ${FUENTE}`;
  const n = cam?.niveles.length ?? 0;
  for (const r of d.rotulos) {
    c.save(); c.translate(r.x, r.y); c.rotate(r.ang);
    c.lineWidth = 4 * px; c.strokeStyle = banda(pal, r.k, n);
    c.strokeText(r.texto, 0, 0); c.fillStyle = pal[2]; c.fillText(r.texto, 0, 0);
    c.restore();
  }
  c.textAlign = "start"; c.textBaseline = "alphabetic";
  if (v.grilla) esquinas(c, e, d.esquinas, pal, px);
}
