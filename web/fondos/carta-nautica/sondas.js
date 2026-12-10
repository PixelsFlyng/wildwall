// La orilla viva de la carta (W5): curvas de sonda que nacen en la costa, se corren hacia afuera y se desvanecen
// (una nueva nace cuando la anterior se va). Van sobre e.costas, que es estable: la fase de cada anillo sale de su
// lugar (la caja redondeada) y de t, nunca del índice ni de cuándo se creó, así afuera de las zonas de un
// reacomodo el movimiento no se reinicia. Solo hacia el agua, a lo sumo 8 px CSS de la costa.
import { recortarZonas } from "../_sdk/wildwall.js";

const PERIODO = 9, LINEAS = 3;

/** Desfase estable de un anillo (0..1), por el lugar de su caja redondeado a 8 px. */
function desfase(costa, px) {
  const p = 8 * px, x = Math.round(costa.caja.x / p), y = Math.round(costa.caja.y / p);
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Anillos por alfa cuantizado (k/20), reusados entre cuadros: un trazo por grupo y sin objetos nuevos por cuadro
const PASOS = 20, grupos = Array.from({ length: PASOS + 1 }, () => ({ costas: [], d: [] }));

function sondas(c, e, t, color, alfa) {
  const px = e.px, mov = e.movBorde, lejos = (4 + 4 * mov) * px;
  c.strokeStyle = color;
  c.lineWidth = 0.8 * px;
  c.lineJoin = "round";
  for (let j = 0; j < LINEAS; j++) {
    for (const g of grupos) { g.costas.length = 0; g.d.length = 0; }
    for (const costa of e.costas) {
      const f = (t / PERIODO + j / LINEAS + desfase(costa, px)) % 1;
      // nace de a poco en la orilla, se aleja y se apaga
      const k = Math.round(Math.min(1, f / 0.12) * (1 - f) * (0.35 + 0.35 * mov) * PASOS);
      if (k <= 0) continue;
      grupos[k].costas.push(costa);
      grupos[k].d.push(1.5 * px + f * lejos);
    }
    for (let k = 1; k <= PASOS; k++) {
      const g = grupos[k];
      if (!g.costas.length) continue;
      // el camino del contexto, no un Path2D por cuadro: cada Path2D deja memoria nativa que el GC tarda en soltar
      c.beginPath();
      for (let m = 0; m < g.costas.length; m++) {
        const p = g.costas[m].puntos, n = g.costas[m].normales, d = g.d[m];
        c.moveTo(p[0] + n[0] * d, p[1] + n[1] * d);
        for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] + n[i] * d, p[i + 1] + n[i + 1] * d);
        c.closePath();
      }
      c.globalAlpha = (k / PASOS) * alfa;
      c.stroke();
    }
  }
  c.globalAlpha = 1;
}

/**
 * Dibuja las sondas vivas con el color de las líneas. Afuera de las zonas de un reacomodo van enteras; adentro,
 * se apagan en salir, no están en crecer (la costa de e.costas es la de antes) y vuelven en volver.
 */
export function dibujarSondas(e, t, color) {
  if (!(e.movBorde > 0) || !e.costas?.length) return;
  const c = e.ctx, r = e.reacomodo;
  c.save();
  const enTanda = r.zonas.length > 0 && (r.etapa === "salir" || r.etapa === "crecer" || r.etapa === "volver");
  if (!enTanda) sondas(c, e, t, color, 1);
  else {
    c.save(); recortarZonas(c, r.zonas, e.ancho, e.alto, true); sondas(c, e, t, color, 1); c.restore();
    const a = r.etapa === "salir" ? 1 - r.suave : r.etapa === "volver" ? r.suave : 0;
    if (a > 0.003) { recortarZonas(c, r.zonas, e.ancho, e.alto, false); sondas(c, e, t, color, a); }
  }
  c.restore();
}
