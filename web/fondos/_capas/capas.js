// Motor de los fondos del editor: dibuja las capas de capas.json (F5) en orden.
// Las capas quietas seguidas se hornean juntas en un canvas; las animadas se dibujan en cada cuadro entre medio.
import { crearFondo, crearCapa, muestrear } from "../_sdk/wildwall.js";
import esquema from "../../comun/esquema-capas.json" with { type: "json" };
import { normalizarCapas, capasPorDefecto } from "./normalizar.js";
import { pintarFondo } from "./dibujar-fondo.js";
import { prepararTerreno, pintarTerreno, amplitudDe } from "./dibujar-terreno.js";
import { crearTransicion } from "./transicion.js";
import { prepararBorde, pintarBorde, bordeVivo } from "./dibujar-borde.js";
import { prepararDecoraciones, pintarDecoraciones } from "./dibujar-decoraciones.js";
import { prepararParticulas, pintarParticulas } from "./dibujar-particulas.js";
import { prepararReacciones, mundoDe, punteroReaccion, clicReaccion, pintarReacciones } from "./dibujar-reacciones.js";

let doc = capasPorDefecto(esquema);
let terrenos = [], estados = [], tramos = [], reaccion = null, particulasAntes = [];
const imagenes = new Map(), pedidas = new Set();
const lienzos = [];
const transicion = crearTransicion();
let nocheHorneada = -1, sucio = true, listo = false, reloj = 0;

const vivo = (capa) =>
  capa.tipo === "particulas" || capa.tipo === "reacciones" || (capa.tipo === "borde" && bordeVivo(capa)) || (capa.tipo === "decoraciones" && capa.animado);

/** Lee e.capas: sin capas, las de un fondo nuevo; si no pasan la validación, ninguna. */
function leerCapas(e) {
  doc = e.capas == null ? capasPorDefecto(esquema) : normalizarCapas(e.capas, esquema) ?? { formato: "wildwall-capas", v: 1, capas: [] };
  cargarImagenes(e);
}

/** Las imágenes salen de la carpeta del fondo (e.recursos) y se cargan una sola vez. */
function cargarImagenes(e) {
  if (typeof e.recursos !== "string") return;
  for (const capa of doc.capas) {
    const nombre = capa.imagen;
    if (!nombre || pedidas.has(nombre) || pedidas.size >= esquema.maxImagenes) continue;
    pedidas.add(nombre);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { imagenes.set(nombre, img); if (listo) preparar(e); };
    img.src = new URL(e.recursos + nombre, location.href).href;
  }
}

/** Distancia con signo a la costa más cercana (negativa en tierra); sin terrenos, a los obstáculos. */
function zona(e, x, y) {
  let s = Infinity;
  for (const t of terrenos) if (t.campo) s = Math.min(s, muestrear(t.campo, x, y) - t.L);
  if (s < Infinity) return s;
  return e.campo && e.obstaculos.length ? muestrear(e.campo, x, y) : 1e6;
}
const obstaculo = (e, x, y) => (e.campo && e.obstaculos.length ? muestrear(e.campo, x, y) : 1e6);

function preparar(e) {
  listo = true;
  terrenos = [];
  const z = (x, y) => zona(e, x, y);
  doc.capas.forEach((capa) => { if (capa.tipo === "terreno") terrenos.push(prepararTerreno(e, capa, terrenos.length)); });
  let iT = 0, iD = 0, iP = 0;
  const nuevasParticulas = [], reaccionAntes = reaccion;
  reaccion = null;
  estados = doc.capas.map((capa) => {
    switch (capa.tipo) {
      case "terreno": return terrenos[iT++];
      case "borde": return prepararBorde(e, capa, terrenos[capa.terreno]);
      case "decoraciones": return prepararDecoraciones(e, capa, iD++, z);
      case "particulas": { const p = prepararParticulas(e, capa, iP, z, particulasAntes[iP]); nuevasParticulas[iP++] = p; return p; }
      case "reacciones": reaccion = prepararReacciones(capa, reaccionAntes); return reaccion;
      default: return null;
    }
  });
  particulasAntes = nuevasParticulas;
  armarTramos();
  sucio = true;
}

/** Agrupa las capas visibles: [{horno: [i...], lienzo}] o {vivo: i}. El primer tramo siempre es un horno. */
function armarTramos() {
  tramos = [{ horno: [] }];
  doc.capas.forEach((capa, i) => {
    if (!capa.visible) return;
    if (vivo(capa)) tramos.push({ vivo: i });
    else {
      const u = tramos[tramos.length - 1];
      if (u.horno) u.horno.push(i); else tramos.push({ horno: [i] });
    }
  });
}

