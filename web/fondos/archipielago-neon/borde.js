// El borde animado del neón: una luz del 15 % del perímetro recorre cada costa (ciclo de 6 a 14 s según el
// movimiento). La posición sale del reloj y del largo de la costa (que es estable), así no se reinicia al reacomodar.
import { puntoEn, factorCalma, hash01 } from "../_sdk/wildwall.js";
import { mezclar } from "../../comun/color.js";

const PASOS_MAX = 40;

export function bordeNeon(c, e, t, mov, alfa) {
  const px = e.px, periodo = 6 + 8 * (1 - mov), pal = e.paletaActual, fuerza = 0.4 + 0.6 * mov;
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  for (const costa of e.costas) {
    const largo = costa.largo;
    if (!(largo > 120 * px)) continue;
    const color = hash01(costa.id) < 0.5 ? pal[2] : pal[3], alma = mezclar(color, "#ffffff", 0.55);
    const vuelta = Math.max(periodo, largo / (220 * px)); // las costas muy largas no corren demasiado rápido
    const s0 = ((t / vuelta + hash01(`f${costa.id}`)) % 1) * largo, len = Math.min(0.15 * largo, 420 * px);
    const pasos = Math.min(PASOS_MAX, Math.max(6, Math.round(len / (10 * px))));
    let a = puntoEn(costa, s0);
    for (let i = 1; i <= pasos; i++) {
      const k = i / pasos, b = puntoEn(costa, s0 + len * k);
      const f = alfa * fuerza * k * k * factorCalma(e, (a.x + b.x) / 2, (a.y + b.y) / 2);
      if (f > 0.02) {
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
        c.globalAlpha = f * 0.4; c.strokeStyle = color; c.lineWidth = 7 * px; c.stroke();
        c.globalAlpha = f; c.strokeStyle = alma; c.lineWidth = 1.8 * px; c.stroke();
      }
      a = b;
    }
  }
}
