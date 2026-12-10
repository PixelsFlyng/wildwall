// Mapa antiguo: los íconos y las ventanas son tierras en una carta de papel envejecido.
// Lo estático se hornea (día y noche, con y sin decoraciones) y cada cuadro suma lo animado y la orilla viva.
// El reacomodo va por etapas (V2): las decoraciones de las zonas se van, la tierra crece y vuelven;
// todo lo que cae fuera de las zonas se conserva tal cual. Sin cuadrado (W4): bajo los íconos, el núcleo del
// SDK (la parte honda de la isla) de pergamino tostado, con la forma de la costa.
import { crearFondo, crearCapa, crearAzar, muestrear, islaPx, pintarNucleo, recortarZonas } from "../_sdk/wildwall.js";
import { paletaNocturna, mezclar, colorCalma, luminancia } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { hornearPapel } from "./papel.js";
import { ATENUAR_CSS, NUCLEO, calcularDetalle, campoDibujo, caminosTierra, decorar, separarDeco, decoEn, dibujarAguaYTierra, dibujarCosta, dibujarPunteado, dibujarRelieve } from "./tierras.js";
import { elegirRosa, cajaRosa, rosaLibre, ubicarEscala, ubicarMar, ubicarNombres, generador, dibujarRumbos, dibujarRosa, dibujarMarco, dibujarEscala, dibujarNombres } from "./carta.js";
import { crearHorno, suave, recortarCampo, nodosDe, anillos, toca, adentro, caminoRects, islasConIconos } from "./etapas.js";
import { reiniciarAnimado, colocarOlas, ubicarBarco, marcarSalida, dibujarAnimado, sumarMancha, sumarMarca } from "./animado.js";
import { prepararOrilla, dibujarOrilla } from "./orilla.js";
import { crearNombres } from "./nombres.js";

const TAU = Math.PI * 2;
// El papel sobre el núcleo queda al 22 %: se vuelve a pintar el núcleo encima con este alfa
const PAPEL_NUCLEO = 0.78;
const DEFECTOS = {};
for (const g of manifiesto.grupos) for (const k of g.controles) DEFECTOS[k.clave] = k.defecto;
const leerValores = (e) => Object.fromEntries(Object.keys(DEFECTOS).map((k) => [k, Number.isFinite(e.valores[k]) ? e.valores[k] : DEFECTOS[k]]));
const val = (e, k) => (Number.isFinite(e.valores[k]) ? e.valores[k] : DEFECTOS[k]);

/** La paleta nocturna: la del manifiesto si la paleta es una de las suyas; si no, la derivada (igual que el host). */
function nocturna(e) {
  const p = manifiesto.paletas.find((q) => q.colores.join() === e.paleta.join());
  return p?.noche ?? paletaNocturna(e.paleta);
}

// Color del núcleo: el de DISENO para Sepia; para las demás, tierra entintada (o el mar de noche),
// oscurecida lo justo para que el blanco de los nombres se lea.
const NUCLEO_FIJO = new Map([[manifiesto.paletas[0].colores.join(), "#7a5c3a"], [manifiesto.paletas[0].noche.join(), "#2c2a22"]]);
function colorNucleo(pal) {
  const fija = NUCLEO_FIJO.get(pal.join());
  if (fija) return fija;
  return colorCalma(luminancia(pal[2]) < luminancia(pal[1]) ? mezclar(pal[1], pal[2], 0.72) : pal[0]);
}

let v = { ...DEFECTOS }, geo = null, deco = null, rosa = null;
let rotulos = { nombres: [], mar: null, escala: null };
let queda = null; // en un reacomodo, lo horneado que se queda: {deco, nombres, mar, escala}
const SIN_DECO = { deco: null, nombres: [], mar: null, escala: null };
let papel = null, clavePapel = "", crecer = null, reloj = 0, clics = 0, orillaViva = false;
let ultimaMancha = { x: -1e9, y: -1e9, t: 0 };
let ancho = 1, alto = 1, px = 1, E = null;
const medidor = crearCapa(1, 1).ctx; // para medir textos al ubicar los nombres
const horno = crearHorno((c, pal, conDeco, rects) => pintar(c, pal, conDeco, rects ? { caja: cajaDe(rects) } : {}));

