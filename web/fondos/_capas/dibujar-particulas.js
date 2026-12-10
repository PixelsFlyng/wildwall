// Capa `particulas`: puntos, burbujas, hojas, chispas, copos o una imagen que viajan en una dirección.
import { crearAzar, crearCapa } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";
import { sprite, brillo } from "./texturas.js";
import { enZona } from "./dibujar-decoraciones.js";

const TAU = Math.PI * 2;
const azarVivo = crearAzar(Date.now() & 0xffff);
const propios = new Map();

/** Formas propias de las partículas (las demás salen de texturas.js). */
function spriteDe(forma, color, s, px, imagen) {
  if (forma === "puntos" || forma === "chispas") return brillo(color, s * (forma === "chispas" ? 1.6 : 1.1));
  if (forma === "imagen") return sprite(forma, color, s * 2, px, imagen);
  const clave = `${forma}${color}${Math.round(s)}`;
  if (propios.has(clave)) return propios.get(clave);
  if (propios.size > 30) propios.clear();
  const lado = Math.ceil(s * 2.6) + 2, capa = crearCapa(lado, lado), c = capa.ctx, r = s;
  c.translate(lado / 2, lado / 2); c.strokeStyle = color; c.fillStyle = color;
  if (forma === "burbujas") {
    c.lineWidth = Math.max(1, r * 0.14); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.fillStyle = conAlfa(color, 0.15); c.fill();
    c.fillStyle = conAlfa("#ffffff", 0.7); c.beginPath(); c.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, TAU); c.fill();
  } else if (forma === "hojas") {
    c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 0.8, r, 0); c.quadraticCurveTo(0, r * 0.8, -r, 0); c.fill();
  } else { // copos
    c.lineWidth = Math.max(1, r * 0.16); c.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      c.rotate(TAU / 6);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r); c.moveTo(0, -r * 0.55); c.lineTo(r * 0.3, -r * 0.8); c.moveTo(0, -r * 0.55); c.lineTo(-r * 0.3, -r * 0.8); c.stroke();
    }
  }
  propios.set(clave, capa.canvas);
  return capa.canvas;
}

function lugar(e, capa, zona, azar) {
  for (let i = 0; i < 10; i++) {
    const x = azar.sig() * e.ancho, y = azar.sig() * e.alto;
    if (enZona(capa.donde, zona(x, y), 4 * e.px)) return [x, y];
  }
  return null;
}

/** Estado de una capa de partículas; si ya había uno compatible, sigue con las mismas. */
export function prepararParticulas(e, capa, indice, zona, previo) {
  if (previo && previo.lista.length === capa.cantidad && previo.capa.donde === capa.donde) { previo.capa = capa; return previo; }
  const azar = crearAzar(e.semilla + 500 + indice * 13), lista = [];
  for (let i = 0; i < capa.cantidad; i++) {
    const p = lugar(e, capa, zona, azar) ?? [azar.sig() * e.ancho, azar.sig() * e.alto];
    lista.push({ x: p[0], y: p[1], fase: azar.entre(0, TAU), giro: azar.entre(0, TAU), s: azar.entre(0.7, 1.3), vida: 1 });
  }
  return { capa, lista };
}

/**
 * Mueve y dibuja. mundo: {zona(x,y), obstaculo(x,y) (distancia a íconos y ventanas), empuje:{x,y,r,f}|null, rapidez, pulso}.
 */
export function pintarParticulas(c, e, p, pal, imagenes, t, dt, mundo) {
  const capa = p.capa, px = e.px, color = pal[capa.color], tam = capa.tamano * px;
  const img = capa.forma === "imagen" ? imagenes.get(capa.imagen) : null;
  if (capa.forma === "imagen" && !img) return;
  const sp = spriteDe(capa.forma, color, tam, px, img), w = sp.width;
  const ang = (capa.direccion * Math.PI) / 180, vel = capa.velocidad * 38 * px * mundo.rapidez;
  const gira = capa.forma === "hojas" || capa.forma === "copos" || capa.forma === "imagen";
  if (capa.forma === "chispas" || capa.forma === "puntos") c.globalCompositeOperation = "lighter";
  for (const q of p.lista) {
    const a = ang + 0.35 * Math.sin(t * 0.6 + q.fase);
    q.x += Math.cos(a) * vel * q.s * dt; q.y += Math.sin(a) * vel * q.s * dt;
    if (mundo.empuje) {
      const dx = q.x - mundo.empuje.x, dy = q.y - mundo.empuje.y, d = Math.hypot(dx, dy);
      if (d < mundo.empuje.r && d > 0.1) { const f = (1 - d / mundo.empuje.r) * mundo.empuje.f * dt; q.x += (dx / d) * f; q.y += (dy / d) * f; }
    }
    if (capa.evitar) { // se desliza afuera de íconos y ventanas siguiendo el campo
      const d = mundo.obstaculo(q.x, q.y), m = 6 * px;
      if (d < m) {
        const gx = mundo.obstaculo(q.x + 2 * px, q.y) - mundo.obstaculo(q.x - 2 * px, q.y), gy = mundo.obstaculo(q.x, q.y + 2 * px) - mundo.obstaculo(q.x, q.y - 2 * px), gl = Math.hypot(gx, gy) || 1;
        const k = Math.min(m - d, 40 * px * dt * 4);
        q.x += (gx / gl) * k; q.y += (gy / gl) * k;
      }
    }
    // al salir de la pantalla vuelve por el otro lado; si cae fuera de su zona, renace en otro lugar
    const mg = w;
    if (q.x < -mg) q.x += e.ancho + 2 * mg; else if (q.x > e.ancho + mg) q.x -= e.ancho + 2 * mg;
    if (q.y < -mg) q.y += e.alto + 2 * mg; else if (q.y > e.alto + mg) q.y -= e.alto + 2 * mg;
    if (capa.donde !== "todo" && !enZona(capa.donde, mundo.zona(q.x, q.y), 2 * px)) {
      const n = lugar(e, capa, mundo.zona, azarVivo);
      if (n) { q.x = n[0]; q.y = n[1]; q.vida = 0; }
    }
    q.vida = Math.min(1, q.vida + dt);
    const s = q.s * (1 + mundo.pulso * 0.8), ws = w * s;
    c.globalAlpha = capa.opacidad * q.vida * (capa.forma === "chispas" ? 0.55 + 0.45 * Math.sin(t * 9 + q.fase) : 1);
    if (gira) {
      c.save(); c.translate(q.x, q.y); c.rotate(q.giro + t * (0.6 + q.s * 0.5) * (q.fase > Math.PI ? 1 : -1));
      c.drawImage(sp, -ws / 2, -ws / 2, ws, ws); c.restore();
    } else c.drawImage(sp, q.x - ws / 2, q.y - ws / 2, ws, ws);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
}
