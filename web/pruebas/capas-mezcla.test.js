// El campo en el paso de antes hacia después (_capas): empieza igual al de antes, termina igual al de después,
// las islas que siguen no parpadean y el área que cambia por paso es pareja.
import test from "node:test";
import assert from "node:assert/strict";
import { crearMezcla as mezclaCapas, entera as enteraCapas } from "../fondos/_capas/mezcla.js";

const COLS = 60, FILAS = 30, CELDA = 5;
/** Campo de distancia con signo a una unión de círculos {x, y, r} (negativo adentro). */
function campo(circulos) {
  const d = new Float32Array(COLS * FILAS);
  for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLS; i++)
    d[j * COLS + i] = Math.min(...circulos.map((c) => Math.hypot(i * CELDA - c.x, j * CELDA - c.y) - c.r));
  return { cols: COLS, filas: FILAS, celda: CELDA, d };
}
const cajas = [{ x: 0, y: 0, w: COLS * CELDA, h: FILAS * CELDA }];
const negativos = (d) => d.reduce((n, v) => n + (v < 0 ? 1 : 0), 0);

for (const [nombre, crear] of [["_capas", mezclaCapas]]) {
  // una isla se queda (con otra que se va y otra que llega): vieja = A y B, nueva = A y C
  const antes = campo([{ x: 70, y: 75, r: 40 }, { x: 150, y: 75, r: 25 }]);
  const despues = campo([{ x: 70, y: 75, r: 40 }, { x: 230, y: 75, r: 25 }]);

  test(`${nombre}: empieza igual al campo de antes y termina igual al de después`, () => {
    const m = crear(antes, despues, cajas, 200);
    m.poner(0);
    assert.deepEqual(Array.from(m.campo.d.map((v) => v < 0)), Array.from(antes.d.map((v) => v < 0)));
    m.poner(1);
    assert.deepEqual(Array.from(m.campo.d), Array.from(despues.d));
  });

  test(`${nombre}: la isla que se queda nunca parpadea y lo que cambia lo hace de a poco`, () => {
    const m = crear(antes, despues, cajas, 200), queda = [];
    antes.d.forEach((v, k) => { if (v < 0 && despues.d[k] < 0) queda.push(k); });
    assert.ok(queda.length > 50);
    const tamano = [];
    for (let p = 0; p <= 40; p++) {
      m.poner(p / 40);
      for (const k of queda) assert.ok(m.campo.d[k] < 0, `paso ${p}`);
      tamano.push(negativos(m.campo.d));
    }
    const sale = negativos(antes.d.filter((v, k) => v < 0 && despues.d[k] >= 0)), llega = negativos(despues.d.filter((v, k) => v < 0 && antes.d[k] >= 0));
    let salto = 0;
    for (let p = 1; p < tamano.length; p++) salto = Math.max(salto, Math.abs(tamano[p] - tamano[p - 1]));
    assert.ok(sale > 20 && llega > 20);
    assert.ok(salto <= 0.2 * (sale + llega), `un paso movió ${salto} de ${sale + llega}`);
    // primero se achica y después crece, sin vaivenes
    const minimo = Math.min(...tamano), iMin = tamano.indexOf(minimo);
    for (let p = 1; p <= iMin; p++) assert.ok(tamano[p] <= tamano[p - 1]);
    for (let p = iMin + 1; p < tamano.length; p++) assert.ok(tamano[p] >= tamano[p - 1]);
  });

  test(`${nombre}: sin cambios o sin cajas no inventa nada`, () => {
    const igual = crear(antes, antes, cajas, 200);
    igual.poner(0.5);
    assert.deepEqual(Array.from(igual.campo.d), Array.from(antes.d));
    const sinCajas = crear(antes, despues, [], 200);
    sinCajas.poner(0.7);
    assert.deepEqual(Array.from(sinCajas.campo.d), Array.from(antes.d));
  });
}

test("las cajas son píxeles enteros dentro del lienzo", () => {
  for (const entera of [enteraCapas]) {
    assert.deepEqual(entera({ x: -3.5, y: 10.2, w: 50.6, h: 20.1 }, 1000, 500), { x: 0, y: 10, w: 48, h: 21 });
    assert.deepEqual(entera({ x: 990.4, y: 490.2, w: 40, h: 40 }, 1000, 500), { x: 990, y: 490, w: 10, h: 10 });
  }
});
