// Circuito: una placa vista de cerca. Pistas rectas y a 45° con sus vías, chips y componentes chicos; cada
// isla es un parche de cobre liso con una pista que lo rodea, y las pistas de la placa se cortan antes de
// tocarlo. El borde: pulsos de luz que dan la vuelta por esa pista. El color del pulso sale de la paleta.
// Paleta: [placa, pistas, isla, claro (vías y serigrafía), pulso].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, camino, crearCapa, crearAzar, enNucleo } from "../_sdk/wildwall.js";
import { mezclar, conAlfa } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { trazar, cortar, pintarPistas, GRILLA_CSS } from "./pistas.js";
import { crearPulsos, ANILLO_CSS } from "./pulsos.js";
import { sembrarChips, pintarChip } from "./chips.js";

const NUCLEO = { k: 6, F: 14 };
const COSTURA_CSS = 4.5;
const pulsos = crearPulsos();
const placas = new Map(); // clave → canvas de la placa sola (sin pistas ni islas)
let red = { tramos: [], vias: [] }, cuantas = 0;

const tierra = (e, nivel, caja) => camino(anillos(e.campo, nivel, caja));

/** La placa sola para una paleta: máscara de soldadura con manchas suaves, grilla de puntos y viñeta. */
function placa(e, pal) {
  const clave = [e.ancho, e.alto, e.semilla, pal.join()].join("|");
  let capa = placas.get(clave);
  if (capa) return capa.canvas;
  capa = crearCapa(e.ancho, e.alto);
  const c = capa.ctx, W = e.ancho, H = e.alto, px = e.px, [fondo, pistas, , claro] = pal, azar = crearAzar((e.semilla | 0) + 77);
  c.fillStyle = fondo;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const x = azar.sig() * W, y = azar.sig() * H, r = (120 + 260 * azar.sig()) * px, g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, conAlfa(pistas, 0.05)); g.addColorStop(1, conAlfa(pistas, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const g = GRILLA_CSS * px;
  c.fillStyle = conAlfa(claro, 0.07);
  for (let y = g / 2; y < H; y += g) for (let x = g / 2; x < W; x += g) c.fillRect(x - 0.6 * px, y - 0.6 * px, 1.2 * px, 1.2 * px);
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
  v.addColorStop(0, conAlfa("#000000", 0)); v.addColorStop(1, conAlfa("#000000", 0.35));
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
  placas.set(clave, capa);
  while (placas.size > 2) placas.delete(placas.keys().next().value);
  return capa.canvas;
}

function pintarPlaca(c, e, pal, caja, alfa = 1) {
  const s = placa(e, pal);
  c.globalAlpha = alfa;
  if (!caja) c.drawImage(s, 0, 0);
  else {
    const x = Math.max(0, Math.floor(caja.x) - 1), y = Math.max(0, Math.floor(caja.y) - 1);
    const w = Math.min(e.ancho, Math.ceil(caja.x + caja.w) + 1) - x, h = Math.min(e.alto, Math.ceil(caja.y + caja.h) + 1) - y;
    if (w > 0 && h > 0) c.drawImage(s, x, y, w, h, x, y, w, h);
  }
  c.globalAlpha = 1;
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 14 * e.px,
    ruido: { escala: 0.014 / e.px, amplitud: 16 * e.px },
  }),

  preparar(e, v) {
    const t = trazar(e, v);
    red = cortar(e, t);
    cuantas = t.lista.length;
  },

  pintarBase(c, e, v, pal, caja) {
    const [, pistas, isla, claro] = pal, px = e.px;
    pintarPlaca(c, e, pal, caja);
    pintarPistas(c, e, pal, red, caja);
    if (!e.campo) return;
    // la pista que rodea cada isla
    c.strokeStyle = conAlfa(pistas, 0.55);
    c.lineWidth = 2 * px;
    c.stroke(tierra(e, ANILLO_CSS * px, caja));
    // el parche de cobre, liso, con su canto apenas más claro
    const p = tierra(e, 0, caja);
    c.fillStyle = isla;
    c.fill(p);
    c.strokeStyle = conAlfa(mezclar(isla, claro, 0.4), 0.8);
    c.lineWidth = 1.2 * px;
    c.stroke(p);
    // vías de costura por dentro del canto, lejos del núcleo
    c.fillStyle = conAlfa(mezclar(isla, claro, 0.45), 0.7);
    for (const a of anillos(e.campo, -COSTURA_CSS * px, caja))
      for (let k = 0, resto = 0; k + 3 < a.length; k += 2) {
        const l = Math.hypot(a[k + 2] - a[k], a[k + 3] - a[k + 1]);
        for (resto += l; resto >= 14 * px; resto -= 14 * px) {
          const f = 1 - (resto - 14 * px) / (l || 1), x = a[k] + (a[k + 2] - a[k]) * f, y = a[k + 1] + (a[k + 3] - a[k + 1]) * f;
          if (enNucleo(e, x, y, 1 * px, NUCLEO)) continue;
          c.beginPath(); c.arc(x, y, 1.4 * px, 0, Math.PI * 2); c.fill();
        }
      }
  },

  pintarLiviana(c, e, v, pal, caja) {
    pintarPlaca(c, e, e.paleta, caja);
    if (e.noche > 0) pintarPlaca(c, e, e.paletaNoche, caja, e.noche);
    if (!e.campo) return;
    c.fillStyle = pal[2];
    c.fill(tierra(e, 0, caja));
  },

  sembrar: (e, v, region, azar, otras) => sembrarChips(e, v, region, azar, otras),
  pintarDeco: (c, e, d, pal, alfa, escala) => pintarChip(c, e, d, pal, alfa, escala),

  borde(c, e, v, t, mov, alfa) { pulsos.dibujarBorde(c, e, t, mov, alfa, e.paletaActual); },

  animar(c, e, v, t) {
    const pal = e.paletaActual;
    pulsos.dibujarVias(c, e, pal, red);
    pulsos.dibujarPlaca(c, e, v, t, pal, red, cuantas);
    pulsos.dibujarDisparos(c, e, t, pal, red);
  },

  clic(e, x, y) { if (e.reacciones.clic) pulsos.clic(x, y); },
});
