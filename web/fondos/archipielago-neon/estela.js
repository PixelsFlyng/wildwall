// Estela del mouse (C50): una sola línea de un color (el acento de la paleta: magenta por defecto), curva suave
// (spline sobre los últimos 24 puntos), 3 px en la punta que bajan a 0, se desvanece en 600 ms y lleva un halo
// del mismo color al 40 %. La cabeza se mueve en cada cuadro hacia el puntero, así no avanza a saltos.
import { factorCalma } from "../_sdk/wildwall.js";

const PUNTOS = 24, VIDA = 0.6, SUBDIV = 4;

/** Punto de una Catmull-Rom entre p1 y p2 (u de 0 a 1). */
function spline(p0, p1, p2, p3, u, eje) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1[eje] + (p2[eje] - p0[eje]) * u + (2 * p0[eje] - 5 * p1[eje] + 4 * p2[eje] - p3[eje]) * u2 + (3 * p1[eje] - p0[eje] - 3 * p2[eje] + p3[eje]) * u3);
}

/** Pone al día la cabeza y los puntos, y dibuja la estela. `estado` = { pts, cabeza }. */
export function estelaNeon(c, e, estado, t, dt) {
  const px = e.px, pts = estado.pts;
  if (e.reacciones.puntero && e.puntero.dentro) {
    const f = 1 - Math.exp(-dt * 30);
    if (!estado.cabeza) estado.cabeza = { x: e.puntero.x, y: e.puntero.y };
    const h = estado.cabeza;
    h.x += (e.puntero.x - h.x) * f; h.y += (e.puntero.y - h.y) * f;
    const u = pts[pts.length - 1];
    if (!u || Math.hypot(h.x - u.x, h.y - u.y) > 1.5 * px) { pts.push({ x: h.x, y: h.y, t }); if (pts.length > PUNTOS) pts.shift(); }
  } else estado.cabeza = null;
  while (pts.length && t - pts[0].t > VIDA) pts.shift();
  const n = pts.length;
  if (n < 2) return;

  const lista = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < SUBDIV; s++) {
      const u = s / SUBDIV;
      lista.push({ x: spline(p0, p1, p2, p3, u, "x"), y: spline(p0, p1, p2, p3, u, "y"), k: (i + u) / (n - 1), t: p1.t + (p2.t - p1.t) * u });
    }
  }
  const ult = pts[n - 1];
  lista.push({ x: ult.x, y: ult.y, k: 1, t: ult.t });

  // source-over y puntas planas: con "lighter" y puntas redondas, cada solape se sumaba y la cola quedaba "en cuentas".
  c.globalCompositeOperation = "source-over";
  c.lineCap = "butt";
  c.strokeStyle = e.paletaActual[2];
  for (const [alfa, ancho] of [[0.4, (k) => 2 + 7 * k], [1, (k) => Math.max(0.3, 3 * k)]]) {
    for (let j = 1; j < lista.length; j++) {
      const a = lista[j - 1], b = lista[j];
      const vida = Math.max(0, 1 - (t - b.t) / VIDA) * factorCalma(e, (a.x + b.x) / 2, (a.y + b.y) / 2);
      if (vida <= 0.01) continue;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
      c.globalAlpha = alfa * vida; c.lineWidth = ancho(b.k) * px; c.stroke();
    }
  }
}
