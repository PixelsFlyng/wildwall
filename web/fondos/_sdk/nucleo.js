// Núcleo de la isla (W2, sin cuadrado): la parte honda de la isla bajo cada ícono, tomada del mismo campo,
// así su forma es la de la costa y se interpola sola en "crecer". En todo punto de un rect de calma vale 1.
// Junto a un rect de calma, la profundidad del borde del núcleo (k + F) se achica con el ancho W de la tierra
// más allá del rect (el campo en el punto del rect más cercano): T = clamp(ALFA · W, T_MIN, k + F). Así el
// borde queda a (1 − ALFA) · W del rect y se ondula con la costa; con k + F fijo, en una isla fina el borde
// caería sobre el rect (cuadrado), y con un umbral que cambiara de golpe quedaría a la misma distancia del rect
// en todo el lado (también se vería recto). Además T se ondula ±VARIA px con un ruido propio de ondas cortas:
// la tierra clara tiene ancho variable aunque la costa corra derecha junto a un ícono.
import { muestrear } from "./geometria.js";
import { crearRuido } from "./azar.js";
import { CALMA_CSS } from "./calma.js";
import { juntarCajas } from "./reacomodo.js";

const CERCA_CSS = 64, ALFA = 0.35, T_MIN_CSS = 3, VARIA_CSS = 6, ONDA_CSS = 24;
const FACTOR_CSS = 8; // factorCalma sube de 0 a 1 en estos px afuera del rect
const MAX_MASCARAS = 4;

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (a, b, x) => { const t = acotar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** El op en px de canvas: k (0..24) y F (6..24) en px CSS, con sus defectos 6 y 14. Guarda la última (pesoNucleo
 * se llama miles de veces seguidas con el mismo op). */
let ultimas = null;
function medidas(e, op) {
  const px = e?.px ?? 1, k0 = op?.k, F0 = op?.F;
  if (ultimas && ultimas.px === px && ultimas.k0 === k0 && ultimas.F0 === F0) return ultimas;
  const k = acotar(Number.isFinite(k0) ? k0 : 6, 0, 24), F = acotar(Number.isFinite(F0) ? F0 : 14, 6, 24), tMin = T_MIN_CSS * px;
  ultimas = {
    px, k0, F0, k: k * px, f: F * px, tMin, kMin: (tMin * k) / (k + F), varia: VARIA_CSS * px, esc: 1 / (ONDA_CSS * px),
    cerca: CERCA_CSS * px, clave: `${k}|${F}`,
  };
  return ultimas;
}

let ruido = null, semillaRuido = null;
function ruidoDe(e) {
  const s = ((e?.semilla ?? 0) + 7) | 0;
  if (s !== semillaRuido) { ruido = crearRuido(s); semillaRuido = s; }
  return ruido;
}

const adentro = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Distancia de un punto a un rect (0 adentro). */
function aRect(r, x, y) {
  const dx = Math.max(r.x - x, 0, x - r.x - r.w), dy = Math.max(r.y - y, 0, y - r.y - r.h);
  return dx || dy ? Math.sqrt(dx * dx + dy * dy) : 0; // sqrt: hypot es varias veces más lento y esto corre por píxel
}

const filtradas = new WeakMap(); // e.calma → {n, lista}
const mismo = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;

/**
 * Los rects de calma donde el núcleo vale 1 sí o sí: todos, salvo en "salir" y "crecer", donde los de íconos
 * que llegaron o se movieron todavía no tienen su isla (el campo es el de antes o el que crece) y un rect lleno
 * se vería cuadrado: esos esperan a "volver", y mientras tanto el núcleo sigue al campo.
 */
function rectsNucleo(e) {
  const calma = e.calma ?? [], r = e.reacomodo;
  if (!r || (r.etapa !== "salir" && r.etapa !== "crecer") || !r.antes) return calma;
  let f = filtradas.get(calma);
  if (!f || f.n !== r.n) {
    const antes = r.antes.obstaculos.filter((o) => o.tipo === "icono");
    const ahora = (e.obstaculos ?? []).filter((o) => o.tipo === "icono");
    f = { n: r.n, lista: calma.filter((_, i) => ahora[i] && antes.some((a) => mismo(a, ahora[i]))) };
    filtradas.set(calma, f);
  }
  return f.lista;
}

/** Peso por el campo, con la profundidad del borde según el ancho de la tierra junto a `r` (a `dist` px). */
function pesoCampo(e, m, x, y, dist, r) {
  if (!e.campo) return 0;
  const hondo = m.k + m.f;
  let t = hondo;
  if (r && dist < m.cerca) {
    const w = -muestrear(e.campo, acotar(x, r.x, r.x + r.w), acotar(y, r.y, r.y + r.h));
    const tw = acotar(ALFA * w, m.tMin, hondo);
    t = tw + (hondo - tw) * suave(m.cerca * 0.6, m.cerca, dist);
  }
  t = acotar(t + m.varia * ruidoDe(e).r2(x * m.esc, y * m.esc), m.tMin, hondo + m.varia);
  return 1 - suave(-t, -(t * m.k) / hondo, muestrear(e.campo, x, y));
}

/**
 * 0..1: 1 en la parte honda de la isla (campo ≤ −(k+F), ±VARIA) y en todo rect de calma; 0 desde −k hacia la
 * costa. Cerca de un rect de calma, la profundidad se achica con el ancho de la tierra (ver arriba).
 */
export function pesoNucleo(e, x, y, op) {
  const m = medidas(e, op);
  for (const r of rectsNucleo(e)) if (adentro(r, x, y)) return 1;
  // más cerca de la costa que el umbral más bajo (−kMin): 0 sin mirar los rects (pesoCampo daría 0 igual)
  if (!e?.campo || muestrear(e.campo, x, y) >= -m.kMin) return 0;
  let dist = m.cerca, cerca = null;
  for (const r of e?.calma ?? []) { const q = aRect(r, x, y); if (q < dist) { dist = q; cerca = r; } }
  return pesoCampo(e, m, x, y, dist, cerca);
}

/** ¿El punto (o alguno a `margen` px alrededor) cae en el núcleo (peso > 0,02)? */
export function enNucleo(e, x, y, margen = 0, op) {
  if (pesoNucleo(e, x, y, op) > 0.02) return true;
  if (!(margen > 0)) return false;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    if (pesoNucleo(e, x + Math.cos(a) * margen, y + Math.sin(a) * margen, op) > 0.02) return true;
  }
  return false;
}