// ---------- pintar ----------
/** Recorte del agua (todo menos la tierra) para el marco. */
function aguaDe(cam) {
  const p = new Path2D();
  p.rect(0, 0, ancho, alto);
  if (cam) p.addPath(cam.tierra);
  return p;
}

/** Caja que encierra unos rects. */
function cajaDe(rects) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of rects) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Pinta la carta con una paleta. Sin `conDeco` queda la base del reacomodo: tierra, núcleo, costa, rosa, rumbos,
 * marco y papel, y de las decoraciones (punteado, relieve, nombres, escala) solo las que se quedan.
 * `op`: {caja} si se pinta solo un pedazo (ya recortado), y en crecer {cam, lineas}. El núcleo sale de e.campo
 * (en crecer, el que crece): es el mismo campo que dibuja la tierra.
 */
function pintar(c, pal, conDeco, op = {}) {
  const { caja = null, cam = geo?.caminos, islas = geo?.islas } = op;
  const d = conDeco ? { deco, ...rotulos } : queda ?? SIN_DECO, decoAca = decoEn(d.deco, caja, px);
  c.fillStyle = pal[0];
  c.fillRect(0, 0, ancho, alto);
  const conRosa = rosa && v.rosa;
  if (rosa && v.rumbos) dibujarRumbos(c, conRosa ? rosa : { ...rosa, r: 4 * px }, pal, px, ancho, alto);
  if (conRosa && rosa.tapada) dibujarRosa(c, rosa, pal, px); // una tierra le creció encima: queda debajo
  if (cam) {
    const borde = (geo?.cd?.celda ?? 6 * px) * 1.5;
    const lineas = op.lineas < 1 ? [pal[0], pal[1], mezclar(pal[0], pal[2], op.lineas), ...pal.slice(3)] : pal;
    dibujarAguaYTierra(c, cam, lineas, px, borde, caja, !orillaViva);
    if (decoAca) dibujarPunteado(c, decoAca, pal[2], px);
    nucleo(c, pal, islas, 1, caja);
    dibujarCosta(c, cam, lineas[2], px, borde);
    if (decoAca) dibujarRelieve(c, decoAca, pal, px);
  }
  if (conRosa && !rosa.tapada) dibujarRosa(c, rosa, pal, px);
  dibujarNombres(c, d.mar ? [d.mar, ...d.nombres] : d.nombres, pal, px);
  if (d.escala) dibujarEscala(c, d.escala, pal, px, E.t({ es: "Escala de leguas", en: "Scale of leagues" }));
  dibujarMarco(c, ancho, alto, pal, px, aguaDe(cam));
  // El papel encima de todo; sobre el núcleo, el núcleo otra vez al 78 %: ahí la textura queda muy suave
  const x = caja ? Math.max(0, Math.floor(caja.x)) : 0, y = caja ? Math.max(0, Math.floor(caja.y)) : 0;
  const w = caja ? Math.min(ancho, Math.ceil(caja.x + caja.w)) - x : ancho, h = caja ? Math.min(alto, Math.ceil(caja.y + caja.h)) - y : alto;
  if (papel && w > 0 && h > 0) c.drawImage(papel, x, y, w, h, x, y, w, h);
  if (cam) nucleo(c, pal, islas, PAPEL_NUCLEO, caja);
}

/** ¿El punto cae en una isla con íconos (las que llevan núcleo)? */
const conNucleo = (x, y) => !!geo?.islas && medidor.isPointInPath(geo.islas, x, y);

/** El núcleo (pergamino tostado) solo en las islas con íconos. */
function nucleo(c, pal, islas, alfa, caja) {
  if (!E || !islas) return;
  c.save();
  c.clip(islas);
  pintarNucleo(c, E, colorNucleo(pal), NUCLEO, alfa, caja);
  c.restore();
}

// ---------- geometría ----------
function prepararPapel(e) {
  const clave = `${ancho}x${alto}:${e.semilla}:${v.envejecimiento}`;
  if (clave !== clavePapel) {
    clavePapel = clave;
    papel = hornearPapel(ancho, alto, px, e.semilla, v.envejecimiento / 100);
  }
}

/** Lo que se usa para ubicar cosas sobre la carta: la distancia al agua libre con el detalle de la costa. */
function medida(e, cd) {
  return { e, px, libre: (x, y) => (cd && e.obstaculos.length ? muestrear(cd, x, y) : 1e6) };
}

