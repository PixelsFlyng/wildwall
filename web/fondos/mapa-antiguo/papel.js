// Papel envejecido: una capa transparente con grano, fibras, manchas de humedad, pliegues,
// viñeta y bordes quemados. No depende de la geometría ni de la paleta: se hornea una vez por tamaño y semilla.
import { crearCapa, crearAzar, crearRuido } from "../_sdk/wildwall.js";

const OSCURO = "58, 36, 14";   // marrón de tinta vieja (rgb)
const CLARO = "255, 248, 230";

/** Grano fino: un mosaico de ruido que se repite. */
function grano(azar, fuerza) {
  const lado = 192;
  const { canvas, ctx } = crearCapa(lado, lado);
  const img = ctx.createImageData(lado, lado);
  for (let i = 0; i < lado * lado; i++) {
    const v = azar.sig();
    const oscuro = v < 0.5;
    const a = Math.abs(v - 0.5) * 2;
    img.data[i * 4] = oscuro ? 58 : 255;
    img.data[i * 4 + 1] = oscuro ? 36 : 248;
    img.data[i * 4 + 2] = oscuro ? 14 : 230;
    img.data[i * 4 + 3] = Math.round(a * a * 255 * fuerza);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function mancha(c, azar, x, y, r, fuerza) {
  c.save();
  c.translate(x, y);
  c.rotate(azar.entre(0, Math.PI));
  c.scale(1, azar.entre(0.55, 1));
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${OSCURO}, ${0.012 * fuerza})`);
  g.addColorStop(0.8, `rgba(${OSCURO}, ${0.025 * fuerza})`);
  g.addColorStop(0.95, `rgba(${OSCURO}, ${0.06 * fuerza})`); // el borde de la marca de agua
  g.addColorStop(1, `rgba(${OSCURO}, 0)`);
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
  c.restore();
}

/**
 * Hornea el papel envejecido. envejecimiento: 0..1. Devuelve un canvas transparente
 * que se dibuja encima de todo lo demás.
 */
export function hornearPapel(ancho, alto, px, semilla, envejecimiento) {
  const capa = crearCapa(ancho, alto);
  const c = capa.ctx;
  const azar = crearAzar((semilla ^ 0x5eed) >>> 0);
  const ruido = crearRuido(semilla + 7);
  const env = Math.max(0, Math.min(1, envejecimiento));
  const area = (ancho * alto) / (px * px * 1920 * 1080);

  // Grano y fibras
  c.fillStyle = c.createPattern(grano(azar, 0.05 + 0.1 * env), "repeat");
  c.fillRect(0, 0, ancho, alto);
  c.lineCap = "round";
  const fibras = Math.round(500 * area);
  for (let i = 0; i < fibras; i++) {
    const x = azar.entre(0, ancho), y = azar.entre(0, alto), l = azar.entre(6, 26) * px, a = azar.entre(0, Math.PI);
    c.strokeStyle = azar.sig() < 0.5 ? `rgba(${OSCURO}, ${0.05 + 0.05 * env})` : `rgba(${CLARO}, 0.12)`;
    c.lineWidth = azar.entre(0.4, 0.9) * px;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }

  // Manchas de humedad y puntitos de óxido
  const manchas = Math.round((2 + 7 * env) * Math.max(0.6, area));
  for (let i = 0; i < manchas; i++)
    mancha(c, azar, azar.entre(0, ancho), azar.entre(0, alto), azar.entre(30, 160) * px, 0.4 + env);
  const puntos = Math.round(140 * env * area);
  for (let i = 0; i < puntos; i++) {
    c.fillStyle = `rgba(${OSCURO}, ${azar.entre(0.05, 0.22) * env})`;
    c.beginPath(); c.arc(azar.entre(0, ancho), azar.entre(0, alto), azar.entre(0.4, 2.6) * px, 0, Math.PI * 2); c.fill();
  }

  // Pliegues: el mapa estuvo doblado en cuatro
  if (env > 0.05) {
    const pliegue = (x0, y0, x1, y1, nx, ny) => {
      const g = c.createLinearGradient(x0 - nx * 10 * px, y0 - ny * 10 * px, x0 + nx * 10 * px, y0 + ny * 10 * px);
      g.addColorStop(0, `rgba(${OSCURO}, 0)`);
      g.addColorStop(0.48, `rgba(${OSCURO}, ${0.1 * env})`);
      g.addColorStop(0.52, `rgba(${CLARO}, ${0.18 * env})`);
      g.addColorStop(1, `rgba(${CLARO}, 0)`);
      c.fillStyle = g;
      c.fillRect(Math.min(x0, x1) - nx * 10 * px, Math.min(y0, y1) - ny * 10 * px, Math.abs(x1 - x0) + Math.abs(nx) * 20 * px, Math.abs(y1 - y0) + Math.abs(ny) * 20 * px);
    };
    pliegue(ancho / 2, 0, ancho / 2, alto, 1, 0);
    pliegue(0, alto / 2, ancho, alto / 2, 0, 1);
  }

  // Viñeta marrón
  const r = Math.hypot(ancho, alto) / 2;
  const v = c.createRadialGradient(ancho / 2, alto / 2, r * 0.45, ancho / 2, alto / 2, r);
  v.addColorStop(0, "rgba(122, 90, 52, 0)");
  v.addColorStop(1, `rgba(122, 90, 52, ${0.12 + 0.28 * env})`);
  c.fillStyle = v;
  c.fillRect(0, 0, ancho, alto);

  // Bordes quemados: manchas oscuras irregulares a lo largo de los cuatro lados
  if (env > 0.05) {
    const paso = 5 * px, prof = (8 + 26 * env) * px;
    const borde = (x, y, k) => {
      const rr = prof * (0.5 + 0.9 * Math.max(0, ruido.fbm(k * 0.035, semilla % 97, 3) + 0.35));
      const g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, `rgba(48, 28, 10, ${0.2 * env})`);
      g.addColorStop(1, "rgba(48, 28, 10, 0)");
      c.fillStyle = g;
      c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    };
    let k = 0;
    for (let x = 0; x <= ancho; x += paso) { borde(x, 0, k++); borde(x, alto, k++ + 500); }
    for (let y = 0; y <= alto; y += paso) { borde(0, y, k++ + 1000); borde(ancho, y, k++ + 1500); }
  }
  return capa.canvas;
}
