// El borde animado del cosmos: el anillo de polvo gira muy lento y titila. Son chispas pegadas a la costa (a 2 a 9 px
// afuera) que se corren sobre ella con el reloj; su lugar sale del largo de la costa (estable) y de un hash, nunca
// del número de reacomodo, así no se reinician. Nunca entran al núcleo (factorCalma).
import { puntoEn, factorCalma, hash01 } from "../_sdk/wildwall.js";
import { mezclar } from "../../comun/color.js";

const SEPARACION = 12, TOPE = 260, TAU = Math.PI * 2;
const azar01 = (x) => { const s = Math.sin(x * 12.9898) * 43758.5453; return s - Math.floor(s); };

export function bordeCosmos(c, e, v, t, mov, alfa) {
  if (v.polvo <= 0) return;
  const px = e.px, pal = e.paletaActual, fuerza = (0.45 + 0.55 * mov) * (0.4 + 0.6 * (v.polvo / 100));
  const colores = [pal[4], mezclar(pal[4], pal[1], 0.5), mezclar(pal[4], pal[2], 0.5)];
  const giro = 5 + 14 * mov; // px por segundo
  for (const costa of e.costas) {
    const largo = costa.largo, n = Math.min(TOPE, Math.floor(largo / (SEPARACION * px)));
    if (n < 4) continue;
    const paso = largo / n, semilla = hash01(costa.id) * 1000;
    for (let i = 0; i < n; i++) {
      const h = azar01(semilla + i * 1.37);
      const p = puntoEn(costa, i * paso + giro * px * t + h * paso);
      const dist = (2 + 7 * azar01(h * 91.7 + 3)) * px;
      const x = p.x + p.nx * dist, y = p.y + p.ny * dist;
      if (x < -4 || y < -4 || x > e.ancho + 4 || y > e.alto + 4) continue;
      const brilla = Math.pow(0.5 + 0.5 * Math.sin(t * (0.7 + 1.6 * h) + h * TAU * 5), 3);
      const a = alfa * fuerza * brilla * factorCalma(e, x, y);
      if (a < 0.03) continue;
      const s = (1.4 + 1.3 * h) * px;
      c.globalAlpha = Math.min(1, a);
      c.fillStyle = colores[i % 3];
      c.fillRect(x - s / 2, y - s / 2, s, s);
      c.globalAlpha = Math.min(1, a) * 0.25; c.fillRect(x - s, y - s, s * 2, s * 2);
    }
  }
}
