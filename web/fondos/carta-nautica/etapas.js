// Reacomodo por etapas de un fondo horneado (V2): la capa completa (con decoraciones), la base (sin ellas)
// y cómo se mezclan en salir, crecer y volver. Copia recortada de la de mapa-antiguo (cada fondo es autónomo).
import { crearCapa, contornos, suavizar } from "../_sdk/wildwall.js";

/** Curva suave propia (smoothstep): pareja al principio y al final. */
export const suave = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** ¿La caja toca alguno de los rects? */
export const toca = (b, rects) => rects.some((z) => b.x < z.x + z.w && z.x < b.x + b.w && b.y < z.y + z.h && z.y < b.y + b.h);

const enAlguno = (rects, x, y) => rects.some((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);

/** ¿La caja queda adentro de la unión de los rects? (esquinas, medios y centro) */
export function adentro(b, rects) {
  for (const fy of [0, 0.5, 1])
    for (const fx of [0, 0.5, 1]) if (!enAlguno(rects, b.x + b.w * fx, b.y + b.h * fy)) return false;
  return true;
}

/** Path2D con los rects. */
export function caminoRects(rects) {
  const p = new Path2D();
  for (const r of rects) p.rect(r.x, r.y, r.w, r.h);
  return p;
}

/** Anillos del nivel, suavizados y corridos (ox, oy). */
export function anillos(campo, nivel, ox = 0, oy = 0, it = 2) {
  return contornos(campo, nivel).map((a0) => {
    const a = suavizar(a0, it);
    if (ox || oy) for (let i = 0; i < a.length; i += 2) { a[i] += ox; a[i + 1] += oy; }
    return a;
  });
}

/** Path2D de unos anillos. */
export function aCamino(lista) {
  const p = new Path2D();
  for (const a of lista) {
    p.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
    p.closePath();
  }
  return p;
}

/**
 * Un pedazo del campo: los nodos de la caja (px) más `margen` nodos por lado, con valor(idx) por nodo.
 * Devuelve {campo, ox, oy}: los contornos del pedazo se corren (ox, oy) para quedar en su lugar.
 */
export function recortarCampo(campo, caja, margen, valor) {
  const { cols, filas, celda } = campo;
  const i0 = Math.max(0, Math.floor(caja.x / celda) - margen), i1 = Math.min(cols - 1, Math.ceil((caja.x + caja.w) / celda) + margen);
  const j0 = Math.max(0, Math.floor(caja.y / celda) - margen), j1 = Math.min(filas - 1, Math.ceil((caja.y + caja.h) / celda) + margen);
  const c = i1 - i0 + 1, f = j1 - j0 + 1, d = new Float32Array(c * f);
  for (let j = 0; j < f; j++) for (let i = 0; i < c; i++) d[j * c + i] = valor((j + j0) * cols + i + i0);
  return { campo: { cols: c, filas: f, celda, d }, ox: i0 * celda, oy: j0 * celda };
}

/**
 * Las capas horneadas (día y noche) y su mezcla por etapas. `pintar(c, pal, conDeco, rects)` pinta la carta
 * con una paleta (con `rects`, ya viene recortada a ellos y puede pintar solo ahí). En un reacomodo, la base
 * (sin lo que se va) se mezcla sobre la región: sube en salir, queda en crecer (el fondo la repinta en las zonas)
 * y baja en volver. Fuera de la región
 * nada cambia, así que la base y la capa completa nueva se pintan solo adentro de ella (más rápido).
 */
export function crearHorno(pintar) {
  // sucio: "todo", "region" o false
  const nuevo = () => ({ pal: null, clave: "", completo: null, base: null, sucio: "todo", baseSucia: true });
  let juegos = { dia: nuevo(), noche: nuevo() }, region = null, ancho = 1, alto = 1;

  function pintarEn(c, pal, conDeco, soloRegion) {
    if (soloRegion) { c.save(); c.clip(region.camino); }
    pintar(c, pal, conDeco, soloRegion ? region.rects : null);
    if (soloRegion) c.restore();
  }

  function listo(j, pal, base) {
    const clave = pal.join();
    if (j.clave !== clave) { j.pal = pal; j.clave = clave; j.sucio = "todo"; j.baseSucia = true; }
    if (base) {
      if (!j.base) { j.base = crearCapa(ancho, alto); j.baseSucia = true; }
      if (j.baseSucia) { pintarEn(j.base.ctx, pal, false, true); j.baseSucia = false; }
      return j.base.canvas;
    }
    if (!j.completo) { j.completo = crearCapa(ancho, alto); j.sucio = "todo"; }
    if (j.sucio) { pintarEn(j.completo.ctx, pal, true, j.sucio === "region" && region); j.sucio = false; }
    return j.completo.canvas;
  }

  return {
    get region() { return region; },
    /** Lienzo nuevo: todo se vuelve a hornear. */
    medidas(w, h) { ancho = w; alto = h; juegos = { dia: nuevo(), noche: nuevo() }; region = null; },
    /** Cambió todo (geometría completa, paleta, idioma). */
    invalidar() { for (const j of Object.values(juegos)) { j.sucio = "todo"; j.baseSucia = true; } },
    /** Volver: la capa completa nueva difiere de la vieja solo en la región. */
    rehacerRegion() { for (const j of Object.values(juegos)) if (j.sucio !== "todo") j.sucio = region ? "region" : "todo"; },
    /** Empieza un reacomodo (salir): la base se mezcla sobre estos rects. */
    empezar(rects) { region = { rects, camino: caminoRects(rects) }; for (const j of Object.values(juegos)) j.baseSucia = true; },
    terminar() { region = null; for (const j of Object.values(juegos)) j.baseSucia = true; },
    /** Repinta lo que haga falta en la base de cada juego activo (crecer). */
    repintarBase(noche, fn) {
      for (const [nombre, j] of Object.entries(juegos))
        if (j.base && !j.baseSucia && (nombre === "dia" ? noche < 1 : noche > 0)) fn(j.base.ctx, j.pal);
    },
    /**
     * Dibuja día y noche (la noche encima, con su peso) y, en un reacomodo, la base mezclada adentro de la región.
     * Adentro se rehace todo para que quede lerp(día mezclado, noche mezclada, noche), igual que afuera.
     */
    dibujar(c, noche, pals, etapa, k) {
      const m = !region ? 0 : etapa === "salir" ? suave(k) : etapa === "crecer" ? 1 : etapa === "volver" ? 1 - suave(k) : 0;
      const dia = noche < 1, p = noche;
      if (dia) c.drawImage(listo(juegos.dia, pals.dia, false), 0, 0);
      if (p > 0) { c.globalAlpha = p; c.drawImage(listo(juegos.noche, pals.noche, false), 0, 0); }
      if (m > 0) {
        c.save();
        c.clip(region.camino);
        if (dia) {
          c.globalAlpha = 1; c.drawImage(listo(juegos.dia, pals.dia, false), 0, 0);
          c.globalAlpha = m; c.drawImage(listo(juegos.dia, pals.dia, true), 0, 0);
        }
        if (p > 0) {
          // completo con alfa a y base con alfa p·m: da (1-p)·día + p·(1-m)·completo + p·m·base
          const a = p * m < 1 ? (p * (1 - m)) / (1 - p * m) : 0;
          if (a > 0) { c.globalAlpha = a; c.drawImage(listo(juegos.noche, pals.noche, false), 0, 0); }
          c.globalAlpha = p * m; c.drawImage(listo(juegos.noche, pals.noche, true), 0, 0);
        }
        c.restore();
      }
      c.globalAlpha = 1;
    },
  };
}
