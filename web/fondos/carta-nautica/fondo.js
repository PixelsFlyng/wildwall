// Carta náutica: los íconos y las ventanas son islas lisas, enteras del color legible (sin cuadrado: W4),
// rodeadas de isóbatas, sondeos y boyas. Lo estático se hornea (día y noche, con y sin decoraciones) y cada
// cuadro suma las sondas vivas de la orilla, las boyas, el sonar y las marcas. El reacomodo va por etapas (V2)
// y conserva todo lo que cae fuera de las zonas.
import { crearFondo, crearCapa, muestrear, islaPx, enNucleo } from "../_sdk/wildwall.js";
import { conAlfa, paletaNocturna } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { caminosCarta, puntosOrilla, pintarCarta, FUENTE } from "./dibujo.js";
import { elegirRosa, rotularIsobatas, sondear, ubicarBoyas, esquinasLibres, cajasEsquina, cajaRotulo, cajaSondeo } from "./ubicar.js";
import { crearHorno, recortarCampo, caminoRects, anillos, toca } from "./etapas.js";
import { dibujarSondas } from "./sondas.js";

const TAU = Math.PI * 2;
const DEFECTOS = {};
for (const g of manifiesto.grupos) for (const k of g.controles) DEFECTOS[k.clave] = k.defecto;
const leerValores = (e) => Object.fromEntries(Object.keys(DEFECTOS).map((k) => [k, Number.isFinite(e.valores[k]) ? e.valores[k] : DEFECTOS[k]]));
function nocturna(e) {
  const p = manifiesto.paletas.find((q) => q.colores.join() === e.paleta.join());
  return p?.noche ?? paletaNocturna(e.paleta);
}

let v = { ...DEFECTOS }, geo = null, crecer = null, reloj = 0, entorno = null;
let rosa = null, rotulos = [], sondeos = [], boyas = [], esquinas = [];
let queda = null; // en un reacomodo, lo horneado que se queda: {rotulos, sondeos, esquinas}
const SIN_DECO = { rotulos: [], sondeos: [], esquinas: [] };
const sonar = { x: 0, y: 0, k: 0 }, marcas = [];
const brillos = { clave: "", roja: null, verde: null };
const medidor = crearCapa(1, 1).ctx; // para medir el texto de las marcas
// Sin `conDeco` (la base del reacomodo) van solo las decoraciones que se quedan
const horno = crearHorno((c, pal, conDeco) => {
  if (geo) pintarCarta(c, pal, { e: entorno, v, cam: geo.cam, puntos: geo.puntos, rosa, ...(conDeco ? { rotulos, sondeos, esquinas } : queda ?? SIN_DECO) });
});

const libreDe = (e) => (x, y) => (e.campo && e.obstaculos.length ? muestrear(e.campo, x, y) : 1e6);
const lienzo = (e) => ({ x: 0, y: 0, w: e.ancho, h: e.alto });

function armarCaminos(e) {
  const hay = e.campo && e.obstaculos.length;
  return {
    cam: hay ? caminosCarta(e.campo, v, e.px) : null,
    puntos: hay ? puntosOrilla(libreDe(e), lienzo(e), e.px, e.semilla) : new Float32Array(0),
    boyas: hay ? anillos(e.campo, v.separacion * e.px * 0.7) : [],
    calma: e.calma,
  };
}

/** Todo de una: al iniciar, al redimensionar y con cambios de semilla o valores. */
function armarTodo(e) {
  v = leerValores(e);
  geo = armarCaminos(e);
  const libre = libreDe(e);
  rosa = v.rosa ? elegirRosa(e, libre) : null;
  rotulos = geo.cam ? rotularIsobatas(e, geo.cam.niveles, rosa) : [];
  sondeos = sondear(e, libre, v.sondeos, rosa, rotulos);
  boyas = ubicarBoyas(e, geo.boyas, v.boyas);
  esquinas = v.grilla ? esquinasLibres(e, libre) : [];
  horno.invalidar();
}

/** Volver (o el fundido corto): rehace solo lo de las zonas y conserva lo que se quedó. */
function rehacerZonas(e, r) {
  const region = horno.region?.rects ?? r.zonas, libre = libreDe(e), sigue = queda ?? calcularQueda(e, r).queda;
  geo = armarCaminos(e); // con azar fijo por lugar: afuera de las zonas sale igual que antes
  rotulos = geo.cam ? rotularIsobatas(e, geo.cam.niveles, rosa, sigue.rotulos, r, region) : [];
  sondeos = sondear(e, libre, v.sondeos, rosa, rotulos, sigue.sondeos, r, region);
  boyas = ubicarBoyas(e, geo.boyas, v.boyas, boyas, r);
  esquinas = v.grilla ? esquinasLibres(e, libre, sigue.esquinas, r) : [];
  horno.rehacerRegion();
}

