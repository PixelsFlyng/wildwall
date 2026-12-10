// El reacomodo por etapas de los fondos del editor. Mientras la tierra cambia, cada zona muestra una versión "limpia"
// (el fondo y los terrenos, sin bordes, decoraciones, partículas ni reacciones): sube al salir, se redibuja al crecer
// siguiendo el campo y baja al volver, así lo que hay encima se desvanece y reaparece sin mover nada de afuera.
import { crearCapa } from "../_sdk/wildwall.js";
import { pintarFondo } from "./dibujar-fondo.js";
import { pintarTerreno, prepararTerreno } from "./dibujar-terreno.js";
import { entera, trazar, crearMezcla } from "./mezcla.js";

const PRESUPUESTO_MS = 8;

const restar = (campo, L) => ({ cols: campo.cols, filas: campo.filas, celda: campo.celda, d: Float32Array.from(campo.d, (v) => v - L) });
const lejos = (modelo) => ({ cols: modelo.cols, filas: modelo.filas, celda: modelo.celda, d: new Float32Array(modelo.d.length).fill(1e4) });

export function crearTransicion() {
  let limpio = null, cajas = [], mezclas = [], fondos = new Map(), cuadros = 0, costo = 0;

  /** Repinta la versión limpia dentro de las cajas; con `mezcla`, los terrenos siguen el campo en el paso actual. */
  function pintar(e, doc, terrenos, imagenes, mezcla) {
    const c = limpio.ctx, pal = e.paletaActual;
    for (const caja of cajas) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
      c.beginPath(); c.rect(caja.x, caja.y, caja.w, caja.h); c.clip();
      c.fillStyle = pal[0]; c.fillRect(caja.x, caja.y, caja.w, caja.h);
      let k = 0;
      doc.capas.forEach((capa, i) => {
        if (capa.tipo === "terreno") {
          const t = terrenos[k], m = mezcla ? mezclas[k] : null;
          k++;
          if (capa.visible && t) {
            const path = m ? trazar(m.campo, 0, caja) : t.path;
            if (path) pintarTerreno(c, e, { capa, path }, pal, imagenes);
          }
        } else if (capa.visible && capa.tipo === "fondo") {
          const f = fondos.get(i);
          if (f) c.drawImage(f, caja.x, caja.y, caja.w, caja.h, caja.x, caja.y, caja.w, caja.h);
        }
      });
      c.restore();
    }
  }

  return {
    /** Al empezar `salir` (e.obstaculos ya son los nuevos; los terrenos siguen siendo los de antes). */
    empezar(e, doc, terrenos, imagenes) {
      cajas = e.reacomodo.zonas.map((z) => entera(z, e.ancho, e.alto));
      limpio = crearCapa(e.ancho, e.alto);
      fondos = new Map();
      doc.capas.forEach((capa, i) => {
        if (!capa.visible || capa.tipo !== "fondo") return;
        const l = crearCapa(e.ancho, e.alto);
        pintarFondo(l.ctx, e, capa, e.paletaActual, imagenes);
        fondos.set(i, l.canvas);
      });
      mezclas = terrenos.map((t) => {
        const nuevo = prepararTerreno(e, t.capa, t.indice);
        if (!t.campo && !nuevo.campo) return null;
        const a = restar(t.campo ?? lejos(nuevo.campo), t.L), b = restar(nuevo.campo ?? lejos(t.campo), t.L);
        return crearMezcla(a, b, cajas, 400 * e.px);
      });
      cuadros = 0; costo = 0;
      pintar(e, doc, terrenos, imagenes, false);
    },

    /** En cada cuadro de `crecer`: si se pasa de 8 ms, se redibuja uno de cada dos. */
    crecer(e, doc, terrenos, imagenes) {
      if (!limpio || (costo > PRESUPUESTO_MS && cuadros++ % 2)) return;
      const t0 = performance.now();
      for (const m of mezclas) m?.poner(e.reacomodo.k);
      pintar(e, doc, terrenos, imagenes, true);
      costo = performance.now() - t0;
    },

    /** Al empezar `volver`: la versión limpia queda en el estado final. */
    cerrarCrecer(e, doc, terrenos, imagenes) {
      if (!limpio) return;
      for (const m of mezclas) m?.poner(1);
      pintar(e, doc, terrenos, imagenes, true);
    },

    /** Sobre lo ya dibujado, la versión limpia de las zonas con la opacidad de la etapa. */
    superponer(c, e) {
      const r = e.reacomodo;
      if (!limpio || (r.etapa !== "salir" && r.etapa !== "crecer" && r.etapa !== "volver")) return;
      const a = r.etapa === "salir" ? r.suave : r.etapa === "crecer" ? 1 : 1 - r.suave;
      if (a <= 0.001) return;
      c.save();
      c.beginPath();
      for (const z of cajas) c.rect(z.x, z.y, z.w, z.h);
      c.clip();
      c.globalAlpha = a;
      c.drawImage(limpio.canvas, 0, 0);
      c.restore();
    },

    terminar() { limpio = null; fondos = new Map(); mezclas = []; cajas = []; },
  };
}
