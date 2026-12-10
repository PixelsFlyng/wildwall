// Campo de distancia con signo a los obstáculos y sus contornos (marching squares).
import { crearRuido } from "./azar.js";

const LEJOS = 1e6;

/**
 * Campo de distancia con signo a la unión de rectángulos redondeados (negativa adentro).
 * Muestrea cada `celda` px; todo en las mismas unidades que los rects.
 * rects: [{x, y, w, h}]. opciones: {redondeo, ruido:{semilla, escala, amplitud}, isla, base, mascara, extras, banda}.
 * Con `isla` (número) se le resta a todo: la costa queda en el nivel 0.
 * Con `base` y `mascara` (Uint8Array por nodo) solo se recalculan los nodos marcados; el resto se copia de `base`.
 * `extras` (ya validadas con validarExtras) se aplican al final: ver aplicarExtras.
 */
export function campoDistancia(ancho, alto, celda, rects, { redondeo = 0, ruido = null, isla = null, base = null, mascara = null, extras = null, banda = 12 } = {}) {
  celda = Number.isFinite(celda) && celda >= 1 ? celda : 8;
  const cols = Math.ceil(ancho / celda) + 1;
  const filas = Math.ceil(alto / celda) + 1;
  const parcial = !!(base && mascara && base.cols === cols && base.filas === filas && base.celda === celda);
  const d = parcial ? Float32Array.from(base.d) : new Float32Array(cols * filas).fill(LEJOS);
  const toca = (idx) => !parcial || mascara[idx] === 1;
  const n = rects.length;
  const cx = new Float64Array(n), cy = new Float64Array(n), hx = new Float64Array(n), hy = new Float64Array(n), rr = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const r = rects[k];
    hx[k] = r.w / 2; hy[k] = r.h / 2;
    cx[k] = r.x + hx[k]; cy[k] = r.y + hy[k];
    rr[k] = Math.max(0, Math.min(redondeo, hx[k], hy[k]));
  }
  const distancia = (px, py) => {
    let mejor = LEJOS;
    for (let k = 0; k < n; k++) {
      const ax = Math.abs(px - cx[k]), ay = Math.abs(py - cy[k]);
      const bx = ax - hx[k], by = ay - hy[k];
      // Cota inferior barata: si la caja ya está más lejos que lo mejor, no vale la pena
      if (bx > 0 || by > 0) {
        const lx = bx > 0 ? bx : 0, ly = by > 0 ? by : 0;
        if (lx * lx + ly * ly >= mejor * mejor && mejor < LEJOS) continue;
      }
      const r = rr[k];
      const qx = ax - (hx[k] - r), qy = ay - (hy[k] - r);
      const mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0;
      const dist = Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - r;
      if (dist < mejor) mejor = dist;
    }
    return mejor;
  };
  // El completo recorre todo sin mirar la máscara; el parcial, solo los nodos marcados.
  if (!parcial) {
    for (let j = 0, idx = 0; j < filas; j++)
      for (let i = 0; i < cols; i++, idx++) d[idx] = distancia(i * celda, j * celda);
  } else {
    for (let idx = 0; idx < d.length; idx++)
      if (mascara[idx] === 1) d[idx] = distancia((idx % cols) * celda, Math.floor(idx / cols) * celda);
  }
  if (ruido && ruido.amplitud > 0 && n > 0) {
    const rz = crearRuido(ruido.semilla ?? 0);
    const esc = ruido.escala ?? 0.01, amp = ruido.amplitud;
    for (let j = 0; j < filas; j++)
      for (let i = 0; i < cols; i++) {
        const idx = j * cols + i;
        if (toca(idx) && d[idx] < LEJOS) d[idx] += amp * rz.r2(i * celda * esc, j * celda * esc);
      }
  }
  if (Number.isFinite(isla))
    for (let idx = 0; idx < d.length; idx++) if (toca(idx) && d[idx] < LEJOS) d[idx] -= isla;
  const campo = { cols, filas, celda, d };
  if (extras?.length) aplicarExtras(campo, extras, { mascara: parcial ? mascara : null, banda, amplitud: ruido?.amplitud ?? 0 });
  return campo;
}

