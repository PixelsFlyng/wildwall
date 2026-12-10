import test from "node:test";
import assert from "node:assert/strict";
import { campoDistancia, muestrear, contornos, suavizar, dentro } from "../fondos/_sdk/geometria.js";
import { crearAzar } from "../fondos/_sdk/azar.js";

const rect = (x, y, w, h) => ({ x, y, w, h });

test("el campo es negativo adentro y positivo afuera", () => {
  const campo = campoDistancia(400, 300, 4, [rect(100, 100, 80, 60)], { redondeo: 6 });
  assert.ok(muestrear(campo, 140, 130) < 0, "centro");
  assert.ok(muestrear(campo, 300, 250) > 50, "lejos");
  assert.ok(Math.abs(muestrear(campo, 100, 130)) < 1.5, "sobre el borde izquierdo");
  assert.ok(Math.abs(muestrear(campo, 60, 130) - 40) < 1.5, "40 px a la izquierda");
});

test("sin rects todo queda lejos", () => {
  const campo = campoDistancia(100, 100, 10, []);
  assert.ok(muestrear(campo, 50, 50) > 1000);
  assert.deepEqual(contornos(campo, 10), []);
});

test("los contornos son anillos cerrados que rodean cada rect", () => {
  const rects = [rect(60, 60, 60, 50), rect(300, 200, 80, 40), rect(0, 0, 30, 30)];
  const campo = campoDistancia(480, 320, 4, rects, { redondeo: 4 });
  const anillos = contornos(campo, 12);
  assert.equal(anillos.length, 3);
  for (const r of rects) {
    const rodea = anillos.some((a) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < a.length; i += 2) {
        x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]);
        y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]);
      }
      return x0 <= r.x + 1 && y0 <= r.y + 1 && x1 >= r.x + r.w - 1 && y1 >= r.y + r.h - 1 && x1 - x0 < r.w + 40;
    });
    assert.ok(rodea, `un anillo rodea ${JSON.stringify(r)}`);
  }
  for (const a of anillos) assert.ok(a.length >= 8 && a.length % 2 === 0);
});

test("un rect pegado al borde del canvas igual cierra su anillo", () => {
  const campo = campoDistancia(200, 100, 4, [rect(-20, -20, 80, 60)]);
  const anillos = contornos(campo, 10);
  assert.equal(anillos.length, 1);
});

test("suavizar duplica los puntos por iteración", () => {
  const campo = campoDistancia(200, 200, 4, [rect(50, 50, 80, 80)]);
  const [a] = contornos(campo, 8);
  assert.equal(suavizar(a, 2).length, a.length * 4);
});

test("dentro respeta el margen", () => {
  const rs = [rect(10, 10, 20, 20)];
  assert.ok(dentro(rs, 15, 15, 0));
  assert.ok(!dentro(rs, 5, 15, 0));
  assert.ok(dentro(rs, 5, 15, 6));
});

test("rendimiento del campo: 1920x1080, celda 8, 60 rects", () => {
  const az = crearAzar(7);
  const rects = Array.from({ length: 60 }, () => rect(az.entre(0, 1800), az.entre(0, 1000), 76, 88));
  const op = { redondeo: 6, ruido: { semilla: 3, escala: 0.008, amplitud: 25 } };
  campoDistancia(1920, 1080, 8, rects, op); // calienta
  // El mínimo de 3 corridas, para no depender de la carga de la máquina
  let ms = Infinity;
  for (let v = 0; v < 3; v++) {
    const t0 = performance.now();
    campoDistancia(1920, 1080, 8, rects, op);
    ms = Math.min(ms, performance.now() - t0);
  }
  assert.ok(ms < 40, `el campo tardó ${ms.toFixed(1)} ms`);
});
