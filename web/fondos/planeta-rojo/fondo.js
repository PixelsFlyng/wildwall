// Planeta rojo: una superficie de óxido vista desde arriba. Los íconos son mesetas con ladera sombreada
// según el ángulo de la luz y el núcleo de óxido oscuro bajo el nombre; afuera, cráteres, rocas, huellas,
// una antena y un rover; de noche, las luces de una estación lejana. El borde: polvo que baja por la ladera.
// Paleta: [suelo, polvo, meseta, núcleo, luces].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, camino, pintarNucleo } from "../_sdk/wildwall.js";
import { mezclar, conAlfa } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { pintarSuelo, luzDe } from "./suelo.js";
import { sembrarRocas, pintarRoca, LADERA_CSS } from "./rocas.js";
import { crearPolvo, ubicarEstacion } from "./polvo.js";

const NUCLEO = { k: 6, F: 14 };
const SOMBRA_CSS = 8;
const polvo = crearPolvo();
let ult = {}, estacion = null;

/** La tierra del campo de ahora, en la caja (o toda). */
const tierra = (e, nivel, caja) => camino(anillos(e.campo, nivel, caja));

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 16 * e.px,
    ruido: { escala: 0.015 / e.px, amplitud: 18 * e.px },
  }),

  preparar(e, v, r) {
    ult = v;
    const tapada = estacion && r.zonas?.some((z) => estacion.x > z.x - 30 * e.px && estacion.x < z.x + z.w + 30 * e.px && estacion.y > z.y - 30 * e.px && estacion.y < z.y + z.h + 30 * e.px);
    if (r.etapa === "quieto" || tapada) estacion = ubicarEstacion(e, (e.semilla % 9973) + (tapada ? r.n * 31 : 0));
  },

  pintarBase(c, e, v, pal, caja) {
    const [suelo, polvoC, meseta, nucleo] = pal, px = e.px, luz = luzDe(v);
    pintarSuelo(c, e, v, pal, caja);
    if (!e.campo) return;
    const pie = tierra(e, 0, caja), canto = tierra(e, -LADERA_CSS * px, caja);
    // sombra que la meseta proyecta sobre el suelo, del lado contrario a la luz
    c.save();
    c.translate(-luz.lx * SOMBRA_CSS * px, -luz.ly * SOMBRA_CSS * px);
    c.fillStyle = conAlfa("#000000", 0.38);
    c.fill(pie);
    c.restore();
    // ladera en sombra, ladera iluminada (el canto corrido hacia la luz) y la meseta encima
    c.fillStyle = mezclar(mezclar(meseta, suelo, 0.55), "#000000", 0.15);
    c.fill(pie);
    c.save();
    c.clip(pie);
    c.translate(luz.lx * LADERA_CSS * px, luz.ly * LADERA_CSS * px);
    c.fillStyle = mezclar(meseta, polvoC, 0.5);
    c.fill(canto);
    c.restore();
    c.fillStyle = meseta;
    c.fill(canto);
    // las manchas del suelo, muy suaves, también arriba de la meseta (el núcleo las tapa)
    c.save();
    c.clip(canto);
    pintarSuelo(c, e, v, pal, caja, 0.16);
    c.restore();
    c.strokeStyle = conAlfa(mezclar(meseta, "#ffffff", 0.35), 0.45);
    c.lineWidth = 1 * px;
    c.stroke(canto);
    pintarNucleo(c, e, nucleo, NUCLEO, 1, caja);
  },

  // Mientras la meseta crece: el suelo y la tierra lisa del color del núcleo (sin franjas que barran el suelo).
  pintarLiviana(c, e, v, pal, caja) {
    pintarSuelo(c, e, v, e.paleta, caja);
    if (e.noche > 0) pintarSuelo(c, e, v, e.paletaNoche, caja, e.noche);
    if (!e.campo) return;
    c.fillStyle = pal[3];
    c.fill(tierra(e, 0, caja));
  },

  sembrar: (e, v, region, azar, otras) => sembrarRocas(e, v, region, azar, otras, NUCLEO),
  pintarDeco: (c, e, d, pal, alfa, escala) => pintarRoca(c, e, d, pal, alfa, escala, luzDe(ult)),

  borde(c, e, v, t, mov, alfa) { polvo.dibujarBorde(c, e, t, mov, alfa, e.paletaActual); },

  animar(c, e, v, t) {
    const pal = e.paletaActual;
    polvo.dibujarEstacion(c, e, t, pal, estacion);
    polvo.dibujarAire(c, e, v, t, pal);
    polvo.dibujarNubes(c, e, t, pal);
  },

  puntero(e, x, y, dentro) { if (dentro && e.reacciones.puntero) polvo.puntero(e, x, y); },
  clic(e, x, y) { if (e.reacciones.clic) polvo.clic(x, y); },
  config(e, v) { ult = v; },
});
