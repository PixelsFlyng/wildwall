// Rompecabezas (v3): cada isla es una pieza de cartón de un color liso, con una lengüeta o una muesca redonda en
// cada lado libre (formas extra del campo: se interpolan solas en el reacomodo), sobre un tablero con las siluetas
// de las piezas y algunas piezas sueltas. Borde: las lengüetas salen y entran apenas. Paleta: [tablero, 4 piezas].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, sembrar, muestrear, islaPx } from "../_sdk/wildwall.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { agruparIslas, crearTonos, muestrasOrilla, cajaDe, sumarAnillo } from "./orillas.js";
import { coloresPiezas, lenguetas, pintarTablero, pintarPieza, caminoPieza } from "./piezas.js";
import { pintarBorde, pintarLevantada, pintarLatido, crearSalto, pintarSaltos } from "./vivo.js";
import { aclarar, oscurecer } from "../../comun/color.js";

const tonos = crearTonos();
const RUIDO = 8; // amplitud del ruido de la costa, px CSS: lados casi derechos, de cartón cortado a mano
const est = { v: null, tanda: -1, islas: [], lenguetas: [], cintas: [], tierra: null, saltos: [], hover: 0, islaHover: null };

const colDe = (e, v, pal) => coloresPiezas(pal, v.colores);
const islasDe = (e, lista) => agruparIslas(lista, e.campo, 3 * e.px);

/** Una vez por reacomodo: el tono que va a tener cada isla del campo final (ver crearTonos().prever). */
function preverTanda(e) {
  const r = e.reacomodo;
  if (r.n === est.tanda || !r.despues?.campo) return;
  est.tanda = r.n;
  tonos.prever(agruparIslas(anillos(r.despues.campo, 0), r.despues.campo, 3 * e.px), e.semilla);
}

/** Distancia (desde el lado del obstáculo) a la que el campo pasa a agua yendo por la normal desde (x, y). */
function costaDesde(e, x, y, nx, ny, desde, hasta) {
  for (let d = desde; d <= hasta; d += e.px) if (muestrear(e.campo, x + nx * d, y + ny * d) >= 0) return d;
  return hasta;
}

/** El tono de cada lengüeta y, en cada muesca, hasta dónde llega la pieza sin ella (la boca de la muesca). */
function anotarLenguetas(e, lista, isla) {
  for (const l of lista) {
    l.tono = tonos.porCaja({ x: l.mx - 2, y: l.my - 2, w: 4, h: 4 }, e.semilla);
    if (l.suma) continue;
    const ax = l.ny, ay = -l.nx, m = 1.35 * l.r, desde = isla - 24 * e.px, hasta = isla + 24 * e.px;
    l.linea = Math.min(costaDesde(e, l.mx + ax * m, l.my + ay * m, l.nx, l.ny, desde, hasta),
      costaDesde(e, l.mx - ax * m, l.my - ay * m, l.nx, l.ny, desde, hasta)) - 1.5 * e.px;
  }
  return lista;
}

