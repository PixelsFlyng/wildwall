// Ejemplo mínimo y página de prueba del SDK v2: islas con zona calma y reacomodo por etapas.
// Reacciona al puntero, al clic, al sonido y a la hora. Se ve en modo demo (?demo=1 o sin host).
import { crearFondo, crearCapa, crearAzar, contornos, suavizar, aPath2D, muestrear, islaPx, enZona, enCalma, recortarCalma } from "./wildwall.js";
import { conAlfa, colorCalma } from "../../comun/color.js";

let tierra = null; // agua, tierra y calma, sin decoraciones
let deco = []; // puntitos sobre la tierra: {x, y, r, nueva}
const ondas = []; // clics: {x, y, t0}

/** Dibuja agua, tierra y zona calma; con `zonas`, solo dentro de ellas. */
function dibujarTierra(e, zonas) {
  const c = tierra.ctx;
  const [agua, suelo, costa] = e.paleta; // se hornea con la paleta del día
  c.save();
  if (zonas) { c.beginPath(); for (const z of zonas) c.rect(z.x, z.y, z.w, z.h); c.clip(); }
  c.fillStyle = agua;
  c.fillRect(0, 0, e.ancho, e.alto);
  if (e.campo) {
    // La tierra entera es lisa y del color calma: la zona calma crece y se achica con su isla.
    const path = aPath2D(contornos(e.campo, 0).map((a) => suavizar(a, 2)));
    c.fillStyle = colorCalma(suelo); c.fill(path);
    c.strokeStyle = costa; c.lineWidth = 2 * e.px; c.stroke(path);
  }
  c.restore();
}

/** Puntitos sobre la tierra, fuera de la calma. Con `r` (volver) conserva los de afuera de las zonas. */
function decorar(e, r) {
  const azar = crearAzar(e.semilla + (r ? r.n * 7919 : 0));
  const quedan = r ? deco.filter((d) => enZona(r, d.x, d.y, 0) === 0).map((d) => ({ ...d, nueva: false })) : [];
  const nuevas = [];
  for (let i = 0; i < 400 && nuevas.length + quedan.length < 160; i++) {
    const x = azar.entre(0, e.ancho), y = azar.entre(0, e.alto);
    if (r && enZona(r, x, y, 0) === 0) continue;
    if (!e.campo || muestrear(e.campo, x, y) > -6 * e.px || enCalma(e, x, y, 6 * e.px)) continue;
    nuevas.push({ x, y, r: azar.entre(1.5, 3.5) * e.px, nueva: !!r });
  }
  deco = quedan.concat(nuevas);
}

/** Progreso propio de cada decoración: escalonado de hasta 120 ms y una curva suave. */
function progreso(r, d, duracion) {
  const demora = (Math.abs(Math.sin(d.x * 12.9898 + d.y * 78.233)) * 120) / duracion;
  const k = Math.min(1, Math.max(0, (r.k - demora) / (1 - 120 / duracion)));
  return k * k * (3 - 2 * k);
}

function alfa(e, d) {
  const r = e.reacomodo;
  if (r.etapa === "salir") return 1 - progreso(r, d, 350) * enZona(r, d.x, d.y, 0);
  if (r.etapa === "crecer") return 1 - enZona(r, d.x, d.y, 0);
  if (r.etapa === "volver" && d.nueva) return progreso(r, d, 450);
  return 1;
}

crearFondo({
  fps: 30,
  etapas: true,
  campo: (e) => ({
    celda: Math.max(4, Math.round(6 * e.px)), radio: 10 * e.px,
    ruido: { escala: 0.006, amplitud: 22 * e.px }, isla: islaPx(e, e.valores.isla ?? 140),
  }),

  iniciar(e) { tierra = crearCapa(e.ancho, e.alto); },
  redimensionar(e) { tierra = crearCapa(e.ancho, e.alto); },

  geometria(e) {
    const r = e.reacomodo;
    dibujarTierra(e, null);
    decorar(e, r.etapa === "volver" ? r : null);
  },
  config(e, cambios) { if (cambios.has("paleta")) dibujarTierra(e, null); },

  puntero(e, x, y, dentro) { e.puntero = { x, y, dentro }; },
  clic(e, x, y) { ondas.push({ x, y, t0: performance.now() }); if (ondas.length > 8) ondas.shift(); },

  cuadro(e, t) {
    const c = e.ctx, r = e.reacomodo;
    if (r.etapa === "crecer") dibujarTierra(e, r.zonas); // la tierra crece o se achica solo en las zonas
    c.drawImage(tierra.canvas, 0, 0);
    const [fondo, , borde, acento, detalle] = e.paletaActual;
    // Con la noche, un velo oscuro suave sobre lo horneado con la paleta del día
    if (e.noche > 0.01) { c.fillStyle = conAlfa(fondo, e.noche * 0.55); c.fillRect(0, 0, e.ancho, e.alto); }

    // Todo lo animado y las reacciones, afuera de la zona calma
    c.save();
    recortarCalma(c, e);
    for (const d of deco) {
      const a = alfa(e, d);
      if (a <= 0.01) continue;
      const s = 0.6 + 0.4 * a; // escala de 0,6 a 1 al salir y al volver
      c.fillStyle = conAlfa(acento, 0.75 * a);
      c.beginPath(); c.arc(d.x, d.y, d.r * s, 0, Math.PI * 2); c.fill();
    }
    if (e.sonido > 0.02) {
      c.strokeStyle = conAlfa(detalle, e.sonido * 0.8);
      c.lineWidth = (4 + e.sonido * 14) * e.px;
      c.strokeRect(0, 0, e.ancho, e.alto);
    }
    if (e.puntero.dentro) {
      const rad = 90 * e.px, g = c.createRadialGradient(e.puntero.x, e.puntero.y, 0, e.puntero.x, e.puntero.y, rad);
      g.addColorStop(0, conAlfa(acento, 0.35)); g.addColorStop(1, conAlfa(acento, 0));
      c.fillStyle = g; c.fillRect(e.puntero.x - rad, e.puntero.y - rad, rad * 2, rad * 2);
    }
    const ahora = performance.now();
    for (let i = ondas.length - 1; i >= 0; i--) {
      const k = (ahora - ondas[i].t0) / 1200;
      if (k >= 1) { ondas.splice(i, 1); continue; }
      c.strokeStyle = conAlfa(borde, 1 - k);
      c.lineWidth = 3 * e.px;
      c.beginPath(); c.arc(ondas[i].x, ondas[i].y, (20 + 200 * k) * e.px, 0, Math.PI * 2); c.stroke();
    }
    // Una lucecita que respira, para que se vea que hay animación aun sin interacción
    c.fillStyle = conAlfa(acento, 0.5 + 0.3 * Math.sin(t * 2));
    c.beginPath(); c.arc(e.ancho - 24 * e.px, e.alto - 24 * e.px, 6 * e.px, 0, Math.PI * 2); c.fill();
    c.restore();
  },
});
