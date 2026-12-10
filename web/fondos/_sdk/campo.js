// El campo de un fondo (V2 y W2): lo que pide el fondo, normalizado, y el cálculo con la garantía de calma.
import { campoDistancia, validarExtras } from "./geometria.js";
import { CALMA_CSS, aplicarCalma } from "./calma.js";

export const ALCANCE_CSS = 48;
const BANDA_EXTRAS_CSS = 12;

/** Lo que pide `def.campo(e)` normalizado (o null). Llamarlo con la geometría nueva ya en `e`. */
export function opcionesCampo(def, e) {
  const op = def.campo ? def.campo(e) : null;
  if (!op) return null;
  const amp = op.ruido?.amplitud > 0 ? op.ruido.amplitud : 0;
  const isla = Number.isFinite(op.isla) ? op.isla : null;
  const alcance = Number.isFinite(op.alcance) ? Math.max(0, op.alcance) : (isla ?? 0) + amp + ALCANCE_CSS * e.px;
  const extras = op.extras === undefined ? null : validarExtras(op.extras, e.obstaculos.length, e.px);
  return { ...op, celda: Number.isFinite(op.celda) && op.celda >= 1 ? op.celda : 8, amp, isla, alcance, extras };
}

/** El campo de la geometría `g` (con `base` y `mascara`, solo los nodos marcados). */
export function calcularCampo(e, op, g, base = null, mascara = null) {
  if (!op) return null;
  const campo = campoDistancia(e.ancho, e.alto, op.celda, g.obstaculos, {
    redondeo: op.radio ?? 0, ruido: op.ruido ? { semilla: e.semilla, ...op.ruido } : null, isla: op.isla, base, mascara,
    extras: op.extras, banda: BANDA_EXTRAS_CSS * e.px,
  });
  // La garantía va después de las extras: ninguna muesca le saca tierra a un ícono.
  if (op.isla !== null)
    aplicarCalma(campo, g.calma, {
      mascara, isla: op.isla, amplitud: op.amp, radio: op.radio ?? 0, calma: CALMA_CSS * e.px,
      ruido: op.ruido ? { semilla: e.semilla, escala: op.ruido.escala } : null,
    });
  return campo;
}
