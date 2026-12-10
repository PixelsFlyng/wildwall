// Medición automática del modo demo (V3, W4): la isla de cada ícono (con `cuadrado`) y el reacomodo.
// Solo la importa demo.js. Umbrales fijos del PLAN: no se tocan para que pase.
import { aHex, contraste } from "../../comun/color.js";
import { muestrear } from "./geometria.js";

const UMBRAL = Object.freeze({
  contraste: 3, sigma: 12, cambio: 4,
  esperaMin: 450, esperaMax: 800, total: 2400, salto: 0.34, quietoAntes: 2, fuera: 1, fueraPct: 0.5, fueraLuma: 24,
});
const ANILLOS_CSS = [-4, 4, 10, 16, 22, 28], TIERRA_CSS = -2, VALIDOS = 0.6, SALTO = 12, DISPERSION = 0.3;
const ANCHO_CHICO = 480, TOPE_GRABACION = 20000, ANTES_DE_CERRAR = 300;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const red = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/** Espera a que el fondo haya dibujado y esté quieto (sin cambios pendientes). */
export async function esperarQuieto(e, tope = 15000) {
  const fin = performance.now() + tope;
  while (performance.now() < fin && (e.canvas.style.opacity !== "1" || e.reacomodo.etapa !== "quieto" || e.moviendo)) await esperar(100);
}

