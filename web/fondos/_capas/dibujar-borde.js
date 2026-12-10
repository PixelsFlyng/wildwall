// Capa `borde`: contorno de un terreno (línea, costa, halo, anillos o punteado), quieto o animado.
import { aPath2D } from "../_sdk/wildwall.js";
import { caminos } from "./dibujar-terreno.js";
import { movimientoDe, periodoDe, crearRuidoBorde, prepararAnillo, caminoMovido, pintarLuz } from "./borde-movimiento.js";

/** Los caminos del borde sobre el campo de su terreno: [{path, k}] (k = número de anillo, 0 = la costa). */
export function prepararBorde(e, capa, terreno) {
  const b = { capa, lineas: [], campo: terreno?.campo ?? null, ruido: crearRuidoBorde(e) };
  if (!terreno?.campo) return b;
  const px = e.px, L = terreno.L, sep = capa.separacion * px;
  const niveles = [];
  if (capa.estilo === "costa") for (let k = 0; k <= capa.anillos; k++) niveles.push(k ? L + sep * k : L);
  else if (capa.estilo === "anillos" || capa.estilo === "punteado") for (let k = 0; k < capa.anillos; k++) niveles.push(L + sep * k);
  else niveles.push(L);
  niveles.forEach((nivel, k) => {
    const crudo = caminos(terreno.campo, nivel);
    b.lineas.push({ path: aPath2D(crudo), k, crudo, anillos: null }); // `anillos` se arma la primera vez que hay movimiento
  });
  return b;
}

const animaAlfaDe = (capa) => capa.animado && capa.velocidad > 0;

/** ¿Se dibuja en cada cuadro? */
export const bordeVivo = (capa) => (capa.animado && capa.velocidad > 0) || capa.movimiento > 0;

/** Dibuja el borde. `t` en segundos (0 si está quieto); `pulso` 0..1 lo agranda con el sonido. */
export function pintarBorde(c, e, b, pal, t = 0, pulso = 0) {
  const capa = b.capa, px = e.px, color = pal[capa.color], ancho = capa.ancho * px * (1 + pulso), vivo = animaAlfaDe(capa);
  const vel = capa.velocidad, n = b.lineas.length;
  const mov = movimientoDe(e, capa), periodo = periodoDe(capa), estilo = capa.estiloMovimiento;
  const luz = (linea, w) => {
    if (!(mov > 0 && estilo === "luz")) return;
    linea.anillos ??= linea.crudo.map((a) => prepararAnillo(e, a, b.campo));
    c.setLineDash([]);
    for (const a of linea.anillos) pintarLuz(c, a, t, periodo, linea.k, color, w, capa.opacidad * mov, px);
  };
  c.save();
  c.strokeStyle = color; c.lineCap = "round"; c.lineJoin = "round";
  for (const linea of b.lineas) {
    const { k } = linea;
    let path = linea.path;
    if (mov > 0 && estilo !== "luz") {
      linea.anillos ??= linea.crudo.map((a) => prepararAnillo(e, a, b.campo));
      path = new Path2D();
      for (const a of linea.anillos) path.addPath(caminoMovido(a, estilo, t, mov, px, periodo, k, b.ruido));
    }
    let alfa = capa.opacidad, w = ancho;
    if (capa.estilo === "costa" && k > 0) { alfa *= 0.75 * (1 - k / (n + 1)); w = Math.max(0.5 * px, ancho * 0.5); }
    if (capa.estilo === "anillos") alfa *= 1 - (0.6 * k) / Math.max(1, n);
    // la onda viaja hacia afuera, anillo por anillo
    if (vivo && (capa.estilo === "costa" || capa.estilo === "anillos") && k > 0) alfa *= 0.55 + 0.45 * Math.sin(t * vel * 1.6 - k * 0.9);
    if (vivo && capa.estilo === "linea") alfa *= 0.75 + 0.25 * Math.sin(t * vel * 1.3);
    if (capa.estilo === "halo") {
      const late = vivo ? 0.7 + 0.3 * Math.sin(t * vel * 1.2) : 1;
      for (const [f, a] of [[7, 0.05], [4.5, 0.09], [2.6, 0.18], [1, 0.9]]) {
        c.globalAlpha = Math.min(1, alfa * a * (f > 1 ? late : 1) * (1 + pulso)); c.lineWidth = w * f; c.stroke(path);
      }
      luz(linea, w);
      continue;
    }
    if (capa.estilo === "punteado") {
      c.setLineDash([Math.max(2 * px, w * 2.5), Math.max(3 * px, w * 2.5)]);
      c.lineDashOffset = vivo ? -t * vel * 18 * px * (k % 2 ? -1 : 1) : 0;
    }
    c.globalAlpha = Math.min(1, Math.max(0, alfa)); c.lineWidth = w;
    c.stroke(path);
    luz(linea, w);
  }
  c.restore();
}
