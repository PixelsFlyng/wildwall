// Retro de videojuegos (v3): las islas son plataformas de píxeles sobre un cielo en bandas, con nubes de bloques,
// arbolitos y monedas rosadas afuera. La isla entera es del color legible (sin núcleo de otro color); la orilla
// escalonada lleva pasto arriba y sus píxeles se encienden en cascada. De noche, estrellitas.
// Paleta: [cielo alto, cielo bajo, isla, pasto, acento].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { sembrar, muestrear, factorCalma, factorZona } from "../_sdk/wildwall.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { tamPixel, coloresRetro, armarGrilla, esTierra, enCalma, pintarCielo, pintarIslas, topesDe, celdasDeCosta, pintarCascada, puntosCielo } from "./grilla.js";
import { SPRITES, letras, pintarSprite } from "./sprites.js";

const MAX_CHISPAS = 160;
const est = { grilla: null, topes: null, estrellas: null, destellos: null, chispas: [], hover: 0, costaHover: null };

const fract = (x) => x - Math.floor(x);

/** La costa más cercana al puntero (a 3 píxeles de su caja como mucho). */
function costaCerca(e, x, y, margen) {
  let mejor = null, dist = margen;
  for (const k of e.costas) {
    const dx = Math.max(k.caja.x - x, 0, x - k.caja.x - k.caja.w), dy = Math.max(k.caja.y - y, 0, y - k.caja.y - k.caja.h);
    const d = Math.hypot(dx, dy);
    if (d <= dist) { dist = d; mejor = k; }
  }
  return mejor;
}

function pintarEstrellas(c, e, v, P, t) {
  const r = e.reacomodo, paso = Math.floor(t * 4) / 4, u = Math.max(1, Math.round(2 * e.px));
  const noche = e.noche * (v.estrellas / 100);
  const col = coloresRetro(e.paletaActual);
  if (noche > 0.01 && est.estrellas) {
    const s = est.estrellas;
    c.fillStyle = col.nube;
    for (let n = 0; n < s.length; n += 3) {
      if (fract(paso / 1.7 + s[n + 2] * 7.3) > 0.78) continue; // titilan a saltos
      c.globalAlpha = noche * factorZona(r, s[n], s[n + 1]);
      c.fillRect(s[n], s[n + 1], u, u);
      if (s[n + 2] < 0.15) { c.fillRect(s[n] - u, s[n + 1], 3 * u, u); c.fillRect(s[n], s[n + 1] - u, u, 3 * u); }
    }
  }
  // de día, algún destello de píxel en el cielo
  const dia = 1 - e.noche;
  if (dia > 0.01 && est.destellos) {
    const s = est.destellos;
    c.fillStyle = col.brillo;
    for (let n = 0; n < s.length; n += 3) {
      const f = fract(t / 6 + s[n + 2] * 3.7);
      if (f > 0.1) continue;
      const a = dia * 0.8 * factorZona(r, s[n], s[n + 1]) * (f < 0.05 ? 1 : 0.5);
      c.globalAlpha = a;
      const k = f < 0.05 ? 2 : 1;
      c.fillRect(s[n] - k * u, s[n + 1], (2 * k + 1) * u, u);
      c.fillRect(s[n], s[n + 1] - k * u, u, (2 * k + 1) * u);
    }
  }
  c.globalAlpha = 1;
}