/** 0 dentro de un rect de calma y sube a 1 a 8 px CSS afuera: para lo animado que pasa cerca de un ícono. */
export function factorCalma(e, x, y) {
  const borde = FACTOR_CSS * (e?.px ?? 1);
  let f = 1;
  for (const r of e?.calma ?? []) {
    const d = aRect(r, x, y);
    if (d >= borde) continue;
    if (d === 0) return 0;
    f = Math.min(f, suave(0, borde, d));
  }
  return f;
}

// ---- máscara a media resolución, cacheada por campo (y su versión, que sube en cada cuadro de "crecer") y op ----
const mascaras = new Map(); // clave del op → entrada

function crearLienzo(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

const tocanR = (a, b, m) => a.x - m <= b.x + b.w && b.x <= a.x + a.w + m && a.y - m <= b.y + b.h && b.y <= a.y + a.h + m;

/**
 * Lo que vale el peso en cada celda del campo, de sus cuatro esquinas (la bilineal no sale de su mínimo y su
 * máximo): 0 si la celda entera está más cerca de la costa que el umbral más bajo (−kMin), 1 si está más honda
 * que el más alto (−(k+F+VARIA)), 2 si hay que calcular punto por punto. Así solo se calcula la franja del borde.
 */
function clasesDeCeldas(campo, m) {
  if (!campo || campo.cols < 2 || campo.filas < 2) return null;
  const { cols, filas, celda, d } = campo, memo = new Int8Array(cols * filas).fill(-1);
  const cero = -m.kMin, uno = -(m.k + m.f + m.varia);
  return {
    cols, filas,
    indice: (v, n) => Math.min(Math.floor(Math.min(Math.max(v / celda, 0), n - 1)), n - 2),
    de(k) {
      let c = memo[k];
      if (c >= 0) return c;
      const a = d[k], b = d[k + 1], q = d[k + cols], r = d[k + cols + 1];
      const lo = Math.min(a, b, q, r), hi = Math.max(a, b, q, r);
      c = memo[k] = lo >= cero ? 0 : hi <= uno ? 1 : 2;
      return c;
    },
  };
}

/** Rellena el alfa de la máscara; con `zonas`, solo los píxeles de adentro de ellas. */
function rellenar(ent, e, m, zonas) {
  const { w, h, img, dist, cual } = ent, d = img.data, esc = e.ancho / w;
  const calma = e.calma ?? [], fijos = rectsNucleo(e), clases = clasesDeCeldas(e.campo, m);
  const regiones = zonas
    ? zonas.map((z) => [Math.max(0, Math.floor(z.x / esc)), Math.max(0, Math.floor(z.y / esc)), Math.min(w, Math.ceil((z.x + z.w) / esc)), Math.min(h, Math.ceil((z.y + z.h) / esc))])
    : [[0, 0, w, h]];
  for (const [i0, j0, i1, j1] of regiones) {
    if (i1 <= i0 || j1 <= j0) continue;
    const caja = { x: i0 * esc, y: j0 * esc, w: (i1 - i0) * esc, h: (j1 - j0) * esc };
    const cerca2 = m.cerca * m.cerca;
    for (let j = j0; j < j1; j++) { dist.fill(cerca2, j * w + i0, j * w + i1); cual.fill(-1, j * w + i0, j * w + i1); }
    // distancia al cuadrado al rect de calma más cercano (hasta `cerca`), solo cerca de los rects; la raíz, solo
    // en los píxeles del borde (es lo que más pesaba en un relleno grande)
    for (let n = 0; n < calma.length; n++) {
      const r = calma[n];
      if (!tocanR(r, caja, m.cerca)) continue;
      const a0 = Math.max(i0, Math.floor((r.x - m.cerca) / esc)), a1 = Math.min(i1, Math.ceil((r.x + r.w + m.cerca) / esc));
      const b0 = Math.max(j0, Math.floor((r.y - m.cerca) / esc)), b1 = Math.min(j1, Math.ceil((r.y + r.h + m.cerca) / esc));
      for (let j = b0; j < b1; j++) {
        const y = (j + 0.5) * esc, dy = Math.max(r.y - y, 0, y - r.y - r.h), dy2 = dy * dy, fila = j * w;
        for (let i = a0; i < a1; i++) {
          const x = (i + 0.5) * esc, dx = Math.max(r.x - x, 0, x - r.x - r.w), q = dx * dx + dy2, p = fila + i;
          if (q < dist[p]) { dist[p] = q; cual[p] = n; }
        }
      }
    }
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5) * esc, cj = clases ? clases.indice(y, clases.filas) * clases.cols : 0;
      for (let i = i0; i < i1; i++) {
        const p = j * w + i, o = p * 4, x = (i + 0.5) * esc;
        d[o] = d[o + 1] = d[o + 2] = 255;
        const c = clases ? clases.de(cj + clases.indice(x, clases.cols)) : 2;
        d[o + 3] = c === 0 ? 0 : c === 1 ? 255 : Math.round(255 * pesoCampo(e, m, x, y, Math.sqrt(dist[p]), cual[p] >= 0 ? calma[cual[p]] : null));
      }
    }
    for (const r of fijos) {
      if (!tocanR(r, caja, 0)) continue;
      const a0 = Math.max(i0, Math.floor(r.x / esc)), a1 = Math.min(i1, Math.ceil((r.x + r.w) / esc));
      const b0 = Math.max(j0, Math.floor(r.y / esc)), b1 = Math.min(j1, Math.ceil((r.y + r.h) / esc));
      for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) if (adentro(r, (i + 0.5) * esc, (j + 0.5) * esc)) d[(j * w + i) * 4 + 3] = 255;
    }
    ent.ctx.putImageData(img, 0, 0, i0, j0, i1 - i0, j1 - j0);
    if (ent.cambios) ent.cambios.push([i0, j0, i1, j1]);
  }
  if (!zonas) ent.cambios = null;
}