function pintarQuieta(c, e, i, pal) {
  const capa = doc.capas[i], st = estados[i];
  if (capa.tipo === "fondo") pintarFondo(c, e, capa, pal, imagenes);
  else if (capa.tipo === "terreno") pintarTerreno(c, e, st, pal, imagenes);
  else if (capa.tipo === "borde") pintarBorde(c, e, st, pal);
  else if (capa.tipo === "decoraciones") pintarDecoraciones(c, e, st, pal, imagenes);
}

/** Hornea los tramos quietos con la paleta del momento (se rehace al cambiar la paleta o la noche). */
function hornear(e) {
  const pal = e.paletaActual;
  let n = 0;
  for (const tr of tramos) {
    if (!tr.horno) continue;
    let l = lienzos[n];
    if (!l || l.canvas.width !== e.ancho || l.canvas.height !== e.alto) l = lienzos[n] = crearCapa(e.ancho, e.alto);
    const c = l.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    if (n === 0) { c.fillStyle = pal[0]; c.fillRect(0, 0, e.ancho, e.alto); }
    else c.clearRect(0, 0, e.ancho, e.alto);
    for (const i of tr.horno) pintarQuieta(c, e, i, pal);
    tr.lienzo = l;
    n++;
  }
  lienzos.length = n; // los que sobran se sueltan
  sucio = false;
  nocheHorneada = e.noche;
}

function pintarViva(c, e, i, t, dt, mundo) {
  const capa = doc.capas[i], st = estados[i], pal = e.paletaActual;
  if (capa.tipo === "borde") pintarBorde(c, e, st, pal, t, mundo.pulso);
  else if (capa.tipo === "decoraciones") pintarDecoraciones(c, e, st, pal, imagenes, t);
  else if (capa.tipo === "particulas") pintarParticulas(c, e, st, pal, imagenes, t, dt, mundo);
  else if (capa.tipo === "reacciones") pintarReacciones(c, e, st, pal, t, dt);
}

/** Hasta dónde un obstáculo cambia el dibujo: el mayor radio de terreno con su ruido y sus bordes, más 48 px. */
function alcance(e) {
  let mayor = 0, k = 0;
  const bordes = doc.capas.filter((c) => c.tipo === "borde");
  for (const capa of doc.capas) {
    if (capa.tipo !== "terreno") continue;
    const sobre = bordes.filter((b) => b.terreno === k).reduce((m, b) => Math.max(m, b.separacion * b.anillos + 7 * b.ancho), 0);
    mayor = Math.max(mayor, capa.radio * e.px + amplitudDe(e, capa) + sobre * e.px);
    k++;
  }
  return mayor + 48 * e.px;
}

function etapa(e, r) {
  if (r.etapa === "salir") transicion.empezar(e, doc, terrenos, imagenes);
  else if (r.etapa === "volver") transicion.cerrarCrecer(e, doc, terrenos, imagenes);
  else if (r.etapa === "quieto") transicion.terminar();
}

crearFondo({
  fps: 30,
  etapas: true,
  campo: (e) => ({ celda: Math.max(4, Math.round(10 * e.px)), radio: 6 * e.px, alcance: alcance(e) }),
  iniciar: leerCapas,
  redimensionar() { lienzos.length = 0; particulasAntes = []; transicion.terminar(); },
  geometria: preparar,
  etapa,
  config(e, cambios) {
    if (cambios.has("capas")) { leerCapas(e); preparar(e); }
    else if (cambios.has("semilla")) { particulasAntes = []; preparar(e); }
    else if (cambios.has("paleta")) sucio = true;
  },
  puntero(e, x, y, dentro) { if (reaccion && dentro && e.reacciones.puntero) punteroReaccion(reaccion, e, x, y, reloj); },
  clic(e, x, y) { if (reaccion && e.reacciones.clic) clicReaccion(reaccion, e, x, y, reloj); },
  cuadro(e, t, dt) {
    reloj = t;
    if (!listo) return;
    // Al anochecer la paleta cambia de a poco: se rehornea cuando la noche se movió lo suficiente o llegó al final
    const dn = Math.abs(e.noche - nocheHorneada);
    if (sucio || dn > 0.03 || (dn > 0 && (e.noche === 0 || e.noche === 1))) hornear(e);
    const c = e.ctx, base = mundoDe(reaccion, e);
    const mundo = { ...base, zona: (x, y) => zona(e, x, y), obstaculo: (x, y) => obstaculo(e, x, y) };
    for (const tr of tramos) {
      if (tr.horno) c.drawImage(tr.lienzo.canvas, 0, 0);
      else pintarViva(c, e, tr.vivo, t, dt, mundo);
    }
    if (e.reacomodo.etapa !== "quieto") {
      if (e.reacomodo.etapa === "crecer") transicion.crecer(e, doc, terrenos, imagenes);
      transicion.superponer(c, e);
    }
  },
});