function pintarChispas(c, e, P, dt) {
  const vivas = [], g = 520 * e.px, lado = Math.max(2, Math.round(P / 2)), col = coloresRetro(e.paletaActual).chispas;
  for (const p of est.chispas) {
    p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vida -= dt / 0.9;
    if (p.vida <= 0) continue;
    vivas.push(p);
    const a = Math.min(1, p.vida * 1.6) * factorCalma(e, p.x, p.y);
    if (a <= 0.01) continue;
    c.globalAlpha = a;
    c.fillStyle = col[p.color];
    c.fillRect(Math.round(p.x / lado) * lado, Math.round(p.y / lado) * lado, lado, lado);
  }
  est.chispas = vivas;
  c.globalAlpha = 1;
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  // ruido de ondas cortas y 10 px CSS (lo irregular de la orilla lo pone la grilla): una costa más ancha caería
  // sobre la garantía de calma, que es rígida, y quedaría derecha junto al ícono
  campo: (e, v) => ({
    celda: Math.max(3, Math.round(6 * e.px)), radio: 10 * e.px,
    ruido: { escala: 0.022 / (e.px * (0.6 + v.pixel / 20)), amplitud: 10 * e.px },
  }),

  preparar(e, v) {
    const P = tamPixel(e, v);
    est.grilla = armarGrilla(e, e.campo, P);
    est.topes = topesDe(e, est.grilla);
    est.estrellas = puntosCielo(e, P, 7 * P, 0.15 + 0.5 * (v.estrellas / 100), e.semilla + 11);
    est.destellos = puntosCielo(e, P, 14 * P, 0.3, e.semilla + 23);
  },

  pintarBase(c, e, v, pal, caja) {
    const col = coloresRetro(pal), g = est.grilla;
    pintarCielo(c, e, tamPixel(e, v), col, caja);
    if (g) pintarIslas(c, e, g, col, e.semilla, caja);
  },

  // mientras crece: la grilla del campo que crece, solo en la zona y con la tierra lisa
  pintarLiviana(c, e, v, pal, caja) {
    const col = coloresRetro(pal), P = tamPixel(e, v);
    pintarCielo(c, e, P, col, caja);
    if (e.campo) pintarIslas(c, e, armarGrilla(e, e.campo, P, caja), col, e.semilla, caja, true);
  },

  sembrar(e, v, region, azar, otras) {
    const g = est.grilla, dens = v.densidad / 100;
    if (!g || !e.campo || dens <= 0) return [];
    const P = g.P, u = Math.max(1, Math.round(P / 2));
    return sembrar({
      region, azar, otras, soloDentro: true, separacion: P, paso: (130 - 85 * dens) * e.px, tope: 400,
      crear(x, y, az) {
        const i = Math.floor(x / P), j = Math.floor(y / P), tipo = az.sig();
        if (tipo < 0.42) { // arbolito parado en el pasto, con el aire libre arriba
          for (let k = 0; k < 24; k++) {
            const jj = j + k;
            if (esTierra(g, i, jj - 1) || !esTierra(g, i, jj)) continue;
            if (enCalma(g, i, jj)) return null;
            for (let dy = 1; dy <= 4; dy++) for (let dx = -1; dx <= 1; dx++) if (esTierra(g, i + dx, jj - dy)) return null;
            return { x: (i + 0.5) * P, y: jj * P - 3 * u, rad: 3.2 * u, tipo: "arbol", u, var: az.sig() < 0.5 ? 0 : 1 };
          }
          return null;
        }
        if (tipo < 0.7) { // moneda flotando sobre una plataforma
          if (esTierra(g, i, j) || esTierra(g, i, j + 1)) return null;
          let k = 2;
          while (k <= 7 && !esTierra(g, i, j + k)) k++;
          return k > 7 ? null : { x: (i + 0.5) * P, y: (j + 0.5) * P, rad: 2.6 * u, tipo: "moneda", u, var: 0 };
        }
        // nube de bloques, arriba y lejos de la tierra
        if (y > e.alto * 0.7 || muestrear(e.campo, x, y) < 9 * P) return null;
        return { x: Math.round(x / u) * u, y: Math.round(y / u) * u, rad: 7 * u, tipo: "nube", u, var: az.sig() < 0.5 ? 0 : 1 };
      },
    });
  },

  pintarDeco(c, e, d, pal, alfa, escala) {
    c.globalAlpha = alfa;
    c.translate(d.x, d.y);
    if (escala !== 1) c.scale(escala, escala);
    pintarSprite(c, SPRITES[d.tipo][d.var] ?? SPRITES[d.tipo][0], letras(coloresRetro(pal)), d.u);
  },

  borde(c, e, v, t, mov, alfa) {
    if (est.grilla) pintarCascada(c, e, est.grilla, coloresRetro(e.paletaActual), t, mov, alfa);
  },

  animar(c, e, v, t, dt) {
    const g = est.grilla;
    if (!g) return;
    const P = g.P, quieto = e.reacomodo.etapa === "quieto", col = coloresRetro(e.paletaActual);
    pintarEstrellas(c, e, v, P, t);

    // el mouse hace parpadear la plataforma cercana, a saltos
    const quiere = e.reacciones.puntero && e.puntero.dentro && quieto ? 1 : 0;
    est.hover += (quiere - est.hover) * Math.min(1, dt * 6);
    if (quiere) est.costaHover = costaCerca(e, e.puntero.x, e.puntero.y, 3 * P);
    if (est.hover > 0.02 && est.costaHover && quieto && Math.floor(t * 4) % 2 === 0) {
      const k = celdasDeCosta(e, est.costaHover, g), p = new Path2D();
      for (let n = 0; n < k.length; n += 3) p.rect(k[n], k[n + 1], P, P);
      c.globalAlpha = 0.45 * est.hover;
      c.fillStyle = col.pastoLuz;
      c.fill(p);
    }

    // con el sonido, el pasto late
    if (e.reacciones.sonido && e.sonido > 0.02 && quieto && est.topes) {
      c.globalAlpha = Math.min(1, e.sonido) * 0.6;
      c.fillStyle = col.brillo;
      c.fill(est.topes);
    }
    c.globalAlpha = 1;
    if (est.chispas.length) pintarChispas(c, e, P, dt);
  },

  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    const n = Math.min(28, MAX_CHISPAS - est.chispas.length);
    for (let k = 0; k < n; k++) {
      const ang = Math.random() * Math.PI * 2, vel = (90 + Math.random() * 230) * e.px;
      est.chispas.push({ x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 160 * e.px, vida: 0.7 + Math.random() * 0.3, color: k % 5 });
    }
  },
});
