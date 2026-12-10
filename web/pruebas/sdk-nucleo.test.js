// Núcleo de la isla (W2): vale 1 en todo rect de calma, baja a 0 hacia la costa y sale del mismo campo.
import test from "node:test";
import assert from "node:assert/strict";
import { muestrear } from "../fondos/_sdk/geometria.js";
import { CALMA_CSS, islaPx, rectsCalma } from "../fondos/_sdk/calma.js";
import { opcionesCampo, calcularCampo } from "../fondos/_sdk/campo.js";
import { pesoNucleo, enNucleo, factorCalma } from "../fondos/_sdk/nucleo.js";

const CELDAS = { chico: [75, 62], mediano: [76, 94], grande: [112, 140] };

/** Un `e` como el del SDK: columna de íconos, íconos sueltos y en los bordes, una ventana; campo como el ejemplo. */
function armar(nombre, dpr, isla, extras) {
  const [w, h] = CELDAS[nombre], px = dpr, ancho = Math.round(1280 * dpr), alto = Math.round(720 * dpr);
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr), obstaculos = [];
  for (let i = 0; i < 8; i++) obstaculos.push({ x: 2 + Math.floor(i / 4) * cw, y: 2 + (i % 4) * ch, w: cw, h: ch, tipo: "icono" });
  obstaculos.push({ x: ancho - cw, y: alto - ch, w: cw, h: ch, tipo: "icono" }, { x: Math.round(ancho / 2), y: alto - ch, w: cw, h: ch, tipo: "icono" });
  obstaculos.push({ x: Math.round(ancho * 0.6), y: Math.round(alto * 0.2), w: Math.round(400 * dpr), h: Math.round(260 * dpr), tipo: "ventana" });
  const e = { px, ancho, alto, semilla: 81723, obstaculos, reacomodo: { etapa: "quieto" } };
  e.calma = rectsCalma(obstaculos.filter((o) => o.tipo === "icono"), CALMA_CSS * px);
  const def = { campo: (q) => ({ celda: Math.max(3, Math.round(6 * q.px)), radio: 14 * q.px, ruido: { escala: 0.016 / q.px, amplitud: 24 * q.px }, isla: islaPx(q, isla), extras }) };
  const op = opcionesCampo(def, e);
  e.campo = calcularCampo(e, op, e);
  return e;
}

for (const nombre of Object.keys(CELDAS))
  for (const dpr of [1, 1.25, 1.5])
    test(`peso 1 en todo rect de calma, bordes incluidos: celda ${nombre}, dpr ${dpr}`, () => {
      for (const isla of [100, 120]) {
        const e = armar(nombre, dpr, isla);
        for (const r of e.calma) {
          const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(e.ancho, r.x + r.w), y1 = Math.min(e.alto, r.y + r.h);
          for (let y = y0; y <= y1; y += 3) for (const x of [x0, x1]) assert.equal(pesoNucleo(e, x, y), 1, `(${x}, ${y}) isla ${isla}`);
          for (let x = x0; x <= x1; x += 3) for (const y of [y0, y1]) assert.equal(pesoNucleo(e, x, y), 1, `(${x}, ${y}) isla ${isla}`);
          for (let y = y0; y <= y1; y += 9) for (let x = x0; x <= x1; x += 9) assert.equal(pesoNucleo(e, x, y), 1);
        }
      }
    });

const enRect = (e, x, y) => e.calma.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);

test("afuera de los rects sale del campo: 0 en el agua y junto a la costa, 1 en lo hondo, y sube hacia adentro", () => {
  const e = armar("mediano", 1.25, 120);
  let agua = 0, hondo = 0;
  for (let y = 0; y < e.alto; y += 7)
    for (let x = 0; x < e.ancho; x += 7) {
      if (enRect(e, x, y)) continue;
      const d = muestrear(e.campo, x, y), p = pesoNucleo(e, x, y);
      assert.ok(p >= 0 && p <= 1);
      if (d >= -0.5 * e.px) { assert.equal(p, 0, `(${x}, ${y}) campo ${d.toFixed(1)}`); agua++; }
      if (d <= -(6 + 14 + 6) * e.px) { assert.equal(p, 1, `(${x}, ${y}) campo ${d.toFixed(1)}`); hondo++; }
    }
  assert.ok(agua > 1000 && hondo > 100, `${agua} de agua, ${hondo} hondos`);
  // por una recta que va de lo hondo de la ventana al agua, el peso no sube
  const v = e.obstaculos.at(-1), y = v.y + v.h / 2;
  let previo = 1;
  for (let x = v.x + v.w / 2; x < e.ancho; x += 2) {
    const p = pesoNucleo(e, x, y);
    assert.ok(p <= previo + 0.02, `sube en x = ${x}`);
    previo = Math.min(previo, p);
  }
  assert.equal(previo, 0);
});

