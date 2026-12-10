// El borde animado de la pradera: la mancha de color de la orilla se corre y vuelve como acuarela húmeda. Dos
// pasadas de aguada (una ancha y tenue, apilada en tres capas para que no tenga un corte duro, y otra más fina) siguen
// la costa del lado del agua con un corrimiento que sale del reloj y de la posición (nunca del reacomodo), con un
// ciclo de 6 a 14 s. Los tramos cerca del núcleo de un ícono no se trazan (se calculan una vez por costa, que es estable).
import { ondularPuntos, enNucleo } from "../_sdk/wildwall.js";
import { conAlfa, mezclar, oscurecer } from "../../comun/color.js";
import { NUCLEO } from "./acuarela.js";

const libres = new WeakMap(); // costa → por cada distancia, qué puntos están lejos del núcleo

function lejos(e, costa, fuera) {
  let porDistancia = libres.get(costa);
  if (!porDistancia || porDistancia.px !== e.px) libres.set(costa, porDistancia = { px: e.px, m: new Map() });
  if (!porDistancia.m.has(fuera)) {
    const { puntos, normales } = costa, ok = new Uint8Array(puntos.length / 2);
    for (let i = 0; i < ok.length; i++) ok[i] = enNucleo(e, puntos[i * 2] + normales[i * 2] * fuera, puntos[i * 2 + 1] + normales[i * 2 + 1] * fuera, 4 * e.px, NUCLEO) ? 0 : 1;
    porDistancia.m.set(fuera, ok);
  }
  return porDistancia.m.get(fuera);
}

/** La costa ondulada y corrida `fuera` px por su normal (hacia el agua), sin los tramos cerca del núcleo. */
function trazo(e, costa, t, amp, escala, periodo, fuera) {
  const p = ondularPuntos(costa, t, amp, escala, periodo), nor = costa.normales, ok = lejos(e, costa, fuera), camino = new Path2D();
  const n = ok.length, hueco = ok.indexOf(0);
  let abierto = false;
  // Con hueco, se arranca justo después de él: así el tramo del final y el del principio de la lista quedan unidos.
  for (let k = 0; k < n; k++) {
    const i = hueco < 0 ? k : (hueco + 1 + k) % n;
    if (!ok[i]) { abierto = false; continue; }
    const x = p[i * 2] + nor[i * 2] * fuera, y = p[i * 2 + 1] + nor[i * 2 + 1] * fuera;
    if (abierto) camino.lineTo(x, y); else camino.moveTo(x, y);
    abierto = true;
  }
  if (hueco < 0 && abierto) camino.closePath();
  return camino;
}

export function bordeAcuarela(c, e, t, mov, alfa) {
  const px = e.px, pal = e.paletaActual, amp = (2 + 4 * mov) * px, periodo = 14 - 8 * mov, escala = 0.012 / px;
  const mancha = mezclar(pal[3], pal[4], 0.4), linea = oscurecer(pal[1], 0.3);
  c.globalAlpha = alfa;
  c.lineJoin = "round";
  for (const costa of e.costas) {
    const ancha = trazo(e, costa, t, amp, escala, periodo, 7 * px);
    for (const [ancho, a] of [[22, 0.1], [15, 0.14], [8, 0.18]]) { c.strokeStyle = conAlfa(mancha, a); c.lineWidth = ancho * px; c.stroke(ancha); }
    c.strokeStyle = conAlfa(linea, 0.55); c.lineWidth = 2.2 * px;
    c.stroke(trazo(e, costa, t + periodo * 0.5, amp * 0.8, escala * 1.4, periodo, 4 * px));
  }
}
