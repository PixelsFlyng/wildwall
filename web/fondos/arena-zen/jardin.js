// Lo estático del jardín: arena rastrillada, surcos concéntricos, borde de musgo, la isla de arena (con su núcleo de
// arena húmeda, liso, sin cuadrado) y las piedras. Todo se dibuja con anillos del campo, entero o solo dentro de una caja.
import { crearCapa, crearAzar, crearRuido, anillos, camino, pintarNucleo, muestrear, sembrar } from "../_sdk/wildwall.js";
import { conAlfa, aclarar, oscurecer, mezclar } from "../../comun/color.js";
import { colorIsla } from "./colores.js";

const TAU = Math.PI * 2;
export const NUCLEO = { k: 6, F: 20 };
const texturas = { clave: "", grano: null };

/** Mosaico de grano blanco y negro translúcido: no depende de la paleta. */
function grano(px) {
  const clave = String(px);
  if (texturas.clave === clave) return texturas.grano;
  const lado = 160, capa = crearCapa(lado, lado), img = capa.ctx.createImageData(lado, lado), azar = crearAzar(11);
  for (let i = 0; i < lado * lado; i++) {
    const r = azar.sig(), claro = r > 0.5, a = Math.abs(r - 0.5) * 2;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = claro ? 255 : 40;
    img.data[i * 4 + 3] = Math.round(a * a * a * 70);
  }
  capa.ctx.putImageData(img, 0, 0);
  texturas.clave = clave; texturas.grano = capa.canvas;
  return capa.canvas;
}

// Los contornos de un nivel dentro de una caja, como Path2D. Los dos bakes (día y noche) pintan lo mismo: se calcula una vez
// por campo, versión y caja, y se reusa (cuesta más que dibujarlo).
const contornos = { campo: null, version: -1, mapa: new Map() };
function contorno(campo, caja, nivel) {
  if (contornos.campo !== campo || contornos.version !== (campo?.version ?? 0) || contornos.mapa.size > 400) {
    contornos.campo = campo; contornos.version = campo?.version ?? 0; contornos.mapa.clear();
  }
  const clave = `${caja ? `${caja.x},${caja.y},${caja.w},${caja.h}` : "t"}|${nivel}`;
  let p = contornos.mapa.get(clave);
  if (!p) contornos.mapa.set(clave, p = camino(anillos(campo, nivel, caja)));
  return p;
}

/** Los niveles del campo (la costa de la isla es el 0): borde de musgo, surcos y el límite de los surcos rectos. */
export function niveles(v, px) {
  const L = v.tamano * px, sep = v.separacion * px;
  return { L, sep, anillos: Array.from({ length: v.anillos }, (_, k) => L + sep * (k + 0.9)), afuera: L + sep * (v.anillos + 0.4) };
}

/** Surcos rectos (algo ondulados) para la arena lejos de todo. */
function surcosRectos(e, sep, ondulacion) {
  const p = new Path2D(), px = e.px, ruido = crearRuido(e.semilla + 3), amp = ondulacion * sep * 0.9, paso = 14 * px;
  for (let y = sep / 2, j = 0; y < e.alto + sep; y += sep, j++) {
    p.moveTo(-paso, y);
    for (let x = 0; x <= e.ancho + paso; x += paso) p.lineTo(x, y + amp * ruido.r2(x * 0.0025 / px, j * 0.18));
  }
  return p;
}

/** Lo que no depende de dónde estén los íconos: surcos rectos y manchas de musgo. */
export function prepararBase(e, v) {
  const sep = v.separacion * e.px, az = crearAzar(e.semilla + 9);
  const manchas = [[], [], []];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 140; k++) manchas[i].push({ x: az.entre(0, e.ancho), y: az.entre(0, e.alto), r: az.entre(6, 22) * e.px });
  return { sep, rectos: surcosRectos(e, sep, v.ondulacion / 100), manchas };
}

function surco(c, path, sep, pal, px) {
  c.save(); c.translate(0.7 * px, 0.9 * px);
  c.strokeStyle = conAlfa(oscurecer(pal[1], 0.08), 0.9); c.lineWidth = sep * 0.34; c.stroke(path);
  c.restore();
  c.save(); c.translate(-0.6 * px, -0.8 * px);
  c.strokeStyle = conAlfa(aclarar(pal[0], 0.5), 0.75); c.lineWidth = sep * 0.15; c.stroke(path);
  c.restore();
}

/** De noche, la luz de la luna sobre la arena (se hornea antes que la isla, así la isla queda lisa). */
function luna(c, W, H) {
  const x = W * 0.86, y = -H * 0.15, g = c.createRadialGradient(x, y, 0, x, y, Math.hypot(W, H) * 0.9);
  g.addColorStop(0, "rgba(170, 195, 255, 0.3)");
  g.addColorStop(0.5, "rgba(120, 150, 230, 0.1)");
  g.addColorStop(1, "rgba(20, 30, 70, 0.25)");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}