export const MAX_EXTRAS = 2048, EXTRAS_POR_OBSTACULO = 4;
const PENDIENTE_EXTRA = 8;

/**
 * Formas extra del campo (lengüetas y muescas): [{x, y, r, suma}] en px de canvas. Devuelve la lista
 * copiada, o null si algo no cumple (se ignora entera): más de 4 por obstáculo o de 2048, números no
 * finitos, r negativo o mayor que 400·px, suma que no es booleano.
 */
export function validarExtras(lista, obstaculos, px = 1) {
  if (!Array.isArray(lista) || lista.length === 0) return null;
  if (lista.length > MAX_EXTRAS || lista.length > EXTRAS_POR_OBSTACULO * obstaculos) return null;
  const salida = [];
  for (const x of lista) {
    if (x === null || typeof x !== "object" || typeof x.suma !== "boolean") return null;
    if (![x.x, x.y, x.r].every(Number.isFinite) || x.r < 0 || x.r > 400 * px) return null;
    salida.push({ x: x.x, y: x.y, r: x.r, suma: x.suma });
  }
  return salida;
}

/**
 * suma: d = min(d, dist − r); resta: d = max(d, r − dist). Cada extra actúa entera hasta `banda` px de su
 * círculo y después su término crece con pendiente alta (como la calma): el campo sigue continuo y la extra
 * no cambia nada lejos, así un reacomodo no la deja a medias afuera de las zonas.
 */
export function aplicarExtras(campo, extras, { mascara = null, banda = 12, amplitud = 0 } = {}) {
  const { cols, filas, celda, d } = campo;
  for (const x of extras) {
    const alcance = x.r + banda + (2 * x.r + amplitud + banda) / (PENDIENTE_EXTRA - 1) + celda * 1.5;
    const i0 = Math.max(0, Math.floor((x.x - alcance) / celda)), i1 = Math.min(cols - 1, Math.ceil((x.x + alcance) / celda));
    const j0 = Math.max(0, Math.floor((x.y - alcance) / celda)), j1 = Math.min(filas - 1, Math.ceil((x.y + alcance) / celda));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const idx = j * cols + i;
        if (mascara && mascara[idx] !== 1) continue;
        let t = Math.hypot(i * celda - x.x, j * celda - x.y) - x.r; // distancia al círculo
        if (t > banda) t = banda + PENDIENTE_EXTRA * (t - banda);
        if (x.suma) { if (t < d[idx]) d[idx] = t; } else if (-t > d[idx]) d[idx] = -t;
      }
  }
  return campo;
}

