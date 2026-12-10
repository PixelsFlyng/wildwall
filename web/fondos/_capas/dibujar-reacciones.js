// Capa `reacciones`: qué pasa con el puntero, el clic y el sonido. Dibuja sus efectos y,
// con `mundo`, les dice a las otras capas cuánto empujar, acelerar o latir.
import { conAlfa } from "../../comun/color.js";
import { brillo, sprite } from "./texturas.js";

const TAU = Math.PI * 2;

export function prepararReacciones(capa, previo) {
  if (previo) { previo.capa = capa; return previo; }
  return { capa, ondas: [], chispas: [], flores: [], estela: [], ultima: { x: -1e9, y: -1e9, t: -1 }, sonidoAntes: 0, ultimoLatido: -1 };
}

/** Lo que las demás capas necesitan saber en este cuadro. */
export function mundoDe(st, e) {
  const capa = st?.capa, k = capa?.intensidad ?? 0;
  const pun = !!capa && e.reacciones.puntero && e.puntero.dentro, son = capa && e.reacciones.sonido ? e.sonido : 0;
  return {
    empuje: pun && capa.puntero === "empuje" ? { x: e.puntero.x, y: e.puntero.y, r: capa.radio * e.px, f: 320 * e.px * k } : null,
    rapidez: capa?.sonido === "particulas" ? 1 + 3 * son * k : 1,
    pulso: capa?.sonido === "pulso" ? son * k : 0,
  };
}

export function punteroReaccion(st, e, x, y, reloj) {
  const capa = st.capa;
  if (capa.puntero === "onda") {
    if (Math.hypot(x - st.ultima.x, y - st.ultima.y) < 26 * e.px || reloj - st.ultima.t < 0.15) return;
    st.ultima = { x, y, t: reloj };
    st.ondas.push({ x, y, t: reloj, r: capa.radio * 0.6, vida: 1.2 });
  } else if (capa.puntero === "estela") st.estela.push({ x, y, t: reloj });
  if (st.estela.length > 50) st.estela.shift();
  if (st.ondas.length > 24) st.ondas.shift();
}

export function clicReaccion(st, e, x, y, reloj) {
  const capa = st.capa;
  if (capa.clic === "onda") for (let k = 0; k < 3; k++) st.ondas.push({ x, y, t: reloj + k * 0.18, r: capa.radio * 1.6, vida: 1.8 });
  else if (capa.clic === "estallido")
    for (let k = 0; k < 36; k++) { const a = Math.random() * TAU, v = (60 + Math.random() * 220) * e.px; st.chispas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: reloj }); }
  else if (capa.clic === "flores")
    for (let k = 0; k < 9; k++) { const a = Math.random() * TAU, d = Math.random() * capa.radio * 0.4 * e.px; st.flores.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, t: reloj + k * 0.06, s: 0.6 + Math.random() * 0.7, giro: Math.random() * TAU }); }
  while (st.ondas.length > 24) st.ondas.shift();
  while (st.chispas.length > 160) st.chispas.shift();
  while (st.flores.length > 45) st.flores.shift();
}

export function pintarReacciones(c, e, st, pal, t, dt) {
  const capa = st.capa, px = e.px, k = capa.intensidad, acento = pal[3], detalle = pal[4];
  const son = e.reacciones.sonido ? e.sonido : 0;
  // Sonido: anillos que salen de los obstáculos con cada golpe, o un brillo que late
  if (capa.sonido === "ondas" && son - st.sonidoAntes > 0.12 && t - st.ultimoLatido > 0.25) {
    st.ultimoLatido = t;
    for (const r of e.obstaculos.slice(0, 8)) st.ondas.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, t, r: Math.max(r.w, r.h) / px / 2 + capa.radio * 0.8, vida: 1.4, desde: Math.max(r.w, r.h) / 2 });
  }
  st.sonidoAntes = son;
  c.save();
  c.globalCompositeOperation = "lighter";
  if (capa.sonido === "pulso" && son > 0.01) {
    const g = c.createRadialGradient(e.ancho / 2, e.alto / 2, Math.min(e.ancho, e.alto) * 0.2, e.ancho / 2, e.alto / 2, Math.hypot(e.ancho, e.alto) / 2);
    g.addColorStop(0, conAlfa(acento, 0)); g.addColorStop(1, conAlfa(acento, 0.22 * son * k));
    c.fillStyle = g; c.fillRect(0, 0, e.ancho, e.alto);
  }
  if (e.reacciones.puntero && e.puntero.dentro && capa.puntero === "brillo") {
    const b = brillo(detalle, capa.radio * px);
    c.globalAlpha = 0.55 * k; c.drawImage(b, e.puntero.x - b.width / 2, e.puntero.y - b.height / 2); c.globalAlpha = 1;
  }
  for (let i = st.ondas.length - 1; i >= 0; i--) {
    const o = st.ondas[i], edad = t - o.t;
    if (edad < 0) continue;
    if (edad > o.vida) { st.ondas.splice(i, 1); continue; }
    const f = edad / o.vida, r = (o.desde ?? 0) + o.r * px * (1 - Math.pow(1 - f, 2));
    c.strokeStyle = acento; c.globalAlpha = (1 - f) * k * 0.9; c.lineWidth = (1 + 2.5 * (1 - f)) * px;
    c.beginPath(); c.arc(o.x, o.y, Math.max(1, r), 0, TAU); c.stroke();
  }
  for (let i = st.chispas.length - 1; i >= 0; i--) {
    const ch = st.chispas[i], edad = t - ch.t;
    if (edad > 1.3) { st.chispas.splice(i, 1); continue; }
    ch.x += ch.vx * dt; ch.y += ch.vy * dt; ch.vx *= 1 - 1.8 * dt; ch.vy *= 1 - 1.8 * dt;
    const b = brillo(i % 2 ? acento : detalle, 6 * px);
    c.globalAlpha = (1 - edad / 1.3) * k; c.drawImage(b, ch.x - b.width / 2, ch.y - b.height / 2);
  }
  while (st.estela.length && t - st.estela[0].t > 0.6) st.estela.shift();
  c.lineCap = "round";
  for (let i = 1; i < st.estela.length; i++) {
    const a = st.estela[i - 1], b = st.estela[i], f = 1 - (t - b.t) / 0.6;
    c.globalAlpha = f * k; c.strokeStyle = i % 2 ? acento : detalle; c.lineWidth = (1 + 6 * f) * px;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
  c.globalCompositeOperation = "source-over";
  for (let i = st.flores.length - 1; i >= 0; i--) {
    const fl = st.flores[i], edad = t - fl.t;
    if (edad < 0) continue;
    if (edad > 6) { st.flores.splice(i, 1); continue; }
    const g = Math.min(1, edad / 0.6), sale = edad > 4.5 ? 1 - (edad - 4.5) / 1.5 : 1, sp = sprite("flores", i % 3 ? acento : detalle, 16 * px, px);
    const s = sp.width * fl.s * (1 - Math.pow(1 - g, 3));
    c.globalAlpha = sale * Math.max(0.3, k);
    c.save(); c.translate(fl.x, fl.y); c.rotate(fl.giro + edad * 0.2); c.drawImage(sp, -s / 2, -s / 2, s, s); c.restore();
  }
  c.restore();
}
