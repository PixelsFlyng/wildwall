// Cosmos: una nebulosa horneada (con estrellas lejanas, cúmulos y una galaxia) donde cada ícono o ventana abre un
// claro de vacío liso con su anillo de polvo y planetas en la orilla. Cada cuadro suma estrellas cercanas que titilan
// (con parallax y lente en el puntero), lunas que orbitan, fugaces, supernovas en los clics y el polvo que brilla con
// el sonido. Hecho con el esqueleto de islas del SDK; el borde animado es el anillo de polvo que gira y titila.
import { crearFondoDeIslas, alfaBorde } from "../_sdk/fabrica.js";
import { crearCapa, crearAzar, muestrear, anillos, camino, factorZona, recortarZonas, tocaZona, borrarNucleo } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { hornearNebulosa, prepararCielo, pintarCielo } from "./cielo.js";
import { NUCLEO, pintarClaros, pintarClarosSimple, prepararPolvo, pintarPolvo, sembrarPlanetas, dibujarPlaneta, posLuna } from "./claros.js";
import { bordeCosmos } from "./borde.js";

const TAU = Math.PI * 2;
const azarVivo = crearAzar(Date.now() & 0xffff); // fugaces y chispas: no hace falta que se repitan

let reloj = 0, cielo = null, polvo = new Float32Array(0), anilloPolvo = null, cercanas = [], lunas = [], tex = null, fx = null;
const nebs = new Map(), fugaces = [], novas = [], vista = { x: 0, y: 0, lente: 0 }, sprite = { clave: "", luz: null };

/** La nebulosa de esta paleta (la de cada variante se guarda aparte; no se recalcula si no cambia nada). */
function nebulosa(e, v, pal) {
  const clave = `${e.ancho}x${e.alto}:${e.px}:${e.semilla}:${pal.join()}:${v.nebulosa}`;
  if (!nebs.has(clave)) {
    if (nebs.size >= 3) nebs.delete(nebs.keys().next().value);
    nebs.set(clave, hornearNebulosa(e, v, pal));
  }
  return nebs.get(clave);
}

/** Estrellas cercanas (las que titilan y se mueven con el puntero): no están horneadas. */
function sembrarCercanas(e, v) {
  const azar = crearAzar(e.semilla + 9), n = Math.round(40 + 1.6 * v.estrellas);
  cercanas = Array.from({ length: n + Math.round(n * 0.8) }, (_, i) => ({
    noche: i >= n, // estas aparecen solo de noche
    x: azar.sig() * e.ancho, y: azar.sig() * e.alto, z: azar.entre(0.3, 1), s: 0.4 + Math.pow(azar.sig(), 2) * 0.8,
    fase: azar.entre(0, TAU), vel: azar.entre(0.6, 2.4), tinte: azar.entero(0, 2),
  }));
}

function luz(e, color) {
  const clave = color + e.px;
  if (clave === sprite.clave) return sprite.luz;
  const r = 8 * e.px, capa = crearCapa(r * 2, r * 2), g = capa.ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.12, conAlfa(color, 0.9)); g.addColorStop(0.35, conAlfa(color, 0.25)); g.addColorStop(1, conAlfa(color, 0));
  capa.ctx.fillStyle = g; capa.ctx.fillRect(0, 0, r * 2, r * 2);
  sprite.clave = clave; sprite.luz = capa.canvas;
  return sprite.luz;
}

const radioNova = (edad) => 18 + 300 * (1 - Math.pow(1 - Math.min(1, edad / 2.6), 3));

/** Cuánto se enciende una estrella cuando pasa la onda de una supernova. */
function destello(x, y, px) {
  let k = 0;
  for (const o of novas) {
    const edad = reloj - o.t, rad = radioNova(edad) * px, d = Math.abs(Math.hypot(x - o.x, y - o.y) - rad);
    if (d < 36 * px) k = Math.max(k, (1 - d / (36 * px)) * (1 - edad / 2.6));
  }
  return k;
}

function estrellasCercanas(c, e, t, son) {
  const px = e.px, r = e.reacomodo, pal = e.paletaActual, l = luz(e, mezclar(pal[4], pal[1], 0.2)), lw = l.width;
  const brillo = 0.75 + 0.8 * e.noche + 0.8 * son, mx = e.puntero.x, my = e.puntero.y, L = 130 * px;
  for (const s of cercanas) {
    if (s.noche && e.noche < 0.02) continue;
    let x = s.x + vista.x * s.z * 14 * px, y = s.y + vista.y * s.z * 14 * px;
    if (vista.lente > 0.01) { // lente gravitatoria: la luz se abre alrededor del puntero
      const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy);
      if (d < L && d > 0.5) { const f = vista.lente * Math.pow(1 - d / L, 2) * 26 * px; x += (dx / d) * f; y += (dy / d) * f; }
    }
    if (e.campo && muestrear(e.campo, x, y) < 4 * px) continue; // los claros quedan vacíos
    const tw = 0.5 + 0.5 * Math.sin(t * s.vel * (1 + son) + s.fase);
    const k = (0.25 + 0.75 * tw * tw) * brillo * (s.noche ? e.noche : 1) * factorZona(r, x, y) + destello(x, y, px);
    if (k <= 0.02) continue;
    const tam = lw * s.s * (0.7 + 0.3 * tw + 0.4 * son);
    c.globalAlpha = Math.min(1, k);
    c.drawImage(l, x - tam / 2, y - tam / 2, tam, tam);
  }
  c.globalAlpha = 1;
}

