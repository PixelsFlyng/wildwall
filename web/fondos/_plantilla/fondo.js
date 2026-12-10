// Plantilla de fondo programado de Wildwall.
// Agua con degradé, islas alrededor de tus íconos y ventanas, olas y brillos.
// Reacciona al puntero (brillo), al clic (onda), a la hora (noche) y al sonido (pulso en la costa).
// El SDK se ocupa del protocolo con Wildwall, del bucle y de la geometría: acá solo se dibuja.
import { crearFondo, crearCapa, crearAzar, contornos, suavizar, aPath2D, muestrear, recortarCalma } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

let base = null; // lo estático, horneado: se redibuja solo cuando cambia la geometría o la config
let costa = null; // Path2D de la costa, para el pulso del sonido
let olas = []; // posiciones de las olas
let brillos = []; // posiciones de los brillos
const ondas = []; // clics en curso

// Puntos al azar en el agua (lejos de la costa). Con crearAzar(e.semilla) la misma semilla da el mismo fondo.
function ponerEnAgua(e, azar, cantidad, distancia) {
  const puntos = [];
  for (let i = 0; i < cantidad * 4 && puntos.length < cantidad; i++) {
    const x = azar.entre(0, e.ancho), y = azar.entre(0, e.alto);
    if (!e.campo || muestrear(e.campo, x, y) > distancia) {
      puntos.push({ x, y, fase: azar.entre(0, Math.PI * 2), tam: azar.entre(0.7, 1.3) });
    }
  }
  return puntos;
}

function hornear(e) {
  if (!base || base.canvas.width !== e.ancho || base.canvas.height !== e.alto) base = crearCapa(e.ancho, e.alto);
  const c = base.ctx;
  const [mar, tierra, borde, acento, detalle] = e.paleta; // se hornea con la paleta del día

  const degrade = c.createLinearGradient(0, 0, 0, e.alto);
  degrade.addColorStop(0, mar);
  degrade.addColorStop(1, mezclar(mar, detalle, 0.25));
  c.fillStyle = degrade;
  c.fillRect(0, 0, e.ancho, e.alto);

  costa = null;
  if (e.campo) {
    // contornos(campo, nivel): la línea donde el campo vale "nivel" (en px del canvas). Con `isla` en campo(),
    // la costa es el nivel 0 (negativo = tierra), y los números positivos son metros de agua desde la costa.
    const anillos = (n) => aPath2D(contornos(e.campo, n).map((a) => suavizar(a, 2)));
    c.fillStyle = conAlfa(borde, 0.5); // playa
    c.fill(anillos(10 * e.px));
    costa = anillos(0);
    c.fillStyle = tierra;
    c.fill(costa);
    c.strokeStyle = conAlfa(acento, 0.85);
    c.lineWidth = 2 * e.px;
    c.stroke(costa);
  }

  const azar = crearAzar(e.semilla);
  olas = ponerEnAgua(e, azar, Math.round(e.valores.olas), 14 * e.px);
  brillos = e.valores.brillos ? ponerEnAgua(e, azar, 40, 6 * e.px) : [];
}

crearFondo({
  fps: 30,
  // Pide el campo de distancia a íconos y ventanas. Celda, radio y ruido van en px del canvas.
  // `isla` es el tamaño de la isla alrededor de cada obstáculo: la costa pasa a ser el nivel 0 y el SDK garantiza
  // que la celda de cada ícono (más 12 px) queda siempre en tierra, con cualquier ruido.
  campo: (e) => ({ celda: Math.max(4, Math.round(8 * e.px)), radio: 10 * e.px, ruido: { escala: 0.008, amplitud: 8 * e.px }, isla: e.valores.radio * e.px }),

  iniciar() { base = null; },
  redimensionar(e) { base = null; hornear(e); },
  geometria: hornear,
  config(e, cambios) {
    if (cambios.size === 1 && cambios.has("reacciones")) return; // solo cambió qué reacciona: no hay nada que rehornear
    hornear(e);
  },

  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    ondas.push({ x, y, t0: performance.now() });
    if (ondas.length > 8) ondas.shift();
  },

  cuadro(e, t) {
    const c = e.ctx;
    const [mar, , borde, acento, detalle] = e.paletaActual; // la mezcla día-noche de este momento
    c.drawImage(base.canvas, 0, 0);

    // Hora: un velo con el color del mar nocturno sobre lo horneado con la paleta del día
    if (e.noche > 0.01) {
      c.fillStyle = conAlfa(mar, e.noche * 0.6);
      c.fillRect(0, 0, e.ancho, e.alto);
    }

    // Olas: arcos que suben y bajan
    c.strokeStyle = conAlfa(detalle, 0.55);
    c.lineWidth = 1.5 * e.px;
    c.lineCap = "round";
    for (const o of olas) {
      const y = o.y + Math.sin(t * 0.8 + o.fase) * 3 * e.px, w = 9 * o.tam * e.px;
      c.beginPath();
      c.moveTo(o.x - w, y);
      c.quadraticCurveTo(o.x - w / 2, y - 4 * e.px, o.x, y);
      c.quadraticCurveTo(o.x + w / 2, y + 4 * e.px, o.x + w, y);
      c.stroke();
    }

    // Brillos que titilan (recortarCalma: nunca sobre la celda de un ícono)
    c.save();
    recortarCalma(c, e);
    for (const b of brillos) {
      const a = 0.5 + 0.5 * Math.sin(t * 2 + b.fase);
      c.fillStyle = conAlfa(detalle, a * 0.8);
      c.beginPath();
      c.arc(b.x, b.y, 1.6 * b.tam * e.px, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // Sonido: la costa late con el nivel (e.sonido va de 0 a 1 y ya viene suavizado)
    if (e.reacciones.sonido && e.sonido > 0.02 && costa) {
      c.strokeStyle = conAlfa(acento, Math.min(1, e.sonido));
      c.lineWidth = (2 + e.sonido * 10) * e.px;
      c.stroke(costa);
    }

    // Puntero: un brillo suave
    if (e.reacciones.puntero && e.puntero.dentro) {
      const r = 90 * e.px, { x, y } = e.puntero;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, conAlfa(acento, 0.35));
      g.addColorStop(1, conAlfa(acento, 0));
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Clic: ondas que se abren y se apagan
    const ahora = performance.now();
    for (let i = ondas.length - 1; i >= 0; i--) {
      const k = (ahora - ondas[i].t0) / 1200;
      if (k >= 1) { ondas.splice(i, 1); continue; }
      c.strokeStyle = conAlfa(borde, 1 - k);
      c.lineWidth = 3 * e.px;
      c.beginPath();
      c.arc(ondas[i].x, ondas[i].y, (20 + 200 * k) * e.px, 0, Math.PI * 2);
      c.stroke();
    }
  },
});