/** Las tierras (anillos de la costa) con su caja, para los nombres. */
function listarTierras(cd) {
  if (!cd) return [];
  return anillos(cd, 0).map((p) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
      y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
    }
    return { puntos: p, caja: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
  });
}

function armarCaminos(e, det) {
  const cd = e.campo && e.obstaculos.length ? campoDibujo(e.campo, det) : null;
  return { cd, caminos: cd ? caminosTierra(cd, px) : null, orilla: prepararOrilla(cd, px) };
}

const ocupadasDe = () => [
  ...(rosa && v.rosa ? [cajaRosa(rosa)] : []),
  ...(rotulos.escala ? [rotulos.escala] : []),
  ...(rotulos.mar ? [rotulos.mar.caja] : []),
  ...rotulos.nombres.map((n) => n.caja),
];

/** Todo de una: al iniciar, al redimensionar y con cambios de semilla o valores. */
function armarTodo(e) {
  v = leerValores(e);
  prepararPapel(e);
  const det = e.campo ? calcularDetalle(e, v.irregularidad / 100, islaPx(e, v.isla) / px) : null;
  geo = { det, ...armarCaminos(e, det), calma: e.calma, islas: islasConIconos(e.campo, e.calma) };
  const cd = geo.cd;
  deco = cd ? decorar(e, cd, v.montes, conNucleo) : null;
  const m = medida(e, cd);
  rosa = v.rosa || v.rumbos ? elegirRosa(m) : null;
  if (rosa) rosa.tapada = false;
  rotulos = { nombres: [], mar: null, escala: null };
  rotulos.escala = ubicarEscala(m, ocupadasDe());
  const gen = generador(e.semilla);
  if (v.nombres > 0) rotulos.mar = ubicarMar(m, ocupadasDe(), gen, medidor);
  if (v.nombres > 1) rotulos.nombres = ubicarNombres(m, listarTierras(cd), v.nombres - 1, ocupadasDe(), gen, medidor);
  colocarOlas(e, cd, v.rosa ? rosa : null, ocupadasDe());
  ubicarBarco(e, v.rosa ? rosa : null);
  horno.invalidar();
}

/** Volver (o el fundido corto): rehace solo lo de las zonas y conserva lo que se quedó. */
function rehacerZonas(e, r) {
  const region = horno.region?.rects ?? r.zonas;
  let sigue = queda;
  if (!sigue) { // fundido corto: no hubo salir
    const q = calcularQueda(e, r);
    marcarSalida(e, q.sigue);
    sigue = q.queda;
  }
  const nodos = nodosDe(e.campo, r.zonas);
  const det = crecer?.detB ?? calcularDetalle(e, v.irregularidad / 100, islaPx(e, v.isla) / px, nodos, geo.det);
  geo = { det, ...armarCaminos(e, det), calma: e.calma, islas: islasConIconos(e.campo, e.calma) };
  const cd = geo.cd;
  deco = cd ? decorar(e, cd, v.montes, conNucleo, sigue.deco ?? { puntos: [], montes: [], arboles: [] }, r, region) : null;
  const m = medida(e, cd);
  if (rosa) rosa.tapada = !rosaLibre(m, rosa);
  const habiaMar = !!rotulos.mar;
  rotulos = { nombres: sigue.nombres.slice(), mar: sigue.mar, escala: sigue.escala };
  const usados = rotulos.nombres.map((n) => n.texto).concat(rotulos.mar ? [rotulos.mar.texto] : []);
  const gen = generador(e.semilla, r.n, usados);
  if (habiaMar && !rotulos.mar) {
    const mar = ubicarMar(m, ocupadasDe(), gen, medidor);
    if (mar && adentro(mar.caja, region)) rotulos.mar = mar;
  }
  const faltan = v.nombres - 1 - rotulos.nombres.length;
  if (faltan > 0 && cd) rotulos.nombres.push(...ubicarNombres(m, listarTierras(cd), faltan, ocupadasDe(), gen, medidor, r, region));
  colocarOlas(e, cd, v.rosa ? rosa : null, ocupadasDe(), r);
  ubicarBarco(e, v.rosa ? rosa : null, r);
  horno.rehacerRegion();
}

// ---------- etapas ----------
const igual = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;
const PUNTOS = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]];
const CERCA_CALMA = 40; // px CSS: lo que está así de cerca de una calma que llega se va (montes, punteado, nombres)

