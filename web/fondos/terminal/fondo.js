// Terminal: pantalla de fósforo. Negro con líneas de escaneo tenues y una lluvia de caracteres que pasa
// por detrás de las islas; cada isla es una forma orgánica lisa con un contorno de caracteres que recorre
// un cursor de escaneo. El juego de caracteres sale de la paleta (Binario, Símbolos, Hexadecimal).
// Paleta: [fondo, isla, fósforo, tenue, aviso].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, camino } from "../_sdk/wildwall.js";
import { mezclar, conAlfa } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { juegoDe, atlasDe } from "./glifos.js";
import { pintarContorno, dibujarBorde } from "./contorno.js";
import { crearLluvia, ubicarAviso } from "./lluvia.js";

const NUCLEO = { k: 6, F: 14 };
const lluvia = crearLluvia();
let juego = "01", aviso = null;

const brilloDe = (v) => 0.45 + 1.1 * ((v.fosforo ?? 60) / 100);
const escaneoDe = (v) => ((v.escaneo ?? 40) / 100) * 0.1;

/** El color de la base en (x, y), sin las islas: fondo, viñeta y el promedio de las líneas de escaneo. */
function colorBase(e, v, pal, x, y) {
  const [fondo, , fosforo, tenue] = pal, k = Math.hypot(x - e.ancho / 2, y - e.alto / 2) / (Math.hypot(e.ancho, e.alto) / 2);
  let c;
  if (k < 0.7) c = mezclar(fondo, tenue, 0.55 - (0.43 * k) / 0.7);
  else {
    const u = Math.min(1, (k - 0.7) / 0.3), a = 0.12 * (1 - u) + 0.35 * u;
    c = mezclar(mezclar(fondo, "#000000", a), tenue, 0.12 * (1 - u));
  }
  return mezclar(c, fosforo, escaneoDe(v) / 3);
}
const tierra = (e, caja) => camino(anillos(e.campo, 0, caja));

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 14 * e.px,
    ruido: { escala: 0.016 / e.px, amplitud: 16 * e.px },
  }),

  iniciar(e) { juego = juegoDe(e, manifiesto); },

  preparar(e, v, r) {
    juego = juegoDe(e, manifiesto);
    const tapado = aviso && r.zonas?.some((z) => aviso.x < z.x + z.w + 260 * e.px && z.x < aviso.x + 260 * e.px && aviso.y < z.y + z.h + 80 * e.px && z.y < aviso.y + 80 * e.px);
    if (r.etapa === "quieto" || tapado || !aviso) aviso = ubicarAviso(e);
  },

  pintarBase(c, e, v, pal, caja) {
    const [fondo, isla, fosforo, tenue] = pal, px = e.px, W = e.ancho, H = e.alto;
    c.fillStyle = fondo;
    c.fillRect(0, 0, W, H);
    // viñeta de tubo: un poco más claro al centro
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, conAlfa(tenue, 0.55)); g.addColorStop(0.7, conAlfa(tenue, 0.12)); g.addColorStop(1, conAlfa("#000000", 0.35));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // líneas de escaneo (en el agua: la isla va lisa encima)
    const a = escaneoDe(v);
    if (a > 0) {
      const paso = Math.max(2, Math.round(3 * px)), y0 = caja ? Math.floor(caja.y / paso) * paso : 0, y1 = caja ? caja.y + caja.h : H;
      const x0 = caja ? caja.x : 0, w = caja ? caja.w : W;
      c.fillStyle = conAlfa(fosforo, a);
      for (let y = y0; y < y1; y += paso) c.fillRect(x0, y, w, Math.max(1, Math.round(px)));
    }
    if (!e.campo) return;
    const p = tierra(e, caja);
    c.fillStyle = isla;
    c.fill(p);
    c.strokeStyle = conAlfa(mezclar(isla, fosforo, 0.6), 0.7);
    c.lineWidth = 1 * px;
    c.stroke(p);
    pintarContorno(c, e, atlasDe(e, juego, fosforo), brilloDe(v), caja);
  },

  pintarLiviana(c, e, v, pal, caja) {
    c.fillStyle = pal[0];
    c.fillRect(0, 0, e.ancho, e.alto);
    if (!e.campo) return;
    c.fillStyle = pal[1];
    c.fill(tierra(e, caja));
  },

  borde(c, e, v, t, mov, alfa) {
    const pal = e.paletaActual;
    dibujarBorde(c, e, t, mov, alfa, atlasDe(e, juego, pal[2]), brilloDe(v), (x, y) => colorBase(e, v, pal, x, y));
  },

  animar(c, e, v, t) {
    const pal = e.paletaActual, brillo = brilloDe(v);
    lluvia.dibujarLluvia(c, e, v, t, atlasDe(e, juego, pal[2]), brillo, aviso);
    lluvia.dibujarAviso(c, e, t, aviso, pal[2], pal[4], brillo);
    lluvia.dibujarLineas(c, e, t, pal[2], brillo);
  },

  clic(e, x, y) { if (e.reacciones.clic) lluvia.clic(x, y); },
  config(e, v, cambios) { if (cambios.has("paleta")) juego = juegoDe(e, manifiesto); },
});
