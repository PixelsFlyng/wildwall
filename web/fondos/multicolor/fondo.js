// Multicolor (v3): papel recortado. Cada isla es de un tono (los tonos recorren el círculo cromático según la
// semilla y el de cada isla se mantiene mientras la isla no cambie), con dos hojas de tonos vecinos asomando por
// la orilla y confeti en el papel. La isla entera es del color legible. Borde: las tres capas de la orilla se
// desfasan y vuelven como cintas. Paleta: [papel, 4 tonos].
import { crearFondoDeIslas } from "../_sdk/fabrica.js";
import { anillos, sembrar, muestrear, factorCalma, factorZona, crearAzar } from "../_sdk/wildwall.js";
import manifiesto from "./manifest.json" with { type: "json" };
import { cajaDe, agruparIslas, crearTonos, muestrasOrilla, sumarCinta, sumarAnillo } from "./orillas.js";
import { coloresPapel, pintarPapel, corrimientos, pintarCapas, pintarPapelito } from "./papel.js";

const MAX_VUELO = 140, AIRE = 18;
const tonos = crearTonos();
const est = { tanda: -1, islas: [], hojasA: [], hojasB: [], cintas: [], vuelo: [], hover: 0, islaHover: null };

/** Una vez por reacomodo: el tono que va a tener cada isla del campo final (ver crearTonos().prever). */
function preverTanda(e) {
  const r = e.reacomodo;
  if (r.n === est.tanda || !r.despues?.campo) return;
  est.tanda = r.n;
  tonos.prever(agruparIslas(anillos(r.despues.campo, 0), r.despues.campo, 3 * e.px), e.semilla);
}

const colDe = (e, v, pal) => coloresPapel(pal, v.tonos, v.saturacion, e.semilla);
/** Cuánto asoman las hojas desde la costa (px de canvas). */
const niveles = (e, v) => { const a = (2 + 3 * (v.hojas / 100)) * e.px; return { a, b: 2 * a }; };

/** Las hojas de un nivel del campo, con el tono de la isla que más pisan corrido `salto` tonos. */
function hojasDe(e, campo, nivel, caja, salto) {
  return anillos(campo, nivel, caja).map((p) => {
    const camino = new Path2D(), cajaP = cajaDe(p);
    sumarAnillo(camino, p);
    return { camino, puntos: p, caja: cajaP, tono: tonos.porCaja(cajaP, e.semilla) + salto };
  });
}

/** Las cintas del borde: [{m, capa, tono, dx, dy}] de las islas (capa 0) y de las hojas A (1) y B (2). */
function armarCintas(e, v) {
  const corr = corrimientos(e, v.hojas / 100), paso = 4 * e.px, lista = [];
  for (const i of est.islas) lista.push({ m: muestrasOrilla(e, i.puntos, e.campo, paso), capa: 0, tono: i.tono, dx: 0, dy: 0 });
  for (const [hojas, capa, d] of [[est.hojasA, 1, corr.a], [est.hojasB, 2, corr.b]])
    for (const h of hojas) lista.push({ m: muestrasOrilla(e, h.puntos, e.campo, paso), capa, tono: h.tono, dx: d[0], dy: d[1] });
  return lista;
}

function pintarTodo(c, e, v, pal, islas, hojasA, hojasB) {
  const col = colDe(e, v, pal);
  pintarPapel(c, e, col);
  pintarCapas(c, e, col, hojasB, hojasA, islas, corrimientos(e, v.hojas / 100));
}

