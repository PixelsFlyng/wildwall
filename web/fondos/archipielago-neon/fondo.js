// Archipiélago neón: placas oscuras con costa de neón sobre un mar con rejilla de horizonte y sol a rayas.
// Hecho con el esqueleto de islas del SDK (bases de día y de noche, reacomodo por zonas). La isla entera es de un
// solo color, liso bajo los íconos. El borde animado es una luz que recorre la costa y el halo que respira.
import { crearFondoDeIslas, alfaBorde } from "../_sdk/fabrica.js";
import { crearCapa, crearAzar, crearRuido, muestrear, enNucleo, factorZona, recortarZonas, tocaZona } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { prepararMar, pintarMar, dibujarReflejos } from "./mar.js";
import { pintarIslas, pintarPlacas, hornearBrillo, NUCLEO } from "./islas.js";
import { sembrarCircuitos, dibujarCircuito } from "./circuitos.js";
import { bordeNeon } from "./borde.js";
import { estelaNeon } from "./estela.js";

const TAU = Math.PI * 2;
const HONDO = { k: 24, F: 24 }; // los circuitos solo se apartan de lo muy hondo y de los íconos, no de toda la placa
let mar = null, particulas = [], faros = [], brillo = null, tex = null, ruido = crearRuido(1), reloj = 0;
const ondas = [], sprite = { clave: "", luz: null }, estela = { pts: [], cabeza: null };

function sembrarParticulas(e, v) {
  const azar = crearAzar(e.semilla + 77);
  ruido = crearRuido(e.semilla + 5);
  particulas = Array.from({ length: Math.round(v.particulas) }, () => ({
    x: azar.sig() * e.ancho, y: azar.sig() * e.alto, fase: azar.sig() * TAU, tam: 0.5 + azar.sig(), vida: 2,
  }));
}

function luz(e) {
  const clave = e.paletaActual[3] + e.paletaActual[4] + e.px;
  if (clave === sprite.clave) return sprite.luz;
  const r = 10 * e.px, capa = crearCapa(r * 2, r * 2), g = capa.ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.15, conAlfa(e.paletaActual[3], 0.8)); g.addColorStop(1, conAlfa(e.paletaActual[4], 0));
  capa.ctx.fillStyle = g; capa.ctx.fillRect(0, 0, r * 2, r * 2);
  sprite.clave = clave; sprite.luz = capa.canvas;
  return sprite.luz;
}

/** Corre `dibujar(alfa)` con el alfa de lo animado según el reacomodo: afuera de las zonas 1, adentro `alfaBorde`. */
function porZonas(c, e, dibujar) {
  const r = e.reacomodo;
  if (!r.zonas?.length || !["salir", "crecer", "volver"].includes(r.etapa)) { dibujar(1); return; }
  c.save(); recortarZonas(c, r.zonas, e.ancho, e.alto, true); dibujar(1); c.restore();
  const a = alfaBorde(r);
  if (a > 0.003) { c.save(); recortarZonas(c, r.zonas, e.ancho, e.alto, false); dibujar(a); c.restore(); }
}

/** Cuánto brilla un faro cuando pasa la onda de un clic. */
function destello(x, y, px) {
  let k = 0;
  for (const o of ondas) {
    const edad = reloj - o.t, rad = (40 + 380 * (1 - Math.pow(1 - edad / 2.2, 2))) * px;
    const d = Math.abs(Math.hypot(x - o.x, y - o.y) - rad);
    if (d < 40 * px) k = Math.max(k, (1 - d / (40 * px)) * (1 - edad / 2.2));
  }
  return k;
}

