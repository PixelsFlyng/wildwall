// Ejemplo de islas (W2): un fondo mínimo hecho con el esqueleto. Agua lisa, tierra con su núcleo (la parte
// honda de la isla, del color legible para los nombres, sin cuadrado), puntitos como decoración y una orilla
// que se ondula. Es la referencia de los fondos de fábrica y el control negativo de la medición `cuadrado`.
// Paleta: [agua, tierra, núcleo, orilla, puntitos].
import { crearFondoDeIslas } from "./fabrica.js";
import { crearCapa, anillos, camino, sembrar, muestrear, enNucleo, pintarNucleo, borrarNucleo, ondular } from "./wildwall.js";
import manifiesto from "./ejemplo-islas.json" with { type: "json" };

const NUCLEO = { k: 6, F: 14 };
let capaBorde = null;

/** La tierra del campo de ahora (en "crecer" es el que crece; e.costas sigue siendo la de antes). */
const tierra = (e, caja) => camino(anillos(e.campo, 0, caja));

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e, v) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 14 * e.px,
    // ≥ 10 px CSS y con ondas cortas: el borde del núcleo no corre paralelo a una columna de íconos
    ruido: { escala: 0.016 / e.px, amplitud: (16 + v.rugosidad * 0.16) * e.px },
  }),

  pintarBase(c, e, v, pal, caja) {
    c.fillStyle = pal[0];
    c.fillRect(0, 0, e.ancho, e.alto);
    if (!e.campo) return;
    const p = tierra(e, caja);
    c.fillStyle = pal[1];
    c.fill(p);
    pintarNucleo(c, e, pal[2], NUCLEO, 1, caja);
    c.strokeStyle = pal[3];
    c.lineWidth = 1.5 * e.px;
    c.stroke(p);
  },

  // Mientras la isla crece, la tierra va lisa del color del núcleo: si la franja clara barriera el agua cuadro
  // a cuadro, cada píxel iría de oscuro a claro y a oscuro otra vez (se ve a saltos). Vuelve al fundirse.
  pintarLiviana(c, e, v, pal, caja) {
    c.fillStyle = pal[0];
    c.fillRect(0, 0, e.ancho, e.alto);
    if (!e.campo) return;
    const p = tierra(e, caja);
    c.fillStyle = pal[2];
    c.fill(p);
    c.strokeStyle = pal[3];
    c.lineWidth = 1.5 * e.px;
    c.stroke(p);
  },

  sembrar(e, v, region, azar, otras) {
    const paso = (60 - v.puntitos * 0.4) * e.px;
    return sembrar({
      region, azar, paso, otras, soloDentro: true, separacion: 2 * e.px,
      crear: (x, y) => {
        const rad = (1.5 + azar.sig() * 2) * e.px;
        return muestrear(e.campo, x, y) < -4 * e.px && !enNucleo(e, x, y, rad + 2 * e.px, NUCLEO) ? { x, y, rad } : null;
      },
    });
  },

  pintarDeco(c, e, d, pal, alfa, escala) {
    c.globalAlpha = alfa;
    c.fillStyle = pal[4];
    c.beginPath(); c.arc(d.x, d.y, d.rad * escala, 0, Math.PI * 2); c.fill();
  },

  // La orilla ondulada se dibuja en una capa aparte y se le borra el núcleo: nunca entra bajo un ícono.
  borde(c, e, v, t, mov, alfa) {
    if (!capaBorde || capaBorde.canvas.width !== e.ancho || capaBorde.canvas.height !== e.alto) capaBorde = crearCapa(e.ancho, e.alto);
    const k = capaBorde.ctx, amp = (2 + 4 * mov) * e.px, periodo = 14 - 8 * mov;
    k.clearRect(0, 0, e.ancho, e.alto);
    k.strokeStyle = e.paletaActual[3];
    k.lineWidth = 2 * e.px;
    for (const costa of e.costas) k.stroke(ondular(costa, t, amp, 0.02 / e.px, periodo));
    borrarNucleo(k, e, NUCLEO);
    c.globalAlpha = alfa * 0.9;
    c.drawImage(capaBorde.canvas, 0, 0);
  },
});