// ---- lo vivo: confeti en el aire, el abanico del clic y las hojas que se inclinan ----
function pintarAire(c, e, v, t) {
  const n = Math.round((AIRE * v.confeti) / 100);
  if (!n) return;
  const col = colDe(e, v, e.paletaActual), azar = crearAzar(e.semilla + 3), r = e.reacomodo;
  const son = e.reacciones.sonido ? Math.min(1, e.sonido) : 0, W = e.ancho + 40 * e.px, H = e.alto + 40 * e.px;
  for (let k = 0; k < n; k++) {
    const x0 = azar.sig() * W, y0 = azar.sig() * H, vx = (azar.sig() - 0.5) * 14, vy = 8 + azar.sig() * 14;
    const fase = azar.sig() * 6.28, giro = (azar.sig() - 0.5) * 2, forma = Math.floor(azar.sig() * 4), tono = Math.floor(azar.sig() * 6);
    const oscila = (5 + 14 * son) * e.px * Math.sin(t * (0.9 + son * 2) + fase);
    const x = (((x0 + vx * t * e.px + oscila) % W) + W) % W - 20 * e.px, y = (((y0 + vy * t * e.px) % H) + H) % H - 20 * e.px;
    const a = 0.75 * factorCalma(e, x, y) * factorZona(r, x, y);
    if (a < 0.02) continue;
    c.globalAlpha = a;
    c.setTransform(1, 0, 0, 1, x, y);
    c.rotate(fase + giro * t + son * Math.sin(t * 7 + fase));
    pintarPapelito(c, forma, 4 * e.px, col.confeti[tono % col.n]);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
}

function pintarVuelo(c, e, v, dt) {
  const col = colDe(e, v, e.paletaActual), g = 380 * e.px, vivas = [];
  for (const p of est.vuelo) {
    p.vx *= 1 - 1.6 * dt; p.vy += g * dt; p.vy *= 1 - 1.2 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.vida -= dt / 1.7;
    if (p.vida <= 0) continue;
    vivas.push(p);
    const a = Math.min(1, p.vida * 2) * factorCalma(e, p.x, p.y);
    if (a < 0.02) continue;
    c.globalAlpha = a;
    c.setTransform(1, 0, 0, 1, p.x, p.y);
    c.rotate(p.rot);
    c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(p.rot * 1.7))); // el papelito da vueltas
    pintarPapelito(c, p.forma, p.r, col.confeti[p.tono % col.n]);
  }
  est.vuelo = vivas;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
}

/** La hoja de arriba de la isla cercana al mouse se inclina hacia él (asoma más de ese lado). */
function pintarInclinadas(c, e, v, dt) {
  const quiere = e.reacciones.puntero && e.puntero.dentro && e.reacomodo.etapa === "quieto" ? 1 : 0;
  est.hover += (quiere - est.hover) * Math.min(1, dt * 5);
  if (quiere) {
    const base = tonos.cerca(e.puntero.x, e.puntero.y, 70 * e.px);
    est.islaHover = base ? est.islas.find((i) => i.base === base.base) ?? null : null;
  }
  const isla = est.islaHover;
  if (est.hover < 0.02 || !isla || e.reacomodo.etapa !== "quieto") return;
  const col = colDe(e, v, e.paletaActual), corr = corrimientos(e, v.hojas / 100);
  const cx = isla.caja.x + isla.caja.w / 2, cy = isla.caja.y + isla.caja.h / 2;
  const dx = e.puntero.x - cx, dy = e.puntero.y - cy, l = Math.hypot(dx, dy) || 1;
  const ang = est.hover * 0.03 * Math.sign(dx || 1) * Math.min(1, Math.abs(dx) / (isla.caja.w / 2 + 1));
  const mov = est.hover * 3 * e.px;
  const fuera = new Path2D();
  fuera.rect(0, 0, e.ancho, e.alto);
  fuera.addPath(isla.camino);
  c.clip(fuera, "evenodd");
  c.setTransform(1, 0, 0, 1, cx + (dx / l) * mov, cy + (dy / l) * mov);
  c.rotate(ang);
  c.translate(-cx + corr.a[0], -cy + corr.a[1]);
  for (const h of est.hojasA) {
    if (h.caja.x > isla.caja.x + isla.caja.w || h.caja.x + h.caja.w < isla.caja.x || h.caja.y > isla.caja.y + isla.caja.h || h.caja.y + h.caja.h < isla.caja.y) continue;
    c.fillStyle = col.hojaA[h.tono % col.n];
    c.fill(h.camino);
  }
}