const PUNTOS = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]];
const igual = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;

/**
 * Lo que se queda en un reacomodo: lo de afuera de las zonas y, adentro, lo que no está donde el campo cambia
 * ni cerca de una calma que llega. Marca también las boyas que salen. Devuelve {queda, cajas} (cajas: lo que se va).
 */
function calcularQueda(e, r) {
  const px = e.px, A = r.antes?.campo, B = r.despues?.campo, m = 30 * px;
  const llegan = e.calma.filter((q) => !geo.calma.some((p) => igual(p, q))).map((q) => ({ x: q.x - m, y: q.y - m, w: q.w + 2 * m, h: q.h + 2 * m }));
  const sigue = (b) => !toca(b, r.zonas) || (!!A && !!B && !toca(b, llegan)
    && PUNTOS.every(([fx, fy]) => Math.abs(muestrear(B, b.x + b.w * fx, b.y + b.h * fy) - muestrear(A, b.x + b.w * fx, b.y + b.h * fy)) <= 2 * px));
  const cajas = [];
  const filtrar = (lista, caja) => lista.filter((q) => {
    const bs = [].concat(caja(q));
    if (bs.every(sigue)) return true;
    cajas.push(...bs);
    return false;
  });
  const q = {
    rotulos: filtrar(rotulos, (x) => cajaRotulo(x, px)),
    sondeos: filtrar(sondeos, (x) => cajaSondeo(x, px)),
    esquinas: filtrar(esquinas, (k) => cajasEsquina(e, k)),
  };
  for (const b of boyas) b.sale = !sigue({ x: b.x - 26 * px, y: b.y - 32 * px, w: 52 * px, h: 52 * px });
  return { queda: q, cajas };
}

/** Salir: la base (lo que se queda) se mezcla sobre las zonas y sobre lo que se va con ellas. */
function empezarSalir(e, r) {
  const { queda: q, cajas } = calcularQueda(e, r);
  queda = q;
  horno.empezar([...r.zonas, ...cajas]);
}

/** Redibuja la base dentro de las zonas con el campo interpolado del SDK. */
function repintarZonas(e, r) {
  const d = e.campo.d, A = r.antes.campo.d, B = r.despues.campo.d, s = r.suave;
  const pieza = recortarCampo(e.campo, r.recorte, 2, (i) => d[i]);
  const lejano = recortarCampo(e.campo, r.recorte, 2, (i) => A[i] + (B[i] - A[i]) * s);
  const cam = caminosCarta(pieza.campo, v, e.px, pieza.ox, pieza.oy, lejano.campo, crecer.tope);
  const puntos = puntosOrilla(libreDe(e), r.recorte, e.px, e.semilla);
  horno.repintarBase(e.noche, (c, pal) => {
    c.save();
    c.clip(crecer.recorte);
    pintarCarta(c, pal, { e, v, cam, puntos, rosa, ...(queda ?? SIN_DECO) });
    c.restore();
  });
}

// ---------- lo animado ----------
/** Progreso propio de cada boya: escalonado de hasta 120 ms y una curva suave. */
function progreso(r, o, duracion) {
  const demora = (Math.abs(Math.sin(o.x * 12.9898 + o.y * 78.233)) * 120) / duracion;
  const k = Math.min(1, Math.max(0, (r.k - demora) / (1 - 120 / duracion)));
  return k * k * (3 - 2 * k);
}

function alfa(e, o) {
  const r = e.reacomodo;
  if (r.etapa === "salir" && o.sale) return 1 - progreso(r, o, 450);
  if (r.etapa === "crecer" && o.sale) return 0;
  if (r.etapa === "volver" && o.nueva) return progreso(r, o, 600);
  return 1;
}

/** Destello de una boya: un halo radial horneado por color. */
function brillo(color, px) {
  const r = 26 * px, capa = crearCapa(r * 2, r * 2), g = capa.ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, conAlfa(color, 0.95)); g.addColorStop(0.18, conAlfa(color, 0.55)); g.addColorStop(1, conAlfa(color, 0));
  capa.ctx.fillStyle = g; capa.ctx.fillRect(0, 0, r * 2, r * 2);
  return capa.canvas;
}

/** El agua (todo menos las islas) para recortar: se arma una vez por costa, no en cada cuadro. */
let agua = { cam: null, ancho: 0, alto: 0, camino: null };
function aguaDe(e) {
  if (agua.cam !== geo.cam || agua.ancho !== e.ancho || agua.alto !== e.alto) {
    const camino = new Path2D();
    camino.rect(0, 0, e.ancho, e.alto);
    camino.addPath(geo.cam.costa);
    agua = { cam: geo.cam, ancho: e.ancho, alto: e.alto, camino };
  }
  return agua.camino;
}