/**
 * La máscara a resolución completa, para dibujarla 1:1 en cada cuadro (escalarla cada vez cuesta varios ms sin
 * GPU). Se pone al día solo en lo que cambió desde la última vez, con un recorte para que no se note la costura.
 */
function completa(ent, e) {
  if (!ent.full || ent.full.width !== e.ancho || ent.full.height !== e.alto) {
    ent.full = crearLienzo(e.ancho, e.alto);
    ent.fullSello = -1;
  }
  if (ent.fullSello === ent.sello) return ent.full;
  const x = ent.full.getContext("2d"), esc = e.ancho / ent.w;
  if (!ent.cambios || ent.fullSello < 0) {
    x.clearRect(0, 0, e.ancho, e.alto);
    x.drawImage(ent.canvas, 0, 0, e.ancho, e.alto);
  } else
    for (const [i0, j0, i1, j1] of ent.cambios) {
      const a0 = Math.max(0, i0 - 2), b0 = Math.max(0, j0 - 2), a1 = Math.min(ent.w, i1 + 2), b1 = Math.min(ent.h, j1 + 2);
      x.save();
      x.beginPath(); x.rect(i0 * esc, j0 * esc, (i1 - i0) * esc, (j1 - j0) * esc); x.clip();
      x.clearRect(i0 * esc, j0 * esc, (i1 - i0) * esc, (j1 - j0) * esc);
      x.drawImage(ent.canvas, a0, b0, a1 - a0, b1 - b0, a0 * esc, b0 * esc, (a1 - a0) * esc, (b1 - b0) * esc);
      x.restore();
    }
  ent.cambios = [];
  ent.fullSello = ent.sello;
  return ent.full;
}