/** Pinta la tierra (sin piedras) con una paleta [arena, surco, piedra, musgo, hoja]; el que llama ya recortó a `caja`. */
export function pintarTierra(c, e, g, v, pal, noche, caja) {
  const px = e.px, W = e.ancho, H = e.alto, n = niveles(v, px), campo = e.campo;
  c.lineCap = "round"; c.lineJoin = "round";
  c.fillStyle = pal[0]; c.fillRect(0, 0, W, H);
  const afuera = new Path2D();
  afuera.rect(0, 0, W, H); afuera.addPath(contorno(campo, caja, n.afuera));
  c.save(); c.clip(afuera, "evenodd"); surco(c, g.rectos, g.sep, pal, px); c.restore();
  const surcos = new Path2D(); // todos los surcos en un solo trazo: dos pasadas en vez de dos por surco
  for (const nivel of n.anillos) surcos.addPath(contorno(campo, caja, nivel));
  surco(c, surcos, g.sep, pal, px);
  const patron = c.createPattern(grano(px), "repeat");
  c.fillStyle = patron; c.fillRect(0, 0, W, H);
  if (noche) luna(c, W, H);
  // musgo: el borde de la isla
  const musgo = contorno(campo, caja, n.L);
  c.save();
  c.shadowColor = "rgba(0,0,0,0.25)"; c.shadowBlur = 6 * px; c.shadowOffsetY = 2 * px;
  c.fillStyle = pal[3]; c.fill(musgo);
  c.restore();
  c.save(); c.clip(musgo);
  for (let i = 0; i < 3; i++) { // manchas de musgo más claro y más oscuro
    c.fillStyle = conAlfa(i % 2 ? aclarar(pal[3], 0.25) : oscurecer(pal[3], 0.2), 0.35);
    for (const m of g.manchas[i]) {
      if (caja && (m.x + m.r < caja.x || m.x - m.r > caja.x + caja.w || m.y + m.r < caja.y || m.y - m.r > caja.y + caja.h)) continue;
      c.beginPath(); c.arc(m.x, m.y, m.r, 0, TAU); c.fill();
    }
  }
  c.fillStyle = patron; c.fillRect(0, 0, W, H);
  c.restore();
  c.strokeStyle = conAlfa(oscurecer(pal[3], 0.3), 0.7); c.lineWidth = 1.6 * px; c.stroke(musgo);
  c.strokeStyle = conAlfa(aclarar(pal[3], 0.3), 0.45); c.lineWidth = 1 * px; c.stroke(contorno(campo, caja, Math.max(1, n.L - 4 * px)));
  // la isla: arena húmeda clara que se oscurece hacia adentro hasta el núcleo liso (el color legible bajo los nombres)
  const isla = contorno(campo, caja, 0), nucleo = colorIsla(pal);
  c.fillStyle = mezclar(pal[0], nucleo, 0.88); c.fill(isla);
  c.save(); c.clip(isla); c.globalAlpha = 0.2; c.fillStyle = patron; c.fillRect(0, 0, W, H); c.restore();
  pintarNucleo(c, e, nucleo, NUCLEO, 1, caja);
  c.strokeStyle = conAlfa(oscurecer(pal[3], 0.35), 0.4); c.lineWidth = 2 * px; c.stroke(isla);
}

/** Versión liviana para el reacomodo: arena lisa, y la isla del color del núcleo (así no hay saltos al crecer). */
export function pintarLisa(c, e, pal, caja) {
  c.fillStyle = pal[0]; c.fillRect(0, 0, e.ancho, e.alto);
  if (e.noche > 0) { c.globalAlpha = e.noche; luna(c, e.ancho, e.alto); c.globalAlpha = 1; } // sin la luz de la luna el fundido de noche da un salto
  const isla = contorno(e.campo, caja, 0);
  c.fillStyle = colorIsla(pal); c.fill(isla);
  c.strokeStyle = conAlfa(oscurecer(pal[3], 0.35), 0.4); c.lineWidth = 2 * e.px; c.stroke(isla);
}

/** Piedritas a lo largo del borde exterior del musgo (a ~tamano px de la costa), en las zonas de `region`. */
export function sembrarPiedras(e, v, region, azar, otras) {
  if (!e.campo || v.piedras <= 0) return [];
  const px = e.px, L = v.tamano * px, lineal = (70 - 0.55 * v.piedras) * px;
  return sembrar({
    region, azar, otras, soloDentro: true, tope: 1500, separacion: 2 * px, paso: Math.sqrt(8 * px * lineal),
    crear: (x, y, a) => {
      if (Math.abs(muestrear(e.campo, x, y) - L) > 4 * px) return null;
      const r = a.entre(3, 9) * px;
      return { x, y, rad: r * 1.1, rx: r, ry: r * a.entre(0.6, 0.9), giro: a.entre(0, Math.PI), tono: a.entre(-0.15, 0.2) };
    },
  });
}

/** Una piedra; `a` (opacidad) y `s` (escala) para cuando aparece o se va. */
export function pintarPiedra(c, e, p, pal, a = 1, s = 1) {
  const px = e.px;
  c.save(); c.globalAlpha *= a; c.translate(p.x, p.y); c.rotate(p.giro); c.scale(s, s);
  c.fillStyle = "rgba(0,0,0,0.22)";
  c.beginPath(); c.ellipse(1.2 * px, 1.8 * px, p.rx, p.ry, 0, 0, TAU); c.fill();
  c.fillStyle = p.tono > 0 ? aclarar(pal[2], p.tono) : oscurecer(pal[2], -p.tono);
  c.beginPath(); c.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); c.fill();
  c.fillStyle = conAlfa(aclarar(pal[2], 0.55), 0.5);
  c.beginPath(); c.ellipse(-p.rx * 0.3, -p.ry * 0.35, p.rx * 0.45, p.ry * 0.3, 0, 0, TAU); c.fill();
  c.restore();
}