function dibujarBoyas(e, t) {
  const c = e.ctx, px = e.px, [papel, , lineas, roja, verde] = e.paletaActual;
  const clave = `${roja}${verde}${px}`;
  if (clave !== brillos.clave) { brillos.clave = clave; brillos.roja = brillo(roja, px); brillos.verde = brillo(verde, px); }
  const conSonido = e.reacciones.sonido && e.sonido > 0.02;
  for (const b of boyas) {
    const a = alfa(e, b);
    if (a <= 0.01) continue;
    // Destello corto cada `periodo` segundos; con sonido, el destello sigue al nivel
    const ciclo = ((t + b.fase) % b.periodo) / b.periodo;
    const patron = ciclo < 0.12 ? Math.sin((ciclo / 0.12) * Math.PI) : 0;
    const luz = conSonido ? Math.max(patron * 0.4, Math.min(1, e.sonido * 1.4)) : patron;
    const h = brillos[b.roja ? "roja" : "verde"], s = 0.6 + 0.4 * a;
    if (luz > 0.01) {
      c.globalAlpha = luz * (0.7 + 0.3 * e.noche) * a;
      c.drawImage(h, b.x - h.width / 2, b.y - 6 * px - h.height / 2);
    }
    c.globalAlpha = a;
    c.save(); c.translate(b.x, b.y); c.scale(s, s);
    c.fillStyle = b.roja ? roja : verde; c.strokeStyle = lineas; c.lineWidth = 0.8 * px;
    c.beginPath(); // cuerpo: lata (roja) o cono (verde)
    if (b.roja) c.rect(-3 * px, -9 * px, 6 * px, 8 * px);
    else { c.moveTo(0, -10 * px); c.lineTo(4 * px, -1 * px); c.lineTo(-4 * px, -1 * px); c.closePath(); }
    c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0, 0, 6 * px, 2 * px, 0, 0, TAU);
    c.fillStyle = conAlfa(papel, 0.7); c.fill(); c.stroke();
    c.restore();
  }
  c.globalAlpha = 1;
}

function dibujarSonar(e, t, dt) {
  const objetivo = e.reacciones.puntero && e.puntero.dentro ? 1 : 0;
  sonar.k += (objetivo - sonar.k) * (1 - Math.exp(-dt / 0.35));
  if (objetivo) { sonar.x = e.puntero.x; sonar.y = e.puntero.y; }
  if (sonar.k < 0.01) return;
  const c = e.ctx, px = e.px, R = 150 * px, lineas = e.paletaActual[2], a = t * 2.2;
  c.save();
  c.beginPath(); c.arc(sonar.x, sonar.y, R, 0, TAU); c.clip();
  const g = c.createConicGradient(a - 1.1, sonar.x, sonar.y);
  g.addColorStop(0, conAlfa(lineas, 0)); g.addColorStop(0.17, conAlfa(lineas, 0.32 * sonar.k)); g.addColorStop(0.175, conAlfa(lineas, 0));
  c.fillStyle = g; c.fillRect(sonar.x - R, sonar.y - R, R * 2, R * 2);
  c.restore();
  c.strokeStyle = conAlfa(lineas, 0.6 * sonar.k); c.lineWidth = 1 * px;
  c.beginPath(); c.moveTo(sonar.x, sonar.y); c.lineTo(sonar.x + Math.cos(a) * R, sonar.y + Math.sin(a) * R); c.stroke();
  for (let i = 0; i < 2; i++) { // ecos que se abren
    const f = (t * 0.7 + i / 2) % 1;
    c.strokeStyle = conAlfa(lineas, 0.45 * sonar.k * (1 - f));
    c.beginPath(); c.arc(sonar.x, sonar.y, R * f, 0, TAU); c.stroke();
  }
}

/** ¿La marca toca el núcleo de una isla (bajo un ícono)? Esa no se dibuja. */
const tocaNucleo = (e, m) => !!e.campo && [[m.x, m.y], [m.x + 14 * e.px + m.w / 2, m.y - 12 * e.px], [m.x + 14 * e.px + m.w, m.y - 12 * e.px]]
  .some(([x, y]) => enNucleo(e, x, y, 12 * e.px));

