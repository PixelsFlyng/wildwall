// Decoraciones de Circuito: chips con patas, componentes chicos de dos pads y su rótulo de serigrafía
// genérico ("U3", "R12"). Van sobre la placa libre, lejos de las islas.
import { sembrar, muestrear } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

const FUENTE = 'Consolas, "Cascadia Mono", monospace';

/** Decoraciones para `region` (W2). */
export function sembrarChips(e, v, region, azar, otras) {
  const px = e.px, cantidad = (v.chips ?? 50) / 100;
  if (cantidad <= 0) return [];
  let n = 1;
  return sembrar({
    region, azar, otras, paso: (150 - 90 * cantidad) * px, separacion: 8 * px,
    crear: (x, y) => {
      const chip = azar.sig() < 0.45;
      const w = (chip ? 18 + 26 * azar.sig() : 6 + 3 * azar.sig()) * px, h = (chip ? 12 + 14 * azar.sig() : 3 + azar.sig()) * px;
      const rad = Math.hypot(w, h) / 2 + (chip ? 11 : 9) * px;
      if (muestrear(e.campo, x, y) < rad + 14 * px) return null;
      const giro = azar.sig() < 0.5 ? 0 : Math.PI / 2;
      return { x, y, rad, w, h, giro, tipo: chip ? "chip" : "pieza", rotulo: `${chip ? "U" : azar.elegir(["R", "C", "L"])}${n++ + azar.entero(0, 40)}` };
    },
  });
}

/** Dibuja un chip o una pieza chica, con su alfa y su escala (la de llegar o irse). */
export function pintarChip(c, e, d, pal, alfa, escala) {
  const [placa, pistas, , claro] = pal, px = e.px;
  c.globalAlpha = alfa;
  c.translate(d.x, d.y);
  c.rotate(d.giro);
  c.scale(escala, escala);
  const w = d.w, h = d.h;
  if (d.tipo === "chip") {
    const patas = Math.max(2, Math.floor(w / (4 * px)));
    c.fillStyle = conAlfa(mezclar(pistas, claro, 0.5), 0.8);
    for (let k = 0; k < patas; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / patas - 0.9 * px;
      c.fillRect(x, -h / 2 - 3.2 * px, 1.8 * px, 3.2 * px);
      c.fillRect(x, h / 2, 1.8 * px, 3.2 * px);
    }
    c.fillStyle = conAlfa("#000000", 0.35);
    c.fillRect(-w / 2 + 2 * px, -h / 2 + 2 * px, w, h);
    c.fillStyle = mezclar(placa, "#000000", 0.45);
    c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = conAlfa(claro, 0.25);
    c.lineWidth = 1 * px;
    c.strokeRect(-w / 2 + 0.5 * px, -h / 2 + 0.5 * px, w - px, h - px);
    c.fillStyle = conAlfa(claro, 0.35);
    c.beginPath(); c.arc(-w / 2 + 3.5 * px, -h / 2 + 3.5 * px, 1.2 * px, 0, Math.PI * 2); c.fill();
  } else {
    c.fillStyle = conAlfa(mezclar(pistas, claro, 0.5), 0.75);
    c.fillRect(-w / 2 - 2 * px, -h / 2 - 0.5 * px, 2.5 * px, h + px);
    c.fillRect(w / 2 - 0.5 * px, -h / 2 - 0.5 * px, 2.5 * px, h + px);
    c.fillStyle = mezclar(placa, claro, 0.3);
    c.fillRect(-w / 2 + 0.5 * px, -h / 2, w - px, h);
  }
  c.rotate(-d.giro);
  c.font = `${Math.round(7 * px)}px ${FUENTE}`;
  c.textAlign = "center";
  c.textBaseline = "top";
  c.fillStyle = conAlfa(claro, 0.45);
  c.fillText(d.rotulo, 0, (d.giro ? w : h) / 2 + 4 * px);
}
