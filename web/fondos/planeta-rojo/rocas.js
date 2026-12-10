// Decoraciones de Planeta rojo: cráteres grandes, rocas, huellas, una antena y un rover, dibujados con
// líneas simples. Las del suelo nunca pisan una meseta; las rocas pueden quedar en la meseta, lejos del núcleo.
import { sembrar, muestrear, enNucleo } from "../_sdk/wildwall.js";
import { mezclar, conAlfa } from "../../comun/color.js";
import { dibujarCrater } from "./suelo.js";

export const LADERA_CSS = 9;
const TAU = Math.PI * 2;

/** Decoraciones para `region` (W2): [{x, y, rad, tipo, ...}]. */
export function sembrarRocas(e, v, region, azar, otras, nucleo) {
  const px = e.px, cr = (v.crateres ?? 50) / 50;
  const libre = (x, y, r) => muestrear(e.campo, x, y) > r + 6 * px;
  const enMeseta = (x, y, r) => muestrear(e.campo, x, y) < -(LADERA_CSS * px + r + 2 * px) && !enNucleo(e, x, y, r + 3 * px, nucleo);
  const lista = sembrar({
    region, azar, otras, paso: 58 * px, separacion: 3 * px,
    crear: (x, y) => {
      const u = azar.sig();
      if (u < 0.2 * cr) {
        const rad = (13 + 20 * azar.sig() ** 2) * px;
        return libre(x, y, rad * 1.7) ? { x, y, rad: rad * 1.7, r: rad, tipo: "crater" } : null;
      }
      if (u < 0.28) {
        const rad = (30 + 30 * azar.sig()) * px;
        return libre(x, y, rad) ? { x, y, rad, tipo: "huellas", ang: azar.sig() * TAU, curva: azar.entre(-0.5, 0.5) } : null;
      }
      const rad = (2 + 4.5 * azar.sig() ** 1.5) * px;
      if (!libre(x, y, rad) && !enMeseta(x, y, rad)) return null;
      return { x, y, rad, tipo: "roca", forma: Array.from({ length: 7 }, () => 0.7 + azar.sig() * 0.45), giro: azar.sig() * TAU };
    },
  });
  // una antena y un rover (si no quedó ninguno de antes)
  for (const tipo of ["antena", "rover"]) {
    if (otras.some((d) => d.tipo === tipo)) continue;
    const rad = (tipo === "rover" ? 16 : 14) * px;
    for (let i = 0; i < 40; i++) {
      const z = region[Math.floor(azar.sig() * region.length)];
      const x = z.x + rad + azar.sig() * Math.max(0, z.w - 2 * rad), y = z.y + rad + azar.sig() * Math.max(0, z.h - 2 * rad);
      const pisa = (o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.rad + rad + 4 * px) ** 2;
      if (!libre(x, y, rad + 14 * px) || lista.some(pisa) || otras.some(pisa)) continue;
      lista.push({ x, y, rad, tipo, ang: azar.sig() * TAU });
      break;
    }
  }
  return lista;
}

function roca(c, d, pal, luz, px) {
  const [suelo, polvo, meseta] = pal, n = d.forma.length;
  const punta = (k, f, dx = 0, dy = 0) => {
    const a = d.giro + (k / n) * TAU, r = d.rad * d.forma[k] * f;
    return [dx + Math.cos(a) * r, dy + Math.sin(a) * r];
  };
  const forma = (f, dx, dy) => { c.beginPath(); for (let k = 0; k < n; k++) c.lineTo(...punta(k, f, dx, dy)); c.closePath(); };
  // sombra hacia el lado contrario de la luz
  c.fillStyle = conAlfa("#000000", 0.35);
  forma(1, -luz.lx * d.rad * 0.6, -luz.ly * d.rad * 0.6); c.fill();
  c.fillStyle = mezclar(mezclar(suelo, meseta, 0.45), "#000000", 0.3);
  forma(1, 0, 0); c.fill();
  c.fillStyle = mezclar(mezclar(suelo, meseta, 0.6), polvo, 0.3);
  forma(0.62, luz.lx * d.rad * 0.25, luz.ly * d.rad * 0.25); c.fill();
  c.strokeStyle = conAlfa("#000000", 0.3); c.lineWidth = 0.7 * px;
  forma(1, 0, 0); c.stroke();
}

