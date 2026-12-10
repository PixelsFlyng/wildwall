// El mar del archipiélago: cielo al atardecer, sol a rayas, sierra de alambre, rejilla de horizonte
// y estrellas lejanas. No depende de los íconos, así que se repinta igual dentro de cualquier zona.
import { crearAzar, crearRuido, muestrear } from "../_sdk/wildwall.js";
import { conAlfa, mezclar } from "../../comun/color.js";

export const HORIZONTE = 0.42, FUGA = 0.62;

/** Dónde va el sol (fracción del ancho): cerca del centro, donde menos lo tapen las islas. */
function elegirSol(e, hy, R) {
  if (!e.campo) return FUGA;
  let mejor = FUGA, menor = Infinity;
  for (const f of [0.62, 0.5, 0.74, 0.38, 0.86, 0.26, 0.14]) {
    let tierra = 0;
    for (let a = 0; a <= 6; a++)
      for (let b = 0; b <= 3; b++) if (muestrear(e.campo, e.ancho * f + (a / 3 - 1) * R, hy - (b / 3) * R) < 0) tierra++;
    const costo = tierra + Math.abs(f - FUGA) * 4;
    if (costo < menor) { menor = costo; mejor = f; }
  }
  return mejor;
}

/** Lo que no depende de la paleta: sol, estrellas, sierra y reflejos, en px de canvas. Se arma con la geometría firme. */
export function prepararMar(e) {
  const W = e.ancho, H = e.alto, px = e.px, hy = H * HORIZONTE, R = Math.min(W, H) * 0.2;
  const fx = W * elegirSol(e, hy, R);
  const azar = crearAzar(e.semilla + 311), ruido = crearRuido(e.semilla + 17);
  const estrellas = [];
  const n = Math.round(((W * hy) / (px * px)) * 0.0008);
  for (let i = 0; i < n; i++)
    estrellas.push({ x: azar.entre(0, W), y: Math.pow(azar.sig(), 1.5) * hy * 0.9, s: (0.6 + Math.pow(azar.sig(), 3) * 1.4) * px, a: 0.15 + 0.55 * azar.sig() });
  const paso = 5 * px, sierra = [];
  for (let x = -paso; x <= W + paso; x += paso) {
    const lejos = Math.min(1, (Math.abs(x - fx) / W) * 2.6); // más baja detrás del sol
    const k = Math.max(0, ruido.fbm(x / (240 * px), 3.7, 5) * 0.9 + 0.3) + 0.25 * Math.abs(ruido.r2(x / (60 * px), 9.1));
    sierra.push(x, hy - (0.008 + 0.075 * k) * H * (0.25 + 0.75 * lejos));
  }
  // Reflejos del sol en el agua: rayitas que se acortan y se abren hacia abajo
  const reflejos = [];
  for (let i = 0; i < 46; i++) {
    const k = Math.pow(azar.sig(), 1.4), y = hy + 4 * px + (H - hy) * 0.6 * k;
    reflejos.push({ x: fx + (azar.sig() - 0.5) * R * (0.6 + 1.6 * k), y, largo: R * (0.5 - 0.35 * k) * azar.entre(0.3, 1), fase: azar.entre(0, Math.PI * 2), vel: azar.entre(0.8, 2.2) });
  }
  return { W, H, hy, fx, R, estrellas, sierra, paso, reflejos };
}

/** Los reflejos que titilan sobre el agua (nunca sobre las islas). `factor(x, y)` apaga los de las zonas. */
export function dibujarReflejos(c, e, m, color, t, intensidad, factor) {
  c.fillStyle = color;
  const alto = 1.5 * e.px;
  for (const q of m.reflejos) {
    const a = intensidad * Math.pow(0.5 + 0.5 * Math.sin(t * q.vel + q.fase), 2) * factor(q.x, q.y);
    if (a <= 0.02) continue;
    const x0 = q.x - q.largo / 2, x1 = q.x + q.largo / 2;
    if (e.campo && (muestrear(e.campo, x0, q.y) < 6 * e.px || muestrear(e.campo, x1, q.y) < 6 * e.px || muestrear(e.campo, q.x, q.y) < 6 * e.px)) continue;
    c.globalAlpha = Math.min(1, a);
    c.fillRect(x0, q.y - alto / 2, q.largo, alto);
  }
  c.globalAlpha = 1;
}