/** Rect recortado al lienzo y a píxeles enteros hacia adentro (o null si no queda nada). */
function recortar(r, e) {
  const x0 = Math.ceil(Math.max(0, r.x)), y0 = Math.ceil(Math.max(0, r.y));
  const x1 = Math.floor(Math.min(e.ancho, r.x + r.w)), y1 = Math.floor(Math.min(e.alto, r.y + r.h));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

function lumas(e, r) {
  const d = e.ctx.getImageData(r.x, r.y, r.w, r.h).data;
  const salida = new Float32Array(r.w * r.h);
  for (let p = 0; p < salida.length; p++) salida[p] = luma(d, p * 4);
  return salida;
}

function colorMedio(e, r) {
  const d = e.ctx.getImageData(r.x, r.y, r.w, r.h).data;
  const s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
  const n = d.length / 4;
  return aHex(s.map((v) => v / n));
}

function desvio(a) {
  let s = 0, s2 = 0;
  for (const v of a) { s += v; s2 += v * v; }
  const m = s / a.length;
  return Math.sqrt(Math.max(0, s2 / a.length - m * m));
}

function difMedia(a, b, mascara = null, adentro = true) {
  let s = 0, n = 0;
  for (let p = 0; p < a.length; p++) {
    if (mascara && (mascara[p] === 1) !== adentro) continue;
    s += Math.abs(a[p] - b[p]); n++;
  }
  return n ? s / n : 0;
}

/** Todos los puntos de una grilla sobre el rect de calma con campo < 0. */
function enIsla(e, r) {
  if (!e.campo) return false;
  const paso = Math.max(1, 2 * e.px);
  for (let y = r.y; ; y = Math.min(r.y + r.h, y + paso)) {
    for (let x = r.x; ; x = Math.min(r.x + r.w, x + paso)) {
      if (!(muestrear(e.campo, x, y) < 0)) return false;
      if (x >= r.x + r.w) break;
    }
    if (y >= r.y + r.h) break;
  }
  return true;
}

const adentro = (q, x, y) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h;

/**
 * Rayos desde los lados expuestos del rect de calma R (los que no comparte con otro rect de calma: una
 * columna de íconos tiene un solo contorno, el de la unión), cada `paso` px: [x, y, nx, ny].
 */
function rayos(R, vecinos, paso) {
  const lista = [];
  const lados = [[R.x, R.y, 1, 0, 0, -1, R.w], [R.x, R.y + R.h, 1, 0, 0, 1, R.w], [R.x, R.y, 0, 1, -1, 0, R.h], [R.x + R.w, R.y, 0, 1, 1, 0, R.h]];
  for (const [x0, y0, dx, dy, nx, ny, largo] of lados)
    for (let s = paso / 2; s < largo; s += paso) {
      const x = x0 + dx * s, y = y0 + dy * s;
      if (!vecinos.some((q) => adentro(q, x + nx, y + ny))) lista.push([x, y, nx, ny]);
    }
  return lista;
}

/**
 * La luma en los puntos de tierra a `o` px de cada rayo (NaN donde no vale) y su media; null si de los que
 * caen en el lienzo (lo de afuera no se ve) hay menos de 60 % válidos.
 */
function anillo(e, rs, o, vecinos, datos, caja) {
  const lumas = new Float32Array(rs.length).fill(NaN);
  let total = 0, n = 0, suma = 0;
  rs.forEach(([bx, by, nx, ny], k) => {
    const x = bx + nx * o, y = by + ny * o;
    if (x < 0 || y < 0 || x >= e.ancho || y >= e.alto) return;
    total++;
    if (!(muestrear(e.campo, x, y) < TIERRA_CSS * e.px)) return;
    if (o > 0 ? vecinos.some((q) => adentro(q, x, y)) : !vecinos.some((q) => adentro(q, x, y))) return;
    const ix = Math.floor(x) - caja.x, iy = Math.floor(y) - caja.y;
    if (ix < 0 || iy < 0 || ix >= caja.w || iy >= caja.h) return;
    lumas[k] = luma(datos, (iy * caja.w + ix) * 4);
    suma += lumas[k]; n++;
  });
  return total && n / total >= VALIDOS ? { lumas, media: suma / n } : null;
}

/** Desvío del salto (b − a) rayo por rayo, en los rayos que valen en los dos anillos (null si son menos de 8). */
function dispersionDelSalto(a, b) {
  const difs = [];
  for (let k = 0; k < a.lumas.length; k++) if (!Number.isNaN(a.lumas[k]) && !Number.isNaN(b.lumas[k])) difs.push(b.lumas[k] - a.lumas[k]);
  return difs.length >= 8 ? desvio(difs) : null;
}

/**
 * ¿Se ve un cuadrado atrás del ícono i? Anillos a −4, 4, 10, 16, 22 y 28 px CSS del contorno de los rects
 * de calma (solo puntos de tierra), en el tramo del contorno del ícono y de los rects que lo tocan (un lado
 * suelto de 80 px es poco para decir si sigue al rect): si entre dos vecinos la luma media salta ≥ 12 y a
 * lo largo de los dos el salto casi no cambia (su desvío rayo por rayo < 0,3 · salto), hay un borde que
 * sigue al rect. Devuelve true, false o null
 * (ningún par medible: el ícono no tiene un lado expuesto a la vista). Con `registro` (array), anota los anillos.
 */
export function medirCuadrado(e, i, registro = null) {
  const R = e.calma[i];
  if (!e.campo || !R) return null;
  const px = e.px, m = 28 * px + 2, paso = Math.max(1, 2 * px);
  const cerca = (A, d) => e.calma.filter((q) => q !== A && q.x <= A.x + A.w + d && A.x - d <= q.x + q.w && q.y <= A.y + A.h + d && A.y - d <= q.y + q.h);
  const tramo = [R, ...cerca(R, 0)];
  const x0 = Math.min(...tramo.map((q) => q.x)) - m, y0 = Math.min(...tramo.map((q) => q.y)) - m;
  const caja = recortar({ x: x0, y: y0, w: Math.max(...tramo.map((q) => q.x + q.w)) + m - x0, h: Math.max(...tramo.map((q) => q.y + q.h)) + m - y0 }, e);
  if (!caja) return null;
  const vecinos = e.calma.filter((q) => q.x < caja.x + caja.w + m && caja.x - m < q.x + q.w && q.y < caja.y + caja.h + m && caja.y - m < q.y + q.h);
  const datos = e.ctx.getImageData(caja.x, caja.y, caja.w, caja.h).data;
  const rs = tramo.flatMap((q) => rayos(q, cerca(q, m), paso));
  const anillos = ANILLOS_CSS.map((o) => anillo(e, rs, o * px, vecinos, datos, caja));
  let hay = null;
  for (let k = 0; k < anillos.length - 1; k++) {
    const a = anillos[k], b = anillos[k + 1], dispersion = a && b ? dispersionDelSalto(a, b) : null;
    if (dispersion === null) continue;
    const salto = Math.abs(a.media - b.media);
    registro?.push({ o: ANILLOS_CSS[k], salto: red(salto), dispersion: red(dispersion) });
    hay = hay || (salto >= SALTO && dispersion < DISPERSION * salto);
  }
  return hay;
}

/** Mide cada ícono: contraste del rótulo, sigma, cambio en 1 s, si está en su isla y si hay un cuadrado atrás. */
export async function medirCalma(e) {
  const celdas = e.obstaculos.filter((o) => o.tipo === "icono");
  const casos = [];
  celdas.forEach((c, i) => {
    const calma = recortar(e.calma[i], e);
    const rotulo = recortar({ x: c.x, y: c.y + c.h * 0.6, w: c.w, h: c.h * 0.4 }, e);
    const campo = { x: Math.max(0, e.calma[i].x), y: Math.max(0, e.calma[i].y) };
    campo.w = Math.min(e.ancho, e.calma[i].x + e.calma[i].w) - campo.x;
    campo.h = Math.min(e.alto, e.calma[i].y + e.calma[i].h) - campo.y;
    if (calma && rotulo) casos.push({ i, calma, rotulo, campo });
  });
  const a = casos.map((k) => lumas(e, k.calma));
  const colores = casos.map((k) => colorMedio(e, k.rotulo));
  const islas = casos.map((k) => enIsla(e, k.campo));
  const cuadrados = casos.map((k) => medirCuadrado(e, k.i));
  await esperar(1000);
  const fallas = [];
  casos.forEach((k, n) => {
    const b = lumas(e, k.calma);
    const medida = { i: k.i, contraste: red(contraste("#ffffff", colores[n])), sigma: red(desvio(a[n])), cambio: red(difMedia(a[n], b)), enIsla: islas[n], cuadrado: cuadrados[n] };
    if (medida.contraste < UMBRAL.contraste || medida.sigma > UMBRAL.sigma || medida.cambio > UMBRAL.cambio || !medida.enIsla || medida.cuadrado === true) fallas.push(medida);
  });
  return { n: casos.length, cuadrados: cuadrados.filter((c) => c === true).length, sinCuadrado: cuadrados.filter((c) => c === false).length, fallas };
}

/** Copia achicada del lienzo (~480 px de ancho) para comparar cuadros seguidos sin leer millones de píxeles. */
function crearChico(e) {
  const escala = Math.max(1, e.ancho / ANCHO_CHICO);
  const w = Math.max(1, Math.round(e.ancho / escala)), h = Math.max(1, Math.round(e.alto / escala));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return {
    leer() {
      ctx.drawImage(e.canvas, 0, 0, w, h);
      return lumas({ ctx }, { x: 0, y: 0, w, h });
    },
    mascara(zonas) {
      const m = new Uint8Array(w * h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const x = ((i + 0.5) * e.ancho) / w, y = ((j + 0.5) * e.alto) / h;
          if (zonas.some((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)) m[j * w + i] = 1;
        }
      return m;
    },
  };
}

function lumasCompletas(e) {
  return lumas(e, { x: 0, y: 0, w: e.ancho, h: e.alto });
}

function mascaraCompleta(e, zonas) {
  const m = new Uint8Array(e.ancho * e.alto);
  for (const z of zonas) {
    const r = recortar({ x: Math.floor(z.x), y: Math.floor(z.y), w: Math.ceil(z.w) + 1, h: Math.ceil(z.h) + 1 }, e);
    if (!r) continue;
    for (let y = r.y; y < r.y + r.h; y++) m.fill(1, y * e.ancho + r.x, y * e.ancho + r.x + r.w);
  }
  return m;
}

/**
 * Graba un reacomodo: corre `accion` (que manda los cambios) y mide espera, duración, saltos entre
 * cuadros dentro de las zonas, quietud mientras se arrastra o espera, y cambios afuera de las zonas.
 * `oyentes` es el Set de la demo que recibe etapa, cambio y cuadro del SDK.
 */
export function grabarReacomodo(e, oyentes, accion) {
  return new Promise((resolver) => {
    const chico = crearChico(e);
    const referencia = chico.leer();
    const maxDif = new Float32Array(referencia.length);
    let fase = "espera", accionLista = false, ultimoCambio = null, cambioDeLaUltima = null, inicioUltima = null, finUltima = null;
    let transiciones = 0, quietoAntes = null, zonas = [], mascara = null, antesChico = null, previo = null, antesCompleto = null, maxPar = 0;

    const revisarFin = () => {
      if (fase === "transicion" && accionLista && e.reacomodo.etapa === "quieto" && !e.moviendo) {
        fase = "despues";
        setTimeout(cerrar, ANTES_DE_CERRAR);
      }
    };
    const oyente = {
      cambio(ms) { ultimoCambio = ms; },
      etapa(nombre, ms) {
        if (nombre === "salir" || nombre === "fundido") {
          transiciones++;
          inicioUltima = ms; cambioDeLaUltima = ultimoCambio;
          zonas = zonas.concat(e.reacomodo.zonas);
          mascara = chico.mascara(zonas);
          if (fase === "espera") {
            quietoAntes = difMedia(maxDif, new Float32Array(maxDif.length), mascara);
            antesCompleto = lumasCompletas(e);
            antesChico = chico.leer();
            previo = antesChico;
            fase = "transicion";
          }
        } else if (nombre === "quieto" && fase === "transicion") {
          finUltima = ms;
          revisarFin();
        }
      },
      cuadro() {
        if (fase === "espera") {
          const s = chico.leer();
          for (let p = 0; p < s.length; p++) { const d = Math.abs(s[p] - referencia[p]); if (d > maxDif[p]) maxDif[p] = d; }
        } else if (fase === "transicion") {
          const s = chico.leer();
          maxPar = Math.max(maxPar, difMedia(s, previo, mascara));
          previo = s;
        }
      },
    };

    const tope = setTimeout(() => cerrar(), TOPE_GRABACION);
    function cerrar() {
      if (fase === "fin") return;
      const huboTransicion = fase !== "espera";
      fase = "fin";
      clearTimeout(tope);
      oyentes.delete(oyente);
      if (!huboTransicion) {
        resolver({ esperaMs: null, totalMs: null, saltoMax: null, quietoAntes: null, fueraCambio: null, fueraPixeles: null, transiciones, ok: false });
        return;
      }
      const total = difMedia(chico.leer(), antesChico, mascara);
      const despues = lumasCompletas(e);
      const adentro = mascaraCompleta(e, zonas);
      let suma = 0, n = 0, cambiados = 0;
      for (let p = 0; p < despues.length; p++) {
        if (adentro[p]) continue;
        const d = Math.abs(despues[p] - antesCompleto[p]);
        suma += d; n++;
        if (d > UMBRAL.fueraLuma) cambiados++;
      }
      const res = {
        esperaMs: cambioDeLaUltima === null ? null : Math.round(inicioUltima - cambioDeLaUltima),
        totalMs: cambioDeLaUltima === null || finUltima === null ? null : Math.round(finUltima - cambioDeLaUltima),
        saltoMax: red(maxPar / Math.max(total, 1)),
        quietoAntes: red(quietoAntes),
        fueraCambio: red(n ? suma / n : 0),
        fueraPixeles: red(n ? (cambiados / n) * 100 : 0), // porcentaje
        transiciones,
      };
      res.ok = res.esperaMs !== null && res.esperaMs >= UMBRAL.esperaMin && res.esperaMs <= UMBRAL.esperaMax
        && res.totalMs !== null && res.totalMs < UMBRAL.total && res.saltoMax <= UMBRAL.salto && res.quietoAntes <= UMBRAL.quietoAntes
        && res.fueraCambio <= UMBRAL.fuera && res.fueraPixeles <= UMBRAL.fueraPct && transiciones === 1;
      resolver(res);
    }

    oyentes.add(oyente);
    Promise.resolve().then(accion).catch(() => {}).finally(() => { accionLista = true; revisarFin(); });
  });
}
