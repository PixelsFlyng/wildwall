// El borde animado del jardín: los surcos que rodean la isla se ondulan como arena rastrillada (ciclo de 6 a 14 s).
// Son dos surcos pegados a la costa (en la costa y a 6 px afuera) que se corren por su normal con un ruido que cambia
// con el tiempo; todo sale del reloj y de la posición, así no se reinicia al reacomodar. Los tramos que quedarían
// cerca del núcleo de un ícono no se trazan (se calculan una vez por costa, que es estable).
import { ondularPuntos, enNucleo } from "../_sdk/wildwall.js";
import { conAlfa, aclarar, oscurecer } from "../../comun/color.js";
import { NUCLEO } from "./jardin.js";

const libres = new WeakMap(); // costa → por cada distancia, qué puntos están lejos del núcleo

function lejos(e, costa, fuera) {
  let porDistancia = libres.get(costa);
  if (!porDistancia || porDistancia.px !== e.px) libres.set(costa, porDistancia = { px: e.px, m: new Map() });
  if (!porDistancia.m.has(fuera)) {
    const { puntos, normales } = costa, ok = new Uint8Array(puntos.length / 2);
    for (let i = 0; i < ok.length; i++) ok[i] = enNucleo(e, puntos[i * 2] + normales[i * 2] * fuera, puntos[i * 2 + 1] + normales[i * 2 + 1] * fuera, 2 * e.px, NUCLEO) ? 0 : 1;
    porDistancia.m.set(fuera, ok);
  }
  return porDistancia.m.get(fuera);
}

/** La costa ondulada y corrida `fuera` px por su normal, sin los tramos cerca del núcleo. */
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

export function bordeZen(c, e, t, mov, alfa) {
  const px = e.px, pal = e.paletaActual, amp = (1.5 + 3.5 * mov) * px, periodo = 14 - 8 * mov, escala = 0.02 / px;
  c.globalAlpha = alfa;
  c.lineJoin = "round";
  for (const costa of e.costas) {
    for (const [fuera, sombra, luz] of [[0, 3, 1.2], [6 * px, 2.2, 0.9]]) {
      const p = trazo(e, costa, t + fuera, amp, escala, periodo, fuera);
      c.save(); c.translate(0.7 * px, 0.9 * px);
      c.strokeStyle = conAlfa(oscurecer(pal[1], 0.3), 0.9); c.lineWidth = sombra * px; c.stroke(p);
      c.restore();
      c.strokeStyle = conAlfa(aclarar(pal[0], 0.5), 0.85); c.lineWidth = luz * px; c.stroke(p);
    }
  }
}