/**
 * ¿El campo es de la tanda en curso (el de antes, la mezcla de "crecer" o el de después armado sobre el de antes)?
 * Entre esos, el campo solo cambia adentro de las zonas, y los rects de calma, alrededor de los obstáculos que se
 * movieron, que también caen adentro de las zonas.
 */
function deTanda(r, campo) {
  const A = r?.antes?.campo, B = r?.despues?.campo;
  if (!campo || !A) return false;
  if (campo === A || campo.origen === A) return true;
  return campo === B && B.celda === A.celda && B.cols === A.cols && B.filas === A.filas; // misma grilla: B salió de A
}

/** Las zonas agrandadas hasta donde llega un cambio adentro: un rect de calma pesa hasta `cerca` px, y su borde
 * puede estar CALMA px afuera del obstáculo. */
const ampliar = (zonas, m, px) => {
  const a = m.cerca + CALMA_CSS * px;
  return juntarCajas(zonas.map((z) => ({ x: z.x - a, y: z.y - a, w: z.w + 2 * a, h: z.h + 2 * a })));
};

function entrada(e, op) {
  const m = medidas(e, op), w = Math.max(1, Math.ceil(e.ancho / 2)), h = Math.max(1, Math.ceil(e.alto / 2));
  const campo = e.campo, version = campo?.version ?? 0, calma = e.calma, fijos = rectsNucleo(e);
  let ent = mascaras.get(m.clave);
  const r = e.reacomodo, zonas = r?.zonas?.length ? r.zonas : null;
  // la mezcla de "crecer" es una copia del campo de antes que solo cambia adentro de las zonas
  if (ent && zonas && campo?.origen && ent.campo === campo.origen && ent.calma === calma && ent.fijos === fijos) {
    ent.campo = campo; ent.version = -1;
  }
  if (ent && ent.w === w && ent.h === h && ent.campo === campo && ent.calma === calma && ent.fijos === fijos) {
    if (ent.version === version) return ent;
    // mismo campo con otra versión: solo cambió adentro de las zonas (crecer)
    rellenar(ent, e, m, zonas);
    ent.version = version; ent.sello++;
    return ent;
  }
  // de un paso a otro de la misma tanda ("salir" y "volver"): solo lo de alrededor de las zonas. Rellenar todo
  // en el primer cuadro de una etapa lo frenaba decenas de ms y el fundido saltaba (P2).
  if (ent && ent.w === w && ent.h === h && zonas && deTanda(r, ent.campo) && deTanda(r, campo)) {
    Object.assign(ent, { campo, version, calma, fijos });
    rellenar(ent, e, m, ampliar(zonas, m, e.px ?? 1));
    ent.sello++;
    return ent;
  }
  if (!ent || ent.w !== w || ent.h !== h) {
    if (!ent && mascaras.size >= MAX_MASCARAS) mascaras.clear();
    const canvas = crearLienzo(w, h), ctx = canvas.getContext("2d");
    ent = { w, h, canvas, ctx, img: ctx.createImageData(w, h), dist: new Float32Array(w * h), cual: new Int32Array(w * h), sello: 0, colores: new Map(), full: null, fullSello: -1, cambios: null };
    mascaras.set(m.clave, ent);
  }
  Object.assign(ent, { campo, version, calma, fijos });
  rellenar(ent, e, m, null);
  ent.sello++;
  return ent;
}