crearFondoDeIslas({
  manifiesto,
  fps: 30,
  campo: (e) => ({ celda: Math.max(3, Math.round(6 * e.px)), radio: 16 * e.px, ruido: { escala: 0.012 / e.px, amplitud: 16 * e.px } }),

  preparar(e, v, r) {
    const islas = agruparIslas(e.costas, e.campo, 3 * e.px), { a, b } = niveles(e, v);
    tonos.asignar(islas, e.semilla, r.etapa === "volver");
    est.islas = islas.map((i) => ({ ...i, tono: tonos.de(i) }));
    est.hojasA = hojasDe(e, e.campo, a, null, 1);
    est.hojasB = hojasDe(e, e.campo, b, null, 2);
    est.cintas = armarCintas(e, v);
  },

  pintarBase(c, e, v, pal) {
    pintarTodo(c, e, v, pal, est.islas, est.hojasA, est.hojasB);
  },

  // mientras crece: las islas y las hojas del campo que crece, en la zona, con el tono de la isla que pisan
  pintarLiviana(c, e, v, pal, caja) {
    if (!e.campo) return pintarPapel(c, e, colDe(e, v, pal));
    preverTanda(e);
    const { a, b } = niveles(e, v);
    const islas = agruparIslas(anillos(e.campo, 0, caja), e.campo, 3 * e.px).map((i) => ({ ...i, tono: tonos.porCaja(i.caja, e.semilla) }));
    pintarTodo(c, e, v, pal, islas, hojasDe(e, e.campo, a, caja, 1), hojasDe(e, e.campo, b, caja, 2));
  },

  sembrar(e, v, region, azar, otras) {
    const dens = v.confeti / 100;
    if (!e.campo || dens <= 0) return [];
    const lejos = niveles(e, v).b + 6 * e.px;
    return sembrar({
      region, azar, otras, soloDentro: true, separacion: 3 * e.px, paso: (95 - 60 * dens) * e.px, tope: 500,
      crear(x, y, az) {
        const rad = (3 + az.sig() * 4) * e.px;
        if (muestrear(e.campo, x, y) < lejos + rad) return null;
        return { x, y, rad, forma: Math.floor(az.sig() * 4), tono: Math.floor(az.sig() * 6), ang: az.sig() * Math.PI * 2 };
      },
    });
  },

  pintarDeco(c, e, d, pal, alfa, escala) {
    const col = colDe(e, manifiestoValores(e), pal);
    c.globalAlpha = alfa;
    c.translate(d.x, d.y);
    c.rotate(d.ang);
    pintarPapelito(c, d.forma, d.rad * escala, col.confeti[d.tono % col.n]);
  },

  borde(c, e, v, t, mov, alfa) {
    const col = colDe(e, v, e.paletaActual), amp = (2 + 3 * mov) * e.px, per = 14 - 6 * mov;
    // de abajo hacia arriba (hoja B, hoja A, isla), cada capa con su fase: se desfasan y vuelven
    const capas = [[2, col.hojaB, 0.55, 2 / 3], [1, col.hojaA, 0.8, 1 / 3], [0, col.tonos, 1, 0]];
    c.globalAlpha = alfa;
    for (const [capa, colores, k, desfase] of capas) {
      const porColor = new Map();
      for (const ci of est.cintas) {
        if (ci.capa !== capa) continue;
        const color = colores[ci.tono % col.n];
        if (!porColor.has(color)) porColor.set(color, new Path2D());
        sumarCinta(porColor.get(color), ci.m, amp * k, t, per, desfase, ci.dx, ci.dy);
      }
      for (const [color, p] of porColor) { c.fillStyle = color; c.fill(p); }
    }
  },

  animar(c, e, v, t, dt) {
    pintarAire(c, e, v, t);
    if (est.vuelo.length) pintarVuelo(c, e, v, dt);
    c.save();
    pintarInclinadas(c, e, v, dt);
    c.restore();
  },

  clic(e, x, y) {
    if (!e.reacciones.clic) return;
    const n = Math.min(30, MAX_VUELO - est.vuelo.length);
    for (let k = 0; k < n; k++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.1, vel = (160 + Math.random() * 260) * e.px; // abanico hacia arriba
      est.vuelo.push({
        x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
        forma: k % 4, tono: k % 6, r: (3 + Math.random() * 3) * e.px, vida: 0.8 + Math.random() * 0.2,
      });
    }
  },
});

/** Los valores con los que se pinta una decoración (el esqueleto no se los pasa a pintarDeco). */
function manifiestoValores(e) {
  const v = {};
  for (const g of manifiesto.grupos) for (const k of g.controles) v[k.clave] = Number.isFinite(e.valores?.[k.clave]) ? e.valores[k.clave] : k.defecto;
  return v;
}