function dibujarLunas(c, e, t) {
  const px = e.px, r = e.reacomodo, col = mezclar(e.paletaActual[4], e.paletaActual[2], 0.25);
  for (const d of lunas) {
    const a = factorZona(r, d.x, d.y);
    if (a <= 0.02) continue;
    const [x, y, detras] = posLuna(d, t);
    if (detras && Math.hypot(x - d.x, y - d.y) < d.r + 1.5 * px) continue; // tapada por su planeta
    c.globalAlpha = a * 0.25; c.fillStyle = col;
    c.beginPath(); c.arc(x, y, 4 * px, 0, TAU); c.fill();
    c.globalAlpha = a; c.beginPath(); c.arc(x, y, 1.6 * px, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
}

function generarFugaz(e, v, dt) {
  if (dt > 0 && fugaces.length < 3 && azarVivo.sig() < (v.fugaces / 100) * 0.3 * dt) {
    const ang = azarVivo.entre(0.25, 0.75) + (azarVivo.sig() < 0.5 ? 0 : Math.PI - 1), px = e.px;
    fugaces.push({ x: azarVivo.sig() * e.ancho, y: azarVivo.sig() * e.alto * 0.7, dx: Math.cos(ang), dy: Math.sin(ang), vel: azarVivo.entre(700, 1100) * px, vida: 0, dura: azarVivo.entre(0.6, 1) });
  }
}

/** Fugaces, supernovas y el anillo de la lente, en una capa a la que después se le borra el núcleo de las islas. */
function dibujarEfectos(c, e, t, dt) {
  const px = e.px, pal = e.paletaActual, r = e.reacomodo, k = fx.ctx;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.clearRect(0, 0, e.ancho, e.alto);
  k.lineCap = "round";
  for (let i = fugaces.length - 1; i >= 0; i--) {
    const f = fugaces[i];
    f.vida += dt;
    if (f.vida > f.dura) { fugaces.splice(i, 1); continue; }
    const hx = f.x + f.dx * f.vel * f.vida, hy = f.y + f.dy * f.vel * f.vida, cola = 130 * px * Math.min(1, f.vida * 4);
    const a = Math.sin((f.vida / f.dura) * Math.PI) * factorZona(r, hx, hy);
    if (a <= 0.02) continue;
    const g = k.createLinearGradient(hx, hy, hx - f.dx * cola, hy - f.dy * cola);
    g.addColorStop(0, conAlfa(pal[4], 0.9 * a)); g.addColorStop(1, conAlfa(pal[1], 0));
    k.strokeStyle = g; k.lineWidth = 1.6 * px;
    k.beginPath(); k.moveTo(hx, hy); k.lineTo(hx - f.dx * cola, hy - f.dy * cola); k.stroke();
  }
  // Supernovas: destello, dos ondas de choque y chispas que se frenan
  for (let i = novas.length - 1; i >= 0; i--) {
    const o = novas[i], edad = t - o.t;
    if (edad > 2.6 || edad < 0) { novas.splice(i, 1); continue; }
    const a = 1 - edad / 2.6, rad = radioNova(edad) * px;
    const fl = k.createRadialGradient(o.x, o.y, 0, o.x, o.y, 70 * px);
    fl.addColorStop(0, conAlfa("#ffffff", 0.9 * a * a)); fl.addColorStop(0.3, conAlfa(pal[4], 0.4 * a * a)); fl.addColorStop(1, conAlfa(pal[1], 0));
    k.fillStyle = fl; k.fillRect(o.x - 70 * px, o.y - 70 * px, 140 * px, 140 * px);
    for (const [col, ancho, alfa, dr] of [[pal[4], 2, 0.8, 0], [mezclar(pal[1], pal[4], 0.4), 8, 0.2, 0], [pal[2], 1.2, 0.6, -22]]) {
      k.globalAlpha = alfa * a; k.strokeStyle = col; k.lineWidth = ancho * px;
      k.beginPath(); k.arc(o.x, o.y, Math.max(1, rad + dr * px), 0, TAU); k.stroke();
    }
    k.globalAlpha = a; k.fillStyle = pal[4];
    for (let j = 0; j < 20; j++) {
      const ang = j * 2.399 + o.giro, d = rad * (0.55 + 0.45 * ((j * 0.618) % 1));
      k.fillRect(o.x + Math.cos(ang) * d, o.y + Math.sin(ang) * d, 1.6 * px, 1.6 * px);
    }
    k.globalAlpha = 1;
  }
  if (vista.lente > 0.05) { // anillo de Einstein, apenas visible
    k.strokeStyle = conAlfa(pal[4], 0.12 * vista.lente); k.lineWidth = 1.2 * px;
    k.beginPath(); k.arc(e.puntero.x, e.puntero.y, 34 * px, 0, TAU); k.stroke();
  }
  borrarNucleo(k, e, NUCLEO);
  c.drawImage(fx.canvas, 0, 0);
}

/** El anillo de polvo brilla con el sonido (en medio de un reacomodo, solo afuera de las zonas). */
function polvoSonoro(c, e, son) {
  if (son < 0.03 || !anilloPolvo) return;
  const r = e.reacomodo, pal = e.paletaActual;
  c.save();
  if (r.etapa !== "quieto" && r.zonas?.length) recortarZonas(c, r.zonas, e.ancho, e.alto, true);
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = conAlfa(mezclar(pal[1], pal[4], 0.35), 0.45 * son); c.lineWidth = (4 + 8 * son) * e.px; c.stroke(anilloPolvo);
  c.strokeStyle = conAlfa(pal[4], 0.3 * son); c.lineWidth = 1.2 * e.px; c.stroke(anilloPolvo);
  c.restore();
}

function animar(c, e, v, t, dt) {
  reloj = t;
  const son = e.reacciones.sonido ? e.sonido : 0;
  const dentro = e.reacciones.puntero && e.puntero.dentro;
  const ox = dentro && v.parallax ? (e.puntero.x / e.ancho - 0.5) * 2 : 0, oy = dentro && v.parallax ? (e.puntero.y / e.alto - 0.5) * 2 : 0;
  const f = 1 - Math.exp(-dt * 3);
  vista.x += (ox - vista.x) * f; vista.y += (oy - vista.y) * f;
  vista.lente += ((dentro && e.reacomodo.etapa === "quieto" ? 1 : 0) - vista.lente) * f;
  polvoSonoro(c, e, son);
  estrellasCercanas(c, e, t, son);
  dibujarLunas(c, e, t);
  generarFugaz(e, v, dt);
  if (fugaces.length || novas.length || vista.lente > 0.05) dibujarEfectos(c, e, t, dt);
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: NUCLEO,
  campo: (e) => ({ celda: Math.max(3, Math.round(6 * e.px)), radio: 24 * e.px, ruido: { escala: 0.005 / e.px, amplitud: 16 * e.px } }),

  preparar(e, v, r) {
    if (r.etapa === "quieto" || !cielo) { cielo = prepararCielo(e, v); sembrarCercanas(e, v); }
    polvo = prepararPolvo(e, v);
    anilloPolvo = e.campo ? camino(anillos(e.campo, 9 * e.px)) : null;
    if (!tex || tex.canvas.width !== e.ancho || tex.canvas.height !== e.alto) { tex = crearCapa(e.ancho, e.alto); fx = crearCapa(e.ancho, e.alto); }
  },

  pintarBase(c, e, v, pal, caja) {
    pintarCielo(c, e, nebulosa(e, v, pal), cielo, pal, caja);
    pintarClaros(c, e, pal, caja, tex);
    pintarPolvo(c, polvo, pal);
  },

  pintarLiviana(c, e, v, pal, caja) {
    pintarCielo(c, e, nebulosa(e, v, e.noche > 0.5 ? e.paletaNoche : e.paleta), cielo, pal, caja);
    pintarClarosSimple(c, e, pal, caja);
  },

  sembrar(e, v, region, azar, otras) {
    const lista = sembrarPlanetas(e, v, region, azar, otras, true);
    const entera = region.length === 1 && region[0].w >= e.ancho && region[0].h >= e.alto;
    lunas = (entera ? [] : lunas.filter((d) => !tocaZona(region, d))).concat(lista.filter((d) => d.luna));
    return lista;
  },

  pintarDeco(c, e, d, pal, alfa, escala) { dibujarPlaneta(c, d, pal, e.px, alfa, escala); },

  borde(c, e, v, t, mov, alfa) { bordeCosmos(c, e, v, t, mov, alfa); },

  animar,

  puntero() {},
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    novas.push({ x, y, t: reloj, giro: azarVivo.entre(0, TAU) });
    if (novas.length > 5) novas.shift();
  },
});