function animar(c, e, v, t, dt) {
  reloj = t;
  const px = e.px, r = e.reacomodo, pal = e.paletaActual, mov = e.movBorde;
  const b = v.brillo / 100, son = e.reacciones.sonido ? e.sonido : 0, tenue = 1 - 0.45 * e.noche;
  c.globalCompositeOperation = "lighter";

  // El halo respira (con el movimiento del borde) y late con el sonido; el de base ya está horneado
  const extra = b * (0.25 * mov * (0.5 + 0.5 * Math.sin(t * 0.8)) + 0.8 * son) * tenue;
  if (extra > 0.01 && brillo) porZonas(c, e, (a) => { c.globalAlpha = Math.min(1, extra * a); c.drawImage(brillo.canvas, 0, 0, e.ancho, e.alto); });
  if (e.reacciones.puntero && e.puntero.dentro && r.etapa === "quieto" && brillo) { // las costas cercanas se encienden
    c.save();
    c.beginPath(); c.arc(e.puntero.x, e.puntero.y, 170 * px, 0, TAU); c.clip();
    c.globalAlpha = 0.6 * b * tenue; c.drawImage(brillo.canvas, 0, 0, e.ancho, e.alto);
    c.restore();
  }

  if (v.sol) dibujarReflejos(c, e, mar, mezclar(mezclar(pal[2], pal[3], e.noche), "#ffffff", 0.35), t, (0.5 + 0.7 * son) * tenue, (x, y) => factorZona(r, x, y));

  // Partículas de luz que derivan sobre el agua (sobre las placas no se ven)
  const l = luz(e), lw = l.width, vel = 14 * px * (1 + 2 * son);
  for (const p of particulas) {
    const a = ruido.r2((p.x * 0.0015) / px, (p.y * 0.0015) / px + t * 0.03) * TAU;
    p.x += Math.cos(a) * vel * dt; p.y += Math.sin(a) * vel * dt; p.vida += dt;
    if (p.x < 0 || p.y < 0 || p.x > e.ancho || p.y > e.alto) {
      Object.assign(p, { x: Math.random() * e.ancho, y: Math.random() * e.alto, vida: 0 });
      continue;
    }
    const agua = e.campo ? Math.min(1, Math.max(0, (muestrear(e.campo, p.x, p.y) - 4 * px) / (12 * px))) : 1;
    const k = Math.min(1, p.vida / 1.5) * (0.35 + 0.35 * Math.sin(t * 2 + p.fase) + 0.5 * son) * agua * factorZona(r, p.x, p.y);
    if (k <= 0.02) continue;
    c.globalAlpha = Math.min(1, k) * tenue;
    const s = lw * p.tam * (0.6 + 0.4 * son);
    c.drawImage(l, p.x - s / 2, p.y - s / 2, s, s);
  }

  // Faros de los circuitos: titilan, y se encienden al paso de la onda de un clic
  for (const d of faros) {
    const a = factorZona(r, d.x, d.y);
    if (a <= 0.02) continue;
    const x = d.x + d.rel[4], y = d.y + d.rel[5];
    const k = a * Math.min(1, Math.pow(0.5 + 0.5 * Math.sin(t * d.vel + d.fase), 6) + destello(x, y, px) + 0.6 * son);
    if (k <= 0.02) continue;
    c.globalAlpha = 0.35 * k * tenue; c.fillStyle = pal[2];
    c.beginPath(); c.arc(x, y, 7 * px, 0, TAU); c.fill();
    c.globalAlpha = k; c.fillStyle = mezclar(pal[2], "#ffffff", 0.5);
    c.beginPath(); c.arc(x, y, 1.8 * px, 0, TAU); c.fill();
  }

  estelaNeon(c, e, estela, t, dt);

  // Ondas de neón de los clics
  for (let i = ondas.length - 1; i >= 0; i--) {
    const o = ondas[i], edad = t - o.t;
    if (edad > 2.2 || edad < 0) { ondas.splice(i, 1); continue; }
    const rad = (40 + 380 * (1 - Math.pow(1 - edad / 2.2, 2))) * px, k = 1 - edad / 2.2;
    for (const [color, ancho, alfa, dr] of [[pal[2], 10, 0.18, 0], [pal[2], 2.5, 0.9, 0], [pal[3], 1.5, 0.7, -18]]) {
      c.globalAlpha = alfa * k; c.strokeStyle = color; c.lineWidth = ancho * px;
      c.beginPath(); c.arc(o.x, o.y, Math.max(1, rad + dr * px), 0, TAU); c.stroke();
    }
  }
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  nucleo: HONDO,
  campo: (e) => ({ celda: Math.max(3, Math.round(6 * e.px)), radio: 18 * e.px, ruido: { escala: 0.006 / e.px, amplitud: 14 * e.px } }),

  preparar(e, v, r) {
    if (r.etapa === "quieto" || !mar) mar = prepararMar(e);
    if (r.etapa === "quieto" || !particulas.length || particulas.length !== Math.round(v.particulas)) sembrarParticulas(e, v);
    if (!brillo || brillo.canvas.width !== Math.round(e.ancho / 2)) brillo = crearCapa(e.ancho / 2, e.alto / 2);
    hornearBrillo(brillo, e, e.paleta);
    if (!tex || tex.canvas.width !== e.ancho || tex.canvas.height !== e.alto) tex = crearCapa(e.ancho, e.alto);
  },

  pintarBase(c, e, v, pal, caja) {
    const noche = pal === e.paletaNoche;
    pintarMar(c, e, mar, pal, v, noche, caja);
    pintarIslas(c, e, pal, caja, tex);
    if (brillo) { // el halo de base: el que respira se suma cada cuadro
      c.save();
      c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, (v.brillo / 100) * 0.55 * (noche ? 0.55 : 1));
      c.drawImage(brillo.canvas, 0, 0, e.ancho, e.alto);
      c.restore();
    }
  },

  pintarLiviana(c, e, v, pal, caja) {
    pintarMar(c, e, mar, pal, v, false, caja);
    pintarPlacas(c, e, pal, caja);
  },

  sembrar(e, v, region, azar, otras) {
    const lista = sembrarCircuitos(e, v, region, azar, otras, true).filter((d) => !enNucleo(e, d.x, d.y, d.rad, HONDO));
    const entera = region.length === 1 && region[0].w >= e.ancho && region[0].h >= e.alto;
    faros = (entera ? [] : faros.filter((d) => !tocaZona(region, d))).concat(lista.filter((d) => d.faro));
    return lista;
  },

  pintarDeco(c, e, d, pal, alfa, escala) { dibujarCircuito(c, d, pal, e.px, alfa, escala); },

  borde(c, e, v, t, mov, alfa) { bordeNeon(c, e, t, mov, alfa); },

  animar,

  puntero() {},
  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    ondas.push({ x, y, t: reloj });
    if (ondas.length > 6) ondas.shift();
  },
  config(e, v, cambios) {
    if (cambios.has("paleta") && brillo) hornearBrillo(brillo, e, e.paleta);
  },
});