/** Canvas de media resolución con alfa = peso del núcleo (blanco). Cacheado: no dibujar encima. */
export function mascaraNucleo(e, op) {
  return entrada(e, op).canvas;
}

/**
 * Pinta `color` a través de la máscara del núcleo, con `alfa` multiplicado al globalAlpha de `c`. Con `caja`
 * (la del recorte que ya puso quien llama), dibuja solo esa parte.
 */
export function pintarNucleo(c, e, color, op, alfa = 1, caja = null) {
  const ent = entrada(e, op);
  let col = ent.colores.get(color);
  if (!col || col.sello !== ent.sello) {
    if (!col) {
      if (ent.colores.size >= 8) ent.colores.clear();
      col = { canvas: crearLienzo(ent.w, ent.h), sello: -1 };
      ent.colores.set(color, col);
    }
    const x = col.canvas.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(ent.canvas, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, ent.w, ent.h);
    x.globalCompositeOperation = "source-over";
    col.sello = ent.sello;
  }
  c.save();
  c.globalAlpha *= alfa;
  if (caja) {
    // solo la parte de la caja (con 2 px de máscara de más): escalar el lienzo entero cuesta varios ms sin GPU
    const esc = e.ancho / ent.w, i0 = Math.max(0, Math.floor(caja.x / esc) - 2), j0 = Math.max(0, Math.floor(caja.y / esc) - 2);
    const i1 = Math.min(ent.w, Math.ceil((caja.x + caja.w) / esc) + 2), j1 = Math.min(ent.h, Math.ceil((caja.y + caja.h) / esc) + 2);
    if (i1 > i0 && j1 > j0) c.drawImage(col.canvas, i0, j0, i1 - i0, j1 - j0, i0 * esc, j0 * esc, (i1 - i0) * esc, (j1 - j0) * esc);
  } else c.drawImage(col.canvas, 0, 0, e.ancho, e.alto);
  c.restore();
}

/** Borra de `c` lo que cae en el núcleo (destination-out con la máscara): para texturas y decoraciones. */
export function borrarNucleo(c, e, op, alfa = 1) {
  const ent = entrada(e, op);
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.globalAlpha *= alfa;
  c.drawImage(completa(ent, e), 0, 0);
  c.restore();
}
