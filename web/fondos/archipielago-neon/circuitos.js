// Decoraciones de las placas: pistas de circuito con su pad (algunas con un faro que titila) y chips.
// Siempre sobre la tierra y lejos de la zona calma. Coordenadas relativas al centro (x, y) de cada una.
import { muestrear, enCalma, sembrar } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

const PASO_CSS = 30; // un intento cada 30×30 px CSS, ajustado por "circuitos"

/** ¿Todos los puntos (absolutos) caen sobre la tierra, a `borde` de la costa y fuera de la calma? */
function libres(e, puntos, borde) {
  for (let i = 0; i < puntos.length; i += 2) {
    const x = puntos[i], y = puntos[i + 1];
    if (!(muestrear(e.campo, x, y) < -borde) || enCalma(e, x, y, 7 * e.px)) return false;
  }
  return true;
}

function crearPista(e, x, y, azar) {
  const px = e.px, dir = azar.entero(0, 3) * (Math.PI / 2), giro = dir + (azar.sig() < 0.5 ? -1 : 1) * (Math.PI / 4);
  const l1 = azar.entre(10, 30) * px, l2 = azar.entre(6, 18) * px;
  const x1 = Math.cos(dir) * l1, y1 = Math.sin(dir) * l1;
  const x2 = x1 + Math.cos(giro) * l2, y2 = y1 + Math.sin(giro) * l2;
  const cx = x2 / 2, cy = y2 / 2;
  const rel = [-cx, -cy, x1 - cx, y1 - cy, x2 - cx, y2 - cy];
  const abs = [x, y, x + x1 / 2, y + y1 / 2, x + x1, y + y1, x + (x1 + x2) / 2, y + (y1 + y2) / 2, x + x2, y + y2];
  if (!libres(e, abs, 6 * px)) return null;
  const rad = Math.max(...[0, 2, 4].map((i) => Math.hypot(rel[i], rel[i + 1]))) + 4 * px;
  return { tipo: "pista", x: x + cx, y: y + cy, rad, rel, faro: azar.sig() < 0.3, fase: azar.entre(0, Math.PI * 2), vel: azar.entre(0.6, 1.6) };
}

function crearChip(e, x, y, azar) {
  const px = e.px, lado = azar.entre(7, 13) * px, m = lado * 0.5 + 4 * px;
  if (!libres(e, [x, y, x - m, y - m, x + m, y - m, x - m, y + m, x + m, y + m], 4 * px)) return null;
  return { tipo: "chip", x, y, rad: lado * 0.75 + 4 * px, lado, patas: azar.entero(2, 4), faro: false };
}

/** Siembra decoraciones en `region`. Con `soloDentro`, cada una cae entera en una zona. */
export function sembrarCircuitos(e, v, region, azar, otras, soloDentro) {
  const k = v.circuitos / 100;
  if (!e.campo || k <= 0) return [];
  return sembrar({
    region, azar, otras, soloDentro, separacion: 3 * e.px, tope: 500,
    paso: (PASO_CSS * e.px) / Math.sqrt(k),
    crear: (x, y, a) => (a.sig() < 0.78 ? crearPista(e, x, y, a) : crearChip(e, x, y, a)),
  });
}

/** Dibuja una decoración con opacidad `alfa` y escala `escala` (0,6 a 1 al salir y al volver). */
export function dibujarCircuito(c, d, pal, px, alfa = 1, escala = 1) {
  const [, placa, neonA, neonB] = pal;
  c.save();
  c.translate(d.x, d.y);
  if (escala !== 1) c.scale(escala, escala);
  c.globalAlpha *= alfa;
  c.lineWidth = 1.2 * px;
  c.lineCap = "round"; c.lineJoin = "round";
  if (d.tipo === "pista") {
    const p = d.rel;
    c.strokeStyle = conAlfa(neonB, 0.5);
    c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.stroke();
    c.fillStyle = conAlfa(neonB, 0.7);
    c.beginPath(); c.arc(p[0], p[1], 1.6 * px, 0, Math.PI * 2); c.fill();
    c.strokeStyle = conAlfa(d.faro ? neonA : neonB, 0.75);
    c.beginPath(); c.arc(p[4], p[5], 2.6 * px, 0, Math.PI * 2); c.stroke();
  } else {
    const s = d.lado, h = s / 2;
    c.fillStyle = mezclar(placa, neonA, 0.14);
    c.strokeStyle = conAlfa(neonA, 0.55);
    c.beginPath(); c.rect(-h, -h, s, s); c.fill(); c.stroke();
    c.strokeStyle = conAlfa(neonB, 0.45);
    c.beginPath();
    for (let i = 0; i < d.patas; i++) {
      const t = -h + ((i + 1) * s) / (d.patas + 1);
      c.moveTo(t, -h); c.lineTo(t, -h - 3 * px);
      c.moveTo(t, h); c.lineTo(t, h + 3 * px);
    }
    c.stroke();
    c.fillStyle = conAlfa(neonB, 0.6);
    c.fillRect(-h + 1.5 * px, -h + 1.5 * px, 1.6 * px, 1.6 * px);
  }
  c.restore();
}
