// borde-movimiento.js: el movimiento sale de t y de la posición, nunca del índice del punto.
import test from "node:test";
import assert from "node:assert/strict";

class Path2DFalso {
  constructor() { this.puntos = []; }
  moveTo(x, y) { this.puntos.push([x, y]); }
  lineTo(x, y) { this.puntos.push([x, y]); }
  closePath() {}
}
globalThis.Path2D = Path2DFalso;
const { movimientoDe, periodoDe, prepararAnillo, caminoMovido, crearRuidoBorde } = await import("../fondos/_capas/borde-movimiento.js");

const e = { px: 1, calma: [], semilla: 5, movPermitido: 1 };
const cuadrado = new Float32Array([100, 100, 200, 100, 200, 200, 100, 200]);
const campo = { cols: 40, filas: 40, celda: 10, d: Float32Array.from({ length: 1600 }, (_, k) => { const x = (k % 40) * 10, y = Math.floor(k / 40) * 10; return Math.max(Math.abs(x - 150), Math.abs(y - 150)) - 50; }) };

test("movimientoDe: 0 con movimiento 0 o con movPermitido 0; 1 con 100", () => {
  assert.equal(movimientoDe(e, { movimiento: 0 }), 0);
  assert.equal(movimientoDe({ ...e, movPermitido: 0 }, { movimiento: 80 }), 0);
  assert.equal(movimientoDe(e, { movimiento: 100 }), 1);
  assert.equal(movimientoDe({}, { movimiento: 50 }), 0.5);
});

test("periodoDe: entre 6 y 14 s, más corto con más velocidad", () => {
  for (const v of [0, 0.5, 1, 3, 5]) assert.ok(periodoDe({ velocidad: v }) >= 6 && periodoDe({ velocidad: v }) <= 14);
  assert.ok(periodoDe({ velocidad: 5 }) <= periodoDe({ velocidad: 1 }));
});

test("las normales apuntan hacia afuera del terreno", () => {
  const a = prepararAnillo(e, cuadrado, campo);
  // el punto (200, 150) no está en la lista: se comprueba con el vértice (200,100): la normal sale hacia +x o -y
  assert.ok(a.nx[1] + (-a.ny[1]) > 0);
  assert.ok(a.nx[0] + a.ny[0] < 0);
});

test("ondulado: el mismo punto da lo mismo aunque cambie el orden del anillo", () => {
  const ruido = crearRuidoBorde(e);
  const a = prepararAnillo(e, cuadrado, campo);
  const rotado = prepararAnillo(e, new Float32Array([200, 200, 100, 200, 100, 100, 200, 100]), campo);
  const p1 = caminoMovido(a, "ondulado", 3.7, 1, 1, 10, 0, ruido).puntos;
  const p2 = caminoMovido(rotado, "ondulado", 3.7, 1, 1, 10, 0, ruido).puntos;
  const clave = (p) => p.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).sort().join("|");
  assert.equal(clave(p1), clave(p2));
});

test("la amplitud nunca pasa de 6 px CSS y con movimiento 0 no hay corrimiento", () => {
  const ruido = crearRuidoBorde(e);
  const a = prepararAnillo(e, cuadrado, campo);
  for (const estilo of ["olas", "ondulado"]) {
    for (const t of [0, 1.3, 5, 9.9]) {
      caminoMovido(a, estilo, t, 1, 1, 10, 0, ruido).puntos.forEach(([x, y], i) => {
        assert.ok(Math.hypot(x - cuadrado[i * 2], y - cuadrado[i * 2 + 1]) <= 6.001, `${estilo} t=${t}`);
      });
      caminoMovido(a, estilo, t, 0, 1, 10, 0, ruido).puntos.forEach(([x, y], i) => {
        assert.ok(Math.hypot(x - cuadrado[i * 2], y - cuadrado[i * 2 + 1]) < 1e-6, `${estilo} quieto`);
      });
    }
  }
});

test("el rect de calma apaga el movimiento a menos de 8 px", () => {
  const conCalma = { ...e, calma: [{ x: 90, y: 90, w: 30, h: 30 }] };
  const a = prepararAnillo(conCalma, cuadrado, campo);
  assert.equal(a.fc[0], 0); // el vértice (100,100) está dentro del rect
  assert.equal(a.fc[2], 1); // el opuesto está lejos
});
