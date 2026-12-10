// P2 (v3): en "salir" y "volver" la máscara del núcleo se rellena solo alrededor de las zonas (rellenarla entera
// frenaba el primer cuadro de la etapa) y tiene que quedar igual que rellenada entera.
import test from "node:test";
import assert from "node:assert/strict";
import { CALMA_CSS, islaPx, rectsCalma } from "../fondos/_sdk/calma.js";
import { opcionesCampo, calcularCampo } from "../fondos/_sdk/campo.js";
import { calcularZonas, nodosEnZonas, juntarCajas } from "../fondos/_sdk/reacomodo.js";
import { mascaraNucleo } from "../fondos/_sdk/nucleo.js";

// Lienzo de mentira: guarda lo que llega por putImageData y cuánta superficie se escribió.
globalThis.document = {
  createElement() {
    const c = { width: 0, height: 0, pixeles: null, escrito: 0 };
    c.getContext = () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData(img, dx, dy, sx, sy, sw, sh) {
        if (!c.pixeles) c.pixeles = new Uint8ClampedArray(img.data.length);
        for (let j = sy; j < sy + sh; j++) c.pixeles.set(img.data.subarray((j * img.width + sx) * 4, (j * img.width + sx + sw) * 4), (j * img.width + sx) * 4);
        c.escrito += sw * sh;
      },
    });
    return c;
  },
};

const ANCHO = 640, ALTO = 360;
const def = { campo: () => ({ celda: 6, radio: 14, ruido: { escala: 0.016, amplitud: 24 }, isla: islaPx({ px: 1 }, 120) }) };
const iconos = (lista) => lista.map(([x, y]) => ({ x, y, w: 76, h: 94, tipo: "icono" }));

function geometria(lista) {
  const obstaculos = iconos(lista);
  return { obstaculos, calma: rectsCalma(obstaculos, CALMA_CSS) };
}

/** Lo que tiene la máscara ahora (una copia) y cuánto se escribió en el último relleno. */
function leer(e) {
  const c = mascaraNucleo(e), escrito = c.escrito;
  c.escrito = 0;
  return { pixeles: Uint8ClampedArray.from(c.pixeles), escrito, total: c.width * c.height };
}

/** La misma máscara rellenada entera: un campo igual pero que no es de la tanda. */
function entera(e) {
  const copia = { ...e.campo, d: Float32Array.from(e.campo.d) };
  delete copia.origen;
  const r = leer({ ...e, campo: copia });
  assert.equal(r.escrito, r.total, "la de control se rellena entera");
  return r.pixeles;
}

test("salir y volver: la máscara rellenada alrededor de las zonas es igual a la rellenada entera", () => {
  const A = geometria([[2, 2], [2, 98], [2, 194], [300, 120], [540, 260]]);
  const B = geometria([[2, 2], [2, 98], [2, 194], [380, 60], [540, 260], [200, 250]]);
  const e = { px: 1, ancho: ANCHO, alto: ALTO, semilla: 4242, obstaculos: A.obstaculos, calma: A.calma, reacomodo: { etapa: "quieto", zonas: [], n: 0 } };
  const op = opcionesCampo(def, e);
  e.campo = calcularCampo(e, op, A);
  leer(e); // quieto: la máscara de antes

  // salir: geometría nueva en `e`, el campo de antes
  Object.assign(e, B);
  const zonas = calcularZonas(A.obstaculos, B.obstaculos, op.alcance, ANCHO, ALTO, 1.001);
  const enZonas = nodosEnZonas(e.campo, zonas);
  const despues = calcularCampo(e, op, B, e.campo, enZonas.mascara);
  e.reacomodo = { etapa: "salir", zonas, n: 1, antes: { obstaculos: A.obstaculos, campo: e.campo }, despues: { obstaculos: B.obstaculos, campo: despues } };
  const salir = leer(e);
  assert.ok(salir.escrito > 0 && salir.escrito < salir.total, `salir rellena ${salir.escrito} de ${salir.total}`);
  assert.deepEqual(salir.pixeles, entera(e), "salir");

  // volver: el campo de después
  leer(e); // vuelve a dejar la máscara de la tanda
  e.campo = despues;
  e.reacomodo = { ...e.reacomodo, etapa: "volver" };
  const volver = leer(e);
  assert.ok(volver.escrito > 0 && volver.escrito < volver.total, `volver rellena ${volver.escrito} de ${volver.total}`);
  assert.deepEqual(volver.pixeles, entera(e), "volver");
});

test("un campo que no es de la tanda (geometría completa) rellena todo", () => {
  const A = geometria([[2, 2], [300, 120]]);
  const e = { px: 1, ancho: ANCHO, alto: ALTO, semilla: 7, obstaculos: A.obstaculos, calma: A.calma, reacomodo: { etapa: "quieto", zonas: [{ x: 0, y: 0, w: 50, h: 50 }], n: 3, antes: null, despues: null } };
  e.campo = calcularCampo(e, opcionesCampo(def, e), A);
  const r = leer(e);
  assert.equal(r.escrito, r.total);
});

test("juntarCajas: une las que se tocan, en cadena, y deja aparte las sueltas", () => {
  const res = juntarCajas([{ x: 0, y: 0, w: 10, h: 10 }, { x: 50, y: 50, w: 5, h: 5 }, { x: 10, y: 5, w: 10, h: 10 }, { x: 19, y: 14, w: 3, h: 3 }]);
  assert.deepEqual(res.sort((a, b) => a.x - b.x), [{ x: 0, y: 0, w: 22, h: 17 }, { x: 50, y: 50, w: 5, h: 5 }]);
});