test("con una muesca (extra que resta) sobre un ícono, el rect de calma sigue en tierra y con peso 1", () => {
  const base = armar("mediano", 1, 120);
  const i = 9, ic = base.obstaculos[i];
  const e = armar("mediano", 1, 120, [{ x: ic.x + ic.w / 2, y: ic.y + ic.h / 2, r: 150, suma: false }]);
  const r = e.calma[i];
  for (let y = Math.max(0, r.y); y <= Math.min(e.alto, r.y + r.h); y += 2)
    for (let x = Math.max(0, r.x); x <= Math.min(e.ancho, r.x + r.w); x += 2) {
      assert.ok(muestrear(e.campo, x, y) < 0, `(${x}, ${y}) quedó en el agua`);
      assert.equal(pesoNucleo(e, x, y), 1);
    }
  // y la muesca sí le sacó tierra alrededor
  let menos = 0;
  for (let a = 0; a < 32; a++) {
    const x = ic.x + ic.w / 2 + Math.cos(a) * 95, y = ic.y + ic.h / 2 + Math.sin(a) * 95;
    if (muestrear(base.campo, x, y) < 0 && muestrear(e.campo, x, y) > 0) menos++;
  }
  assert.ok(menos >= 2, `la muesca pasó al agua ${menos} de 32 puntos`);
});

test("enNucleo mira el punto y su margen; factorCalma es 0 en el rect y 1 a 8 px CSS", () => {
  const e = armar("chico", 1.5, 120), r = e.calma[0];
  assert.equal(enNucleo(e, r.x + 5, r.y + 5), true);
  let afuera = null;
  for (let x = r.x + r.w; x < e.ancho && !afuera; x += 1) if (pesoNucleo(e, x, r.y + r.h / 2) <= 0.02 && muestrear(e.campo, x, r.y + r.h / 2) > 0) afuera = x;
  assert.ok(afuera, "hay agua a la derecha de la columna");
  assert.equal(enNucleo(e, afuera + 40 * e.px, r.y + r.h / 2), false);
  assert.equal(enNucleo(e, afuera + 2, r.y + r.h / 2, 60 * e.px), true);
  const sola = e.calma[8];
  assert.equal(factorCalma(e, sola.x + 3, sola.y + 3), 0);
  assert.equal(factorCalma(e, sola.x - 8 * e.px - 1, sola.y + sola.h / 2), 1);
  const medio = factorCalma(e, sola.x - 4 * e.px, sola.y + sola.h / 2);
  assert.ok(medio > 0 && medio < 1);
});

test("op: k y F se acotan (0..24 y 6..24) y un núcleo más chico no pesa más que uno más grande", () => {
  const e = armar("mediano", 1, 120);
  let suma = { chico: 0, grande: 0, raro: 0, defecto: 0 };
  for (let y = 0; y < e.alto; y += 11)
    for (let x = 0; x < e.ancho; x += 11) {
      if (enRect(e, x, y)) continue;
      suma.chico += pesoNucleo(e, x, y, { k: 24, F: 24 });
      suma.grande += pesoNucleo(e, x, y, { k: 0, F: 6 });
      suma.raro += pesoNucleo(e, x, y, { k: -50, F: 900 });
      suma.defecto += pesoNucleo(e, x, y);
    }
  assert.ok(suma.chico < suma.defecto && suma.defecto < suma.grande, JSON.stringify(suma));
  let igual = 0;
  for (let y = 0; y < e.alto; y += 37) for (let x = 0; x < e.ancho; x += 37) if (pesoNucleo(e, x, y, { k: -50, F: 900 }) === pesoNucleo(e, x, y, { k: 0, F: 24 })) igual++;
  assert.ok(igual > 0);
});