/**
 * Lo horneado que se queda en un reacomodo: lo que está fuera de las zonas y, adentro, lo que no está sobre
 * tierra que cambia ni cerca de una calma que llega o se va. Así no se apaga y se vuelve a prender lo mismo.
 */
function calcularQueda(e, r) {
  const A = r.antes?.campo, B = r.despues?.campo, lim = 2 * px;
  const antes = geo.calma, ahora = e.calma, aro = (m) => (q) => ({ x: q.x - m, y: q.y - m, w: q.w + 2 * m, h: q.h + 2 * m });
  // Cerca de una calma que llega no puede quedar nada; cerca de una que se va, solo cambia el detalle de la costa
  const cambiadas = [...ahora.filter((q) => !antes.some((p) => igual(p, q))).map(aro(CERCA_CALMA * px)),
    ...antes.filter((p) => !ahora.some((q) => igual(p, q))).map(aro(ATENUAR_CSS * px))];
  const sigue = (b) => {
    if (!toca(b, r.zonas)) return true;
    if (!A || !B || toca(b, cambiadas)) return false;
    return PUNTOS.every(([fx, fy]) => {
      const x = b.x + b.w * fx, y = b.y + b.h * fy;
      return Math.abs(muestrear(B, x, y) - muestrear(A, x, y)) <= lim;
    });
  };
  const { deco: decoQueda, cajas } = deco ? separarDeco(deco, px, sigue) : { deco: null, cajas: [] };
  const conserva = (item, caja) => {
    if (!item || sigue(caja)) return item;
    cajas.push(caja);
    return null;
  };
  const nombres = rotulos.nombres.filter((n) => conserva(n, n.caja));
  const mar = conserva(rotulos.mar, rotulos.mar?.caja), escala = conserva(rotulos.escala, rotulos.escala);
  return { queda: { deco: decoQueda, nombres, mar, escala }, cajas, sigue };
}

/** Salir: la base (lo que se queda) se mezcla sobre las zonas y sobre lo que se va con ellas. */
function empezarSalir(e, r) {
  const { queda: q, cajas, sigue } = calcularQueda(e, r);
  queda = q;
  marcarSalida(e, sigue);
  horno.empezar([...r.zonas, ...cajas]);
}

/** Crecer: el detalle de la costa nuevo, para mezclarlo con el de antes. */
function empezarCrecer(e, r) {
  if (!geo?.det || !e.campo) { crecer = null; return; }
  const nodos = nodosDe(e.campo, r.zonas);
  // el núcleo que crece va en las islas con íconos de antes y de después
  const islas = new Path2D(geo.islas);
  islas.addPath(islasConIconos(r.despues?.campo, e.calma));
  crecer = { detB: calcularDetalle(e, v.irregularidad / 100, islaPx(e, v.isla) / px, nodos, geo.det), cuadro: 0, recorte: caminoRects(r.zonas), islas };
}

/**
 * Redibuja la base dentro de las zonas con el campo que crece (el del SDK, el mismo del núcleo) más el detalle,
 * que pasa del de antes al nuevo. Mientras corre, la tinta de la costa se aclara y vuelve con la tierra quieta:
 * de noche, la tierra casi no contrasta y las líneas que barren serían un salto.
 */
function repintarZonas(e, r) {
  const s = r.suave, dA = geo.det, dB = crecer.detB, d = e.campo.d;
  const pieza = recortarCampo(e.campo, r.recorte, 2, (i) => d[i] + dA[i] + (dB[i] - dA[i]) * s);
  const cam = caminosTierra(pieza.campo, px, pieza.ox, pieza.oy);
  const lineas = 1 - 0.7 * suave(Math.min(1, r.k / 0.15, (1 - r.k) / 0.15));
  horno.repintarBase(e.noche, (c, pal) => {
    c.save();
    c.clip(crecer.recorte);
    pintar(c, pal, false, { caja: r.recorte, cam, lineas, islas: crecer.islas });
    c.restore();
  });
}

/**
 * La orilla viva (W5): afuera de las zonas de un reacomodo, siempre entera; adentro, se apaga en salir, no está en
 * crecer y vuelve en volver (la fase sigue: sale de t y de la posición).
 */
