// La orilla viva del mapa (W5): las tres rayitas de agua paralelas a la costa van y vienen (ciclo de 10 s) y
// una línea fina pegada a la costa respira. Las líneas base son contornos del campo de dibujo y cada punto se
// corre por su normal (hacia el agua) según t y su posición, nunca según su índice: afuera de las zonas de un
// reacomodo, el mismo contorno da el mismo dibujo y el movimiento no se reinicia.
import { anillos, muestrear } from "../_sdk/wildwall.js";
import { patronCortado } from "./etapas.js";

const TAU = Math.PI * 2, PERIODO = 10, ONDA = 0.014; // la fase cambia con la posición: ondas de ~450 px CSS
// Nivel de cada línea (px CSS desde la costa), alfa, grosor y atraso de su fase: la de la costa y las tres de agua
const LINEAS = [
  { nivel: 1, alfa: 0.42, grosor: 0.7, atraso: 0 },
  { nivel: 5.5, alfa: 0.55, grosor: 0.9, atraso: 0.9 },
  { nivel: 12, alfa: 0.36, grosor: 0.75, atraso: 1.8 },
  { nivel: 19.5, alfa: 0.3, grosor: 0.6, atraso: 2.7, cortada: true },
];

/** Normales de un anillo hacia el agua (lo vota en el campo con unos pocos puntos) y seno y coseno de su fase. */
function preparar(p, campo, px) {
  const n = p.length / 2, nor = new Float32Array(p.length), sen = new Float32Array(n), cos = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = ((i - 1 + n) % n) * 2, b = ((i + 1) % n) * 2;
    const tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], l = Math.hypot(tx, ty) || 1;
    nor[i * 2] = ty / l; nor[i * 2 + 1] = -tx / l;
    const f = ((p[i * 2] * 0.8 + p[i * 2 + 1]) * ONDA) / px;
    sen[i] = Math.sin(f); cos[i] = Math.cos(f);
  }
  let votos = 0;
  const paso = Math.max(1, Math.floor(n / 8)), d = campo.celda;
  for (let i = 0; i < n; i += paso)
    votos += Math.sign(muestrear(campo, p[i * 2] + nor[i * 2] * d, p[i * 2 + 1] + nor[i * 2 + 1] * d)
      - muestrear(campo, p[i * 2] - nor[i * 2] * d, p[i * 2 + 1] - nor[i * 2 + 1] * d));
  if (votos < 0) for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  return { puntos: p, nor, sen, cos };
}

/** Las líneas base de la orilla (contornos de `cd` a cada nivel, con sus normales y fases). */
export function prepararOrilla(cd, px) {
  if (!cd) return [];
  return LINEAS.map((l) => anillos(cd, l.nivel * px).filter((p) => p.length >= 8).map((p) => preparar(p, cd, px)));
}

let patron = null, clavePatron = "";

/**
 * Dibuja la orilla viva en `c` con la tinta y el alfa dados. `mov` (0..1, e.movBorde) escala la amplitud
 * (2 a 6 px CSS). Las líneas solo se corren hacia el agua: nunca entran a la tierra.
 */
export function dibujarOrilla(c, orilla, t, mov, tinta, px, alfa) {
  if (!orilla.length || alfa <= 0.003 || !(mov > 0)) return;
  const amp = (2 + 4 * mov) * px, w = (TAU * t) / PERIODO;
  c.save();
  c.lineJoin = "round";
  orilla.forEach((lista, l) => {
    const def = LINEAS[l];
    // la de la costa respira hasta 2 px; las de agua van y vienen toda la amplitud, cada una un poco atrasada
    const a = (l === 0 ? (1 + mov) * px : amp) / 2, sw = Math.sin(w - def.atraso), cw = Math.cos(w - def.atraso);
    // el camino del contexto, no un Path2D por cuadro: cada Path2D deja memoria nativa que el GC tarda en soltar
    c.beginPath();
    for (const { puntos: p, nor, sen, cos } of lista) {
      for (let i = 0, n = sen.length; i < n; i++) {
        // sin(w − atraso + fase) por la suma de ángulos: sin trigonometría por punto en cada cuadro
        const d = a * (1 + sen[i] * cw + cos[i] * sw), x = p[i * 2] + nor[i * 2] * d, y = p[i * 2 + 1] + nor[i * 2 + 1] * d;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
    }
    if (def.cortada) {
      const clave = tinta + px;
      if (clave !== clavePatron) { clavePatron = clave; patron = patronCortado(c, tinta, 3.5 * px); }
      c.strokeStyle = patron;
    } else c.strokeStyle = tinta;
    c.globalAlpha = def.alfa * alfa;
    c.lineWidth = def.grosor * px;
    c.stroke();
  });
  c.restore();
}
