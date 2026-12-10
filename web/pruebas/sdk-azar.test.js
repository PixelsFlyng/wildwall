import test from "node:test";
import assert from "node:assert/strict";
import { crearAzar, crearRuido } from "../fondos/_sdk/azar.js";

test("crearAzar es determinista y distinto según la semilla", () => {
  const a = crearAzar(42), b = crearAzar(42), c = crearAzar(43);
  const sa = Array.from({ length: 20 }, () => a.sig());
  const sb = Array.from({ length: 20 }, () => b.sig());
  const sc = Array.from({ length: 20 }, () => c.sig());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((v) => v >= 0 && v < 1));
});

test("entre, entero, elegir y gauss respetan sus rangos", () => {
  const az = crearAzar(1);
  for (let i = 0; i < 500; i++) {
    const v = az.entre(5, 10), n = az.entero(2, 4);
    assert.ok(v >= 5 && v < 10);
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 4);
    assert.ok(["a", "b", "c"].includes(az.elegir(["a", "b", "c"])));
  }
  const g = Array.from({ length: 4000 }, () => az.gauss());
  const media = g.reduce((s, v) => s + v, 0) / g.length;
  assert.ok(Math.abs(media) < 0.1 && g.every(Number.isFinite));
});

test("entero alcanza ambos extremos", () => {
  const az = crearAzar(9), vistos = new Set();
  for (let i = 0; i < 300; i++) vistos.add(az.entero(0, 2));
  assert.deepEqual([...vistos].sort(), [0, 1, 2]);
});

test("crearRuido es determinista, acotado y continuo", () => {
  const a = crearRuido(5), b = crearRuido(5), c = crearRuido(6);
  let distinto = false;
  for (let i = 0; i < 200; i++) {
    const x = i * 0.37, y = i * 0.21;
    assert.equal(a.r2(x, y), b.r2(x, y));
    assert.ok(Math.abs(a.r2(x, y)) <= 1 && Math.abs(a.fbm(x, y, 4)) <= 1);
    if (a.r2(x, y) !== c.r2(x, y)) distinto = true;
    assert.ok(Math.abs(a.r2(x, y) - a.r2(x + 0.001, y)) < 0.05, "continuo");
  }
  assert.ok(distinto);
});