/** Dos huellas de rueda en una curva suave, con su borde claro de polvo levantado. */
function huellas(c, d, pal, px) {
  const ux = Math.cos(d.ang), uy = Math.sin(d.ang), r = d.rad * 0.9;
  c.setLineDash([1.6 * px, 1.8 * px]);
  c.lineWidth = 1.5 * px;
  for (const lado of [-3.5, 3.5])
    for (const [corre, color] of [[0, mezclar(pal[0], "#000000", 0.4)], [1.3, mezclar(pal[0], pal[1], 0.4)]]) {
      const o = (lado + corre) * px;
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(-ux * r - uy * o, -uy * r + ux * o);
      c.quadraticCurveTo(-uy * (d.curva * r + o), ux * (d.curva * r + o), ux * r - uy * o, uy * r + ux * o);
      c.stroke();
    }
  c.setLineDash([]);
}

function antena(c, d, pal, luz, px) {
  const linea = mezclar(pal[1], "#ffffff", 0.45);
  c.strokeStyle = linea; c.lineWidth = 1.2 * px; c.lineCap = "round";
  c.fillStyle = conAlfa("#000000", 0.35);
  c.beginPath(); c.ellipse(-luz.lx * 6 * px, -luz.ly * 6 * px + 2 * px, 7 * px, 2.5 * px, 0, 0, TAU); c.fill();
  c.beginPath();
  c.moveTo(-5 * px, 3 * px); c.lineTo(0, -9 * px); c.lineTo(5 * px, 3 * px);
  c.moveTo(-2.5 * px, -2 * px); c.lineTo(2.5 * px, -2 * px);
  c.stroke();
  c.beginPath(); c.arc(0, -10 * px, 5 * px, Math.PI * 0.15 + d.ang * 0.1, Math.PI * 0.95 + d.ang * 0.1); c.stroke();
  c.beginPath(); c.moveTo(0, -10 * px); c.lineTo(Math.cos(d.ang) * 3 * px, -13 * px); c.stroke();
}

function rover(c, d, pal, luz, px) {
  const linea = mezclar(pal[1], "#ffffff", 0.45), cuerpo = mezclar(pal[0], pal[1], 0.35);
  c.save();
  c.rotate(d.ang);
  // sus huellas atrás
  c.setLineDash([1.4 * px, 1.6 * px]); c.lineWidth = 1.4 * px;
  c.strokeStyle = mezclar(pal[0], "#000000", 0.35);
  for (const lado of [-4, 4]) { c.beginPath(); c.moveTo(-6 * px, lado * px); c.lineTo(-34 * px, lado * px + 3 * px); c.stroke(); }
  c.setLineDash([]);
  c.fillStyle = conAlfa("#000000", 0.35);
  c.fillRect(-6 * px - luz.lx * 2 * px, -5 * px - luz.ly * 2 * px, 13 * px, 10 * px);
  c.fillStyle = cuerpo; c.strokeStyle = linea; c.lineWidth = 1 * px;
  c.fillRect(-5 * px, -3 * px, 10 * px, 6 * px); c.strokeRect(-5 * px, -3 * px, 10 * px, 6 * px);
  c.fillStyle = linea;
  for (const x of [-4, 0, 4]) for (const y of [-4.2, 4.2]) { c.beginPath(); c.arc(x * px, y * px, 1.1 * px, 0, TAU); c.fill(); }
  c.beginPath(); c.moveTo(2 * px, 0); c.lineTo(2 * px, -7 * px); c.stroke();
  c.fillRect(0.5 * px, -9 * px, 3 * px, 2 * px);
  c.restore();
}

/** Dibuja una decoración con su alfa y su escala (la de llegar o irse). */
export function pintarRoca(c, e, d, pal, alfa, escala, luz) {
  c.globalAlpha = alfa;
  c.translate(d.x, d.y);
  c.scale(escala, escala);
  if (d.tipo === "crater") dibujarCrater(c, 0, 0, d.r, pal, luz);
  else if (d.tipo === "huellas") huellas(c, d, pal, e.px);
  else if (d.tipo === "antena") antena(c, d, pal, luz, e.px);
  else if (d.tipo === "rover") rover(c, d, pal, luz, e.px);
  else roca(c, d, pal, luz, e.px);
}