/** Valor del campo en (x, y), con interpolación bilineal. */
export function muestrear(campo, x, y) {
  const { cols, filas, celda, d } = campo;
  const gx = Math.min(Math.max(x / celda, 0), cols - 1), gy = Math.min(Math.max(y / celda, 0), filas - 1);
  const i = Math.min(Math.floor(gx), cols - 2), j = Math.min(Math.floor(gy), filas - 2);
  if (i < 0 || j < 0) return d[0];
  const fx = gx - i, fy = gy - j;
  const a = d[j * cols + i], b = d[j * cols + i + 1], c = d[(j + 1) * cols + i], e = d[(j + 1) * cols + i + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
}

// Segmentos por caso de marching squares, con las aristas T (arriba), R, B y L de la celda.
const CASOS = [
  [], ["L", "T"], ["T", "R"], ["L", "R"], ["R", "B"], null, ["T", "B"], ["L", "B"],
  ["B", "L"], ["T", "B"], null, ["R", "B"], ["L", "R"], ["T", "R"], ["L", "T"], [],
];

/**
 * Contornos del nivel dado: anillos cerrados [x0,y0,x1,y1,...] que rodean las zonas con valor < nivel.
 * Lo de afuera del campo cuenta como lejos, así todos los anillos cierran.
 */
export function contornos(campo, nivel) {
  const { cols, filas, celda, d } = campo;
  const W = cols + 2, H = filas + 2;
  const f = (i, j) => (i < 1 || j < 1 || i > cols || j > filas ? LEJOS : d[(j - 1) * cols + (i - 1)] - nivel);
  const puntos = new Map(); // arista -> [x, y]
  const ady = new Map(); // arista -> aristas vecinas
  const arista = (lado, i, j) => {
    // Horizontal (T/B): de (i,j) a (i+1,j). Vertical (L/R): de (i,j) a (i,j+1).
    const horiz = lado === "T" || lado === "B";
    const ii = lado === "R" ? i + 1 : i, jj = lado === "B" ? j + 1 : j;
    const clave = (jj * W + ii) * 2 + (horiz ? 0 : 1);
    if (!puntos.has(clave)) {
      const a = f(ii, jj), b = horiz ? f(ii + 1, jj) : f(ii, jj + 1);
      const t = a / (a - b);
      puntos.set(clave, horiz ? [(ii - 1 + t) * celda, (jj - 1) * celda] : [(ii - 1) * celda, (jj - 1 + t) * celda]);
    }
    return clave;
  };
  const unir = (a, b) => {
    if (!ady.has(a)) ady.set(a, []);
    if (!ady.has(b)) ady.set(b, []);
    ady.get(a).push(b);
    ady.get(b).push(a);
  };
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const va = f(i, j), vb = f(i + 1, j), vc = f(i + 1, j + 1), vd = f(i, j + 1);
      const caso = (va < 0 ? 1 : 0) | (vb < 0 ? 2 : 0) | (vc < 0 ? 4 : 0) | (vd < 0 ? 8 : 0);
      let segs;
      if (caso === 0 || caso === 15) continue;
      if (caso === 5 || caso === 10) {
        const centroDentro = (va + vb + vc + vd) / 4 < 0;
        if (caso === 5) segs = centroDentro ? [["T", "R"], ["B", "L"]] : [["L", "T"], ["R", "B"]];
        else segs = centroDentro ? [["L", "T"], ["R", "B"]] : [["T", "R"], ["B", "L"]];
      } else segs = [CASOS[caso]];
      for (const [p, q] of segs) unir(arista(p, i, j), arista(q, i, j));
    }
  }
  const anillos = [];
  const visitada = new Set();
  for (const inicio of ady.keys()) {
    if (visitada.has(inicio)) continue;
    const ring = [];
    let previa = -1, actual = inicio;
    while (!visitada.has(actual)) {
      visitada.add(actual);
      const [x, y] = puntos.get(actual);
      ring.push(x, y);
      const vecinos = ady.get(actual);
      const sig = vecinos.find((v) => v !== previa && !visitada.has(v));
      if (sig === undefined) break;
      previa = actual;
      actual = sig;
    }
    if (ring.length >= 6) anillos.push(Float32Array.from(ring));
  }
  return anillos;
}

/** Suaviza un anillo cerrado con el corte de esquinas de Chaikin. */
export function suavizar(anillo, iteraciones = 2) {
  let a = anillo;
  for (let it = 0; it < iteraciones; it++) {
    const n = a.length / 2;
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = a[i * 2], y0 = a[i * 2 + 1], x1 = a[j * 2], y1 = a[j * 2 + 1];
      s[i * 4] = 0.75 * x0 + 0.25 * x1; s[i * 4 + 1] = 0.75 * y0 + 0.25 * y1;
      s[i * 4 + 2] = 0.25 * x0 + 0.75 * x1; s[i * 4 + 3] = 0.25 * y0 + 0.75 * y1;
    }
    a = s;
  }
  return a;
}

/** Path2D con todos los anillos cerrados (solo en el navegador). */
export function aPath2D(anillos) {
  const p = new Path2D();
  for (const a of anillos) {
    p.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
    p.closePath();
  }
  return p;
}

/** ¿El punto cae dentro de algún rect agrandado por `margen`? */
export function dentro(rects, x, y, margen = 0) {
  for (const r of rects)
    if (x >= r.x - margen && x <= r.x + r.w + margen && y >= r.y - margen && y <= r.y + r.h + margen) return true;
  return false;
}