function dibujarMarcas(e, t) {
  const c = e.ctx, px = e.px, [papel, , , acento] = e.paletaActual;
  for (let i = marcas.length - 1; i >= 0; i--) {
    const m = marcas[i], edad = t - m.t;
    if (edad > 7 || edad < 0) { marcas.splice(i, 1); continue; }
    if (tocaNucleo(e, m)) continue;
    const k = Math.min(1, edad / 0.8), alfaM = edad > 5 ? 1 - (edad - 5) / 2 : 1;
    c.globalAlpha = alfaM;
    c.strokeStyle = acento; c.lineWidth = 1.4 * px; c.setLineDash([8 * px, 5 * px]);
    c.beginPath(); c.moveTo(m.ox, m.oy); c.lineTo(m.ox + (m.x - m.ox) * k, m.oy + (m.y - m.oy) * k); c.stroke();
    c.setLineDash([]);
    if (k >= 1) {
      c.beginPath(); c.arc(m.x, m.y, 7 * px, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(m.x - 11 * px, m.y); c.lineTo(m.x + 11 * px, m.y); c.moveTo(m.x, m.y - 11 * px); c.lineTo(m.x, m.y + 11 * px); c.stroke();
      c.font = `italic ${Math.round(12 * px)}px ${FUENTE}`; c.textAlign = "left"; c.textBaseline = "middle";
      c.lineWidth = 3 * px; c.strokeStyle = conAlfa(papel, 0.85);
      c.strokeText(m.texto, m.x + 14 * px, m.y - 12 * px);
      c.fillStyle = acento; c.fillText(m.texto, m.x + 14 * px, m.y - 12 * px);
      c.textAlign = "start"; c.textBaseline = "alphabetic";
    }
  }
  c.globalAlpha = 1;
}

// ---------- el fondo ----------
function medidas(e) {
  entorno = e;
  horno.medidas(e.ancho, e.alto);
  geo = null; crecer = null; queda = null;
}

function opcionesCampo(e) {
  const isla = islaPx(e, Number.isFinite(e.valores.isla) ? e.valores.isla : DEFECTOS.isla);
  return { celda: Math.max(3, Math.round(6 * e.px)), radio: 18 * e.px, isla, ruido: { escala: 0.007 / e.px, amplitud: Math.min(16 * e.px, 0.6 * isla) } };
}
/** Hasta dónde llega el agua en el campo interpolado de crecer (el tope del SDK: isla + amplitud + calma). */
const topeAgua = (e) => { const o = opcionesCampo(e); return o.isla + o.ruido.amplitud + 12 * e.px; };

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
    else if (r.etapa === "crecer") crecer = e.campo && r.antes?.campo && r.despues?.campo ? { recorte: caminoRects(r.zonas), cuadro: 0, lento: false, tope: topeAgua(e) } : null;
    else if (r.etapa === "quieto") { horno.terminar(); crecer = null; queda = null; }
  },
  config(e, cambios) {
    // Semilla y valores ya rehicieron la geometría (geometria); acá, lo que se hornea
    if (cambios.has("paleta")) horno.invalidar();
  },
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    const o = rosa ?? { x: e.ancho / 2, y: e.alto / 2 };
    const rumbo = Math.round(((Math.atan2(y - o.y, x - o.x) * 180) / Math.PI + 450) % 360);
    const millas = (Math.hypot(x - o.x, y - o.y) / e.px / 60).toFixed(1).replace(".", e.idioma === "es" ? "," : ".");
    const texto = `${String(rumbo).padStart(3, "0")}° · ${millas} M`;
    medidor.font = `italic ${Math.round(12 * e.px)}px ${FUENTE}`;
    const m = { x, y, ox: o.x, oy: o.y, t: reloj, texto, w: medidor.measureText(texto).width };
    if (tocaNucleo(e, m)) return;
    marcas.push(m);
    if (marcas.length > 4) marcas.shift();
  },
  cuadro(e, t, dt) {
    reloj = t;
    if (!geo) return;
    const r = e.reacomodo;
    // En crecer, la tierra se redibuja en las zonas; si un cuadro tarda, el siguiente se saltea (≥ 15 por segundo)
    if (r.etapa === "crecer" && crecer && crecer.cuadro++ % (crecer.lento ? 2 : 1) === 0) {
      const t0 = performance.now();
      repintarZonas(e, r);
      crecer.lento = performance.now() - t0 > 8;
    }
    horno.dibujar(e.ctx, e.noche, { dia: e.paleta, noche: nocturna(e) }, r.etapa, r.k);
    dibujarSondas(e, t, e.paletaActual[2]);
    const c = e.ctx;
    // El sonar y las boyas, solo en el agua (nunca sobre una isla); las marcas, afuera del núcleo
    c.save();
    if (geo.cam) c.clip(aguaDe(e), "evenodd");
    dibujarSonar(e, t, dt);
    dibujarBoyas(e, t);
    c.restore();
    dibujarMarcas(e, t);
  },
});
