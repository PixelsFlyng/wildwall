// Costas (W2): anillos cerrados y estables entre reacomodos; puntoEn y ondular dependen de la posición.
import test from "node:test";
import assert from "node:assert/strict";
import { campoDistancia, muestrear } from "../fondos/_sdk/geometria.js";
import { calcularCostas, puntoEn, ondularPuntos, faseEn } from "../fondos/_sdk/costas.js";
import { calcularZonas, nodosEnZonas } from "../fondos/_sdk/reacomodo.js";

const R = (x, y, w, h, tipo = "icono") => ({ x, y, w, h, tipo });
const op = { redondeo: 10, ruido: { semilla: 5, escala: 0.012, amplitud: 18 }, isla: 30 };
const campo = (rects, extra = {}) => campoDistancia(1000, 600, 6, rects, { ...op, ...extra });

const ANTES = [R(60, 60, 76, 94), R(60, 160, 76, 94), R(500, 300, 76, 94), R(820, 80, 76, 94)];
const DESPUES = [R(60, 60, 76, 94), R(60, 160, 76, 94), R(560, 320, 76, 94), R(820, 80, 76, 94)];

test("anillos cerrados: largo = suma de los tramos con el que cierra, y la normal mira al agua", () => {
  const a = campo(ANTES), costas = calcularCostas(a);
  assert.ok(costas.length >= 3);
  for (const c of costas) {
    const p = c.puntos, n = p.length / 2;
    assert.ok(n >= 3);
    assert.equal(c.acum.length, n);
    let largo = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; largo += Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]); }
    assert.ok(Math.abs(largo - c.largo) < 1e-3 * largo);
    let bien = 0;
    for (let i = 0; i < n; i += 3) {
      const x = p[i * 2], y = p[i * 2 + 1], nx = c.normales[i * 2], ny = c.normales[i * 2 + 1];
      if (muestrear(a, x + nx * 4, y + ny * 4) > muestrear(a, x - nx * 4, y - ny * 4)) bien++;
    }
    assert.ok(bien >= Math.ceil(n / 3) * 0.95, `normales hacia el agua: ${bien}`);
    assert.ok(c.caja.w > 0 && c.caja.h > 0);
  }
});

test("después de un reacomodo, los anillos de afuera de las zonas son los mismos objetos y los de adentro, nuevos", () => {
  const a = campo(ANTES);
  const previas = calcularCostas(a);
  const zonas = calcularZonas(ANTES, DESPUES, 30 + 18 + 48, 1000, 600);
  const { mascara } = nodosEnZonas(a, zonas);
  const b = campo(DESPUES, { base: a, mascara });
  const nuevas = calcularCostas(b, previas, zonas, 8);
  const toca = (c) => zonas.some((z) => c.caja.x - 8 <= z.x + z.w && z.x <= c.caja.x + c.caja.w + 8 && c.caja.y - 8 <= z.y + z.h && z.y <= c.caja.y + c.caja.h + 8);
  const quedan = nuevas.filter((c) => !toca(c)), cambian = nuevas.filter(toca);
  assert.ok(quedan.length >= 2 && cambian.length >= 1);
  for (const c of quedan) assert.ok(previas.includes(c), "un anillo lejos del cambio es el mismo objeto");
  for (const c of cambian) assert.ok(!previas.includes(c), "un anillo que toca una zona es nuevo");
  // sin zonas, todo es nuevo
  assert.ok(calcularCostas(b, previas, null).every((c) => !previas.includes(c)));
});

test("puntoEn: módulo largo, sobre la costa y con normal unitaria", () => {
  const a = campo(ANTES), [c] = calcularCostas(a);
  for (const s of [0, 13.7, c.largo / 3, c.largo * 0.99]) {
    const p = puntoEn(c, s), q = puntoEn(c, s + c.largo), r = puntoEn(c, s - 2 * c.largo);
    assert.ok(Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - r.y) < 1e-6);
    assert.ok(Math.abs(Math.hypot(p.nx, p.ny) - 1) < 1e-6);
    assert.ok(Math.abs(muestrear(a, p.x, p.y)) < 3, "el punto cae en la costa");
  }
});

test("ondular depende de la posición y del tiempo, no del orden de los puntos", () => {
  const [c] = calcularCostas(campo(ANTES));
  const n = c.puntos.length / 2, k = 7;
  const rotar = (a) => { const b = new Float32Array(a.length); for (let i = 0; i < n; i++) { b[i * 2] = a[((i + k) % n) * 2]; b[i * 2 + 1] = a[((i + k) % n) * 2 + 1]; } return b; };
  const otra = { puntos: rotar(c.puntos), normales: rotar(c.normales) };
  const a = ondularPuntos(c, 3.2, 4, 0.02, 10), b = ondularPuntos(otra, 3.2, 4, 0.02, 10);
  for (let i = 0; i < n; i++) {
    const j = (i - k + n) % n; // el punto i de la costa es el j de la rotada
    assert.ok(Math.abs(a[i * 2] - b[j * 2]) < 1e-5 && Math.abs(a[i * 2 + 1] - b[j * 2 + 1]) < 1e-5);
  }
  const quieto = ondularPuntos(c, 3.2, 0, 0.02, 10);
  for (let i = 0; i < c.puntos.length; i++) assert.ok(Math.abs(quieto[i] - c.puntos[i]) < 1e-6);
  const luego = ondularPuntos(c, 5, 4, 0.02, 10);
  let distinto = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - luego[i]) > 0.01) distinto++;
  assert.ok(distinto > a.length / 4, "se mueve con t");
  const destino = new Float32Array(c.puntos.length);
  assert.equal(ondularPuntos(c, 1, 2, 0.02, 10, destino), destino);
  const f = faseEn(100, 200, 4, 8);
  assert.ok(f >= 0 && f < 1 && f === faseEn(100, 200, 4, 8));
});