/** El sol a rayas; de noche, una luna fría con las mismas rayas. */
function sol(c, m, pal, alfa, noche) {
  const [fondo, , neonA0, neonB, halo] = pal, neonA = noche ? mezclar(neonB, "#ffffff", 0.15) : neonA0;
  const R = m.R, cx = m.fx, cy = m.hy;
  const g = c.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 2.4);
  g.addColorStop(0, conAlfa(neonA, 0.2 * alfa)); g.addColorStop(1, conAlfa(neonA, 0));
  c.fillStyle = g; c.fillRect(cx - R * 2.4, cy - R * 2.4, R * 4.8, R * 2.4);
  // El disco, cortado en franjas que se ensanchan hacia el horizonte
  c.save();
  c.beginPath();
  let y = cy - R, i = 0;
  while (y < cy) {
    const franja = R * (0.16 - i * 0.012), hueco = R * (0.012 + i * 0.011);
    c.rect(cx - R, y, R * 2, Math.max(1, franja));
    y += Math.max(1, franja) + hueco; i++;
    if (i > 12) break;
  }
  c.clip();
  const d = c.createLinearGradient(0, cy - R, 0, cy);
  d.addColorStop(0, mezclar(neonA, "#ffffff", 0.18)); d.addColorStop(0.55, neonA); d.addColorStop(1, mezclar(halo, fondo, 0.2));
  c.globalAlpha = alfa;
  c.fillStyle = d;
  c.beginPath(); c.arc(cx, cy, R, Math.PI, 0); c.fill();
  c.restore();
}

/** Pinta el mar entero (con `zona`, el que llama ya recortó; acá solo se evita trabajo de más). */
export function pintarMar(c, e, m, pal, v, noche, zona = null) {
  const { W, H, hy } = m, px = e.px, [fondo, placa, neonA, neonB, halo] = pal;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mezclar(fondo, "#000000", 0.35));
  g.addColorStop(HORIZONTE * 0.85, mezclar(fondo, halo, 0.14));
  g.addColorStop(HORIZONTE, mezclar(fondo, neonA, 0.12));
  g.addColorStop(Math.min(1, HORIZONTE + 0.015), mezclar(fondo, placa, 0.5));
  g.addColorStop(1, fondo);
  c.fillStyle = g;
  if (zona) c.fillRect(zona.x, zona.y, zona.w, zona.h); else c.fillRect(0, 0, W, H);

  // Estrellas lejanas (solo arriba del horizonte)
  if (!zona || zona.y < hy) {
    const luz = mezclar(neonB, "#ffffff", 0.6);
    for (const s of m.estrellas) {
      if (zona && (s.x < zona.x - 2 || s.x > zona.x + zona.w + 2 || s.y < zona.y - 2 || s.y > zona.y + zona.h + 2)) continue;
      c.fillStyle = conAlfa(luz, Math.min(1, s.a * (noche ? 1.5 : 0.8)));
      c.fillRect(s.x, s.y, s.s, s.s);
    }
  }
  if (v.sol) sol(c, m, pal, noche ? 0.4 : 0.55, noche);

  // Sierra de alambre recortada contra el sol
  const p = m.sierra;
  c.beginPath(); c.moveTo(p[0], hy);
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.lineTo(p[p.length - 2], hy); c.closePath();
  c.fillStyle = mezclar(fondo, placa, 0.35); c.fill();
  c.lineWidth = 1 * px;
  c.strokeStyle = conAlfa(halo, noche ? 0.14 : 0.22);
  c.beginPath();
  for (let i = 0; i < p.length; i += 6) { c.moveTo(p[i], p[i + 1]); c.lineTo(p[i] + (p[i] - m.fx) * 0.04, hy); }
  c.stroke();
  c.strokeStyle = conAlfa(neonA, noche ? 0.3 : 0.5);
  c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
  c.fillStyle = conAlfa(neonA, noche ? 0.4 : 0.65);
  c.fillRect(0, hy - 0.75 * px, W, 1.5 * px);

  // Rejilla del piso, en perspectiva hacia el sol
  const k = v.rejilla / 100;
  if (k > 0) {
    const linea = mezclar(placa, halo, 0.6);
    c.lineWidth = 1 * px;
    for (let i = 1; i <= 16; i++) {
      const t = Math.pow(i / 16, 2.2), y = hy + (H - hy) * t;
      if (zona && (y < zona.y - 2 || y > zona.y + zona.h + 2)) continue;
      c.strokeStyle = conAlfa(linea, k * (0.2 + 0.6 * t));
      c.beginPath(); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(W, Math.round(y) + 0.5); c.stroke();
    }
    const vertical = c.createLinearGradient(0, hy, 0, H);
    vertical.addColorStop(0, conAlfa(linea, 0)); vertical.addColorStop(1, conAlfa(linea, k * 0.7));
    c.strokeStyle = vertical;
    c.beginPath();
    const vx = m.fx, sep = 110 * px, n = Math.ceil((W * 2.2) / sep);
    for (let i = -n; i <= n; i++) { c.moveTo(vx + i * sep * 0.03, hy); c.lineTo(vx + i * sep, H); }
    c.stroke();
  }

  // Viñeta
  const vi = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.hypot(W, H) * 0.62);
  vi.addColorStop(0, conAlfa(fondo, 0)); vi.addColorStop(1, conAlfa(mezclar(fondo, "#000000", 0.6), 0.7));
  c.fillStyle = vi;
  if (zona) c.fillRect(zona.x, zona.y, zona.w, zona.h); else c.fillRect(0, 0, W, H);
}