function pintarIslas(c, e, v, col) {
  const carton = v.carton / 100;
  for (const i of est.islas) {
    const t = i.tono % col.n;
    pintarPieza(c, e, i.camino, col.tonos[t], col.luz[t], col.filo[t], col, carton);
  }
  if (carton <= 0 || !est.tierra) return;
  // un brillo muy suave de cartón, de arriba a la izquierda (sin cortes: no se nota bajo un nombre)
  const g = c.createLinearGradient(0, 0, e.ancho, e.alto);
  g.addColorStop(0, aclarar(col.tablero, 1));
  g.addColorStop(1, oscurecer(col.tablero, 1));
  c.globalAlpha = 0.05 * carton;
  c.fillStyle = g;
  c.fill(est.tierra, "evenodd");
  c.globalAlpha = 1;
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  campo(e, v) {
    est.v = v;
    const isla = islaPx(e, v.isla), rMax = 26 * 1.6 * 1.15 * e.px;
    return {
      celda: Math.max(3, Math.round(5 * e.px)), radio: 10 * e.px,
      // ondas largas: los lados de la pieza casi derechos pero nunca rectos; la forma la dan las lengüetas
      ruido: { escala: 0.009 / e.px, amplitud: RUIDO * e.px },
      alcance: isla + (RUIDO + 24) * e.px + 1.8 * rMax,
      extras: lenguetas(e, v, isla, RUIDO * e.px),
    };
  },

  preparar(e, v, r) {
    est.v = v;
    const islas = islasDe(e, e.costas);
    tonos.asignar(islas, e.semilla, r.etapa === "volver");
    est.islas = islas.map((i) => ({ ...i, tono: tonos.de(i) }));
    est.tierra = new Path2D();
    for (const i of est.islas) est.tierra.addPath(i.camino);
    const isla = islaPx(e, v.isla);
    est.lenguetas = e.campo ? anotarLenguetas(e, lenguetas(e, v, isla, RUIDO * e.px), isla) : [];
    est.cintas = est.islas.map((i) => ({ m: muestrasOrilla(e, i.puntos, e.campo, 4 * e.px), tono: i.tono }));
    est.saltos = [];
  },

  config(e, v) { est.v = v; },

  pintarBase(c, e, v, pal, caja) {
    const col = colDe(e, v, pal);
    pintarTablero(c, e, col, v.carton / 100, caja);
    pintarIslas(c, e, v, col);
  },

  // mientras crece: las piezas del campo que crece, lisas, con el color de la pieza que van a ser. Cada color
  // en un solo camino "evenodd": los lagos quedan huecos sin tener que clasificar anillos que cambian cuadro a cuadro.
  pintarLiviana(c, e, v, pal, caja) {
    const col = colDe(e, v, pal);
    pintarTablero(c, e, col, v.carton / 100, caja);
    if (!e.campo) return;
    preverTanda(e);
    const porTono = new Map();
    for (const p of anillos(e.campo, 0, caja)) {
      if (p.length < 6) continue;
      const t = tonos.porCaja(cajaDe(p), e.semilla) % col.n;
      if (!porTono.has(t)) porTono.set(t, new Path2D());
      sumarAnillo(porTono.get(t), p);
    }
    for (const [t, camino] of porTono) { c.fillStyle = col.tonos[t]; c.fill(camino, "evenodd"); }
  },

  sembrar(e, v, region, azar, otras) {
    const dens = v.sueltas / 100;
    if (!e.campo || dens <= 0) return [];
    return sembrar({
      region, azar, otras, soloDentro: true, separacion: 6 * e.px, paso: (200 - 130 * dens) * e.px, tope: 300,
      crear(x, y, az) {
        const s = (20 + az.sig() * 14) * e.px, rad = 0.85 * s;
        if (muestrear(e.campo, x, y) < rad + 16 * e.px) return null;
        const lado = () => (az.sig() < 0.1 ? 0 : az.sig() < 0.5 ? 1 : -1);
        return { x, y, rad, s, lados: [lado(), lado(), lado(), lado()], u: az.sig(), ang: (az.sig() - 0.5) * 1.4 };
      },
    });
  },

  pintarDeco(c, e, d, pal, alfa, escala) {
    const col = colDe(e, est.v, pal), tono = col.sueltas[Math.floor(d.u * col.sueltas.length) % col.sueltas.length];
    c.translate(d.x, d.y);
    c.rotate(d.ang);
    if (escala !== 1) c.scale(escala, escala);
    pintarPieza(c, e, caminoPieza(d.s, d.lados), tono, aclarar(tono, 0.35), oscurecer(tono, 0.35), col, est.v.carton / 100, "nonzero", alfa);
  },

  borde(c, e, v, t, mov, alfa) {
    pintarBorde(c, e, est.lenguetas, est.cintas, colDe(e, v, e.paletaActual), t, mov, alfa);
  },

  animar(c, e, v, t, dt) {
    const col = colDe(e, v, e.paletaActual), quieto = e.reacomodo.etapa === "quieto";
    const quiere = e.reacciones.puntero && e.puntero.dentro && quieto ? 1 : 0;
    est.hover += (quiere - est.hover) * Math.min(1, dt * 8);
    if (quiere) {
      const base = tonos.cerca(e.puntero.x, e.puntero.y, 24 * e.px);
      est.islaHover = base ? est.islas.find((i) => i.base === base.base) ?? null : null;
    }
    if (quieto) pintarLevantada(c, e, est.islaHover, col, est.hover);
    if (quieto && e.reacciones.sonido) pintarLatido(c, e, col, e.sonido);
    if (est.saltos.length) est.saltos = pintarSaltos(c, e, est.saltos, col, v.carton / 100, dt);
  },

  clic(e, x, y) {
    if (e.reacciones.clic) crearSalto(e, est.saltos, x, y);
  },
});