function dibujarOrillaViva(e, t) {
  if (!orillaViva || !geo?.orilla?.length) return;
  const c = e.ctx, r = e.reacomodo, tinta = e.paletaActual[2];
  const enTanda = r.zonas.length > 0 && (r.etapa === "salir" || r.etapa === "crecer" || r.etapa === "volver");
  if (!enTanda) { dibujarOrilla(c, geo.orilla, t, e.movBorde, tinta, px, 1); return; }
  c.save(); recortarZonas(c, r.zonas, ancho, alto, true); dibujarOrilla(c, geo.orilla, t, e.movBorde, tinta, px, 1); c.restore();
  const a = r.etapa === "salir" ? 1 - r.suave : r.etapa === "volver" ? r.suave : 0;
  if (a > 0.003) { c.save(); recortarZonas(c, r.zonas, ancho, alto, false); dibujarOrilla(c, geo.orilla, t, e.movBorde, tinta, px, a); c.restore(); }
}

// ---------- el fondo ----------
function opcionesCampo(e) {
  const isla = islaPx(e, val(e, "isla")), islaCss = isla / e.px, irr = val(e, "irregularidad") / 100;
  return {
    celda: Math.max(3, Math.round(6 * e.px)), radio: 14 * e.px, isla,
    ruido: { escala: 0.013 / e.px, amplitud: Math.min(irr * (12 + 0.8 * islaCss), 0.8 * islaCss) * e.px },
  };
}

function medidas(e) {
  E = e; ancho = e.ancho; alto = e.alto; px = e.px; orillaViva = e.movBorde > 0;
  horno.medidas(ancho, alto);
  geo = null; deco = null; rosa = null; crecer = null; queda = null;
  reiniciarAnimado(e);
}

crearFondo({
  fps: 30,
  etapas: true,
  campo: opcionesCampo,
  iniciar: medidas,
  redimensionar: medidas,
  geometria(e) {
    const r = e.reacomodo;
    if ((r.etapa === "volver" || r.etapa === "fundido") && geo) rehacerZonas(e, r);
    else armarTodo(e);
  },
  etapa(e, r) {
    if (!geo) return;
    if (r.etapa === "salir") empezarSalir(e, r);
    else if (r.etapa === "crecer") empezarCrecer(e, r);
    else if (r.etapa === "quieto") { horno.terminar(); crecer = null; queda = null; }
  },
  config(e, cambios) {
    // Semilla y valores ya rehicieron la geometría (geometria); acá solo lo que se hornea
    if (cambios.has("paleta") || cambios.has("idioma")) horno.invalidar();
  },
  puntero(e, x, y, dentro) {
    if (!dentro || !e.reacciones.puntero) return;
    if (Math.hypot(x - ultimaMancha.x, y - ultimaMancha.y) < 28 * e.px || reloj - ultimaMancha.t < 0.18) return;
    ultimaMancha = { x, y, t: reloj };
    sumarMancha(e, x, y, reloj, (7 + 9 * Math.random()) * e.px, Math.random() * TAU);
  },
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    const gen = crearNombres(crearAzar(e.semilla * 31 + ++clics));
    const enTierra = geo?.cd && e.obstaculos.length && muestrear(geo.cd, x, y) < 0;
    sumarMarca(e, x, y, reloj, enTierra ? gen.tierra() : gen.mar(), medidor);
    sumarMancha(e, x, y, reloj, 16 * e.px, Math.random() * TAU);
  },
  cuadro(e, t, dt) {
    reloj = t;
    if (!geo) return;
    const r = e.reacomodo;
    // Con la orilla quieta (borde 0), las líneas de agua van horneadas; con movimiento, se dibujan en cada cuadro
    if ((e.movBorde > 0) !== orillaViva) { orillaViva = e.movBorde > 0; horno.invalidar(); }
    // En crecer, la tierra se redibuja en las zonas; si un cuadro tarda, el siguiente se saltea (≥ 15 por segundo)
    if (r.etapa === "crecer" && crecer && (crecer.cuadro++ % (crecer.lento ? 2 : 1) === 0 || r.k >= 1)) {
      const t0 = performance.now();
      repintarZonas(e, r);
      crecer.lento = performance.now() - t0 > 8;
    }
    horno.dibujar(e.ctx, e.noche, { dia: e.paleta, noche: nocturna(e) }, r.etapa, r.k);
    dibujarOrillaViva(e, t);
    dibujarAnimado(e, t, dt, v.rosa ? rosa : null, geo.caminos?.tierra);
  },
});
