// Zona calma (C31): la celda de cada ícono más su aro queda siempre en tierra, con cualquier tamaño,
// escala, ruido y también pegada al borde de la pantalla.
import test from "node:test";
import assert from "node:assert/strict";
import { campoDistancia, muestrear } from "../fondos/_sdk/geometria.js";
import { CALMA_CSS, islaPx, rectsCalma, aplicarCalma, enCalma, rectsFuera } from "../fondos/_sdk/calma.js";

const CELDAS = { chico: [75, 62], mediano: [76, 94], grande: [112, 140] };

/** Íconos en grilla desde (2, 2) y pegados a los cuatro bordes y las cuatro esquinas, en px físicos. */
function escritorio(cw, ch, ancho, alto) {
  const rects = [];
  for (let i = 0; i < 12; i++) rects.push({ x: 2 + Math.floor(i / 6) * cw + 3 * cw, y: 2 + (i % 6) * ch, w: cw, h: ch, tipo: "icono" });
  const W = ancho - cw, H = alto - ch;
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [W / 2, H], [0, H / 2], [W, H / 2]])
    rects.push({ x: Math.round(x), y: Math.round(y), w: cw, h: ch, tipo: "icono" });
  rects.push({ x: Math.round(ancho * 0.55), y: Math.round(alto * 0.3), w: Math.round(520 * ancho / 1920), h: Math.round(340 * alto / 1080), tipo: "ventana" });
  return rects;
}

for (const [nombre, [w, h]] of Object.entries(CELDAS))
  for (const dpr of [1, 1.25, 1.5])
    test(`garantía de calma: celda ${nombre} con dpr ${dpr}`, () => {
      const ancho = Math.round(1280 * dpr), alto = Math.round(720 * dpr);
      const e = { px: dpr };
      const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      const obstaculos = escritorio(cw, ch, ancho, alto);
      const calma = rectsCalma(obstaculos.filter((o) => o.tipo === "icono"), CALMA_CSS * dpr);
      for (const celda of [Math.round(6 * dpr), Math.round(14 * dpr)])
        for (const amplitud of [60 * dpr, 250 * dpr]) {
          const isla = islaPx(e, 100); // lo más chico que se puede elegir
          const campo = campoDistancia(ancho, alto, celda, obstaculos, { redondeo: 30 * dpr, ruido: { semilla: 9, escala: 0.02, amplitud }, isla });
          aplicarCalma(campo, calma, { isla, amplitud, radio: 30 * dpr, calma: CALMA_CSS * dpr, ruido: amplitud > 100 * dpr ? { semilla: 9, escala: 0.02 } : null });
          for (const r of calma) {
            const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(ancho, r.x + r.w), y1 = Math.min(alto, r.y + r.h);
            for (let y = y0; y <= y1; y += 1)
              for (let x = x0; x <= x1; x += 1) {
                const v = muestrear(campo, x, y);
                if (!(v < 0)) assert.fail(`(${x}, ${y}) en el rect de calma tiene campo ${v.toFixed(2)} (celda ${celda}, ruido ${amplitud})`);
              }
          }
        }
    });

test("la garantía no toca la costa lejos de los íconos", () => {
  const obstaculos = [{ x: 400, y: 300, w: 76, h: 94, tipo: "icono" }];
  const op = { redondeo: 8, ruido: { semilla: 2, escala: 0.01, amplitud: 30 }, isla: 76 };
  const sin = campoDistancia(1000, 800, 8, obstaculos, op);
  const con = aplicarCalma(campoDistancia(1000, 800, 8, obstaculos, op), rectsCalma(obstaculos, 12), { isla: 76, amplitud: 30, radio: 8, calma: 12 });
  let distintos = 0;
  for (let i = 0; i < sin.d.length; i++) if (sin.d[i] !== con.d[i]) distintos++;
  for (const [x, y] of [[0, 0], [900, 700], [100, 500], [700, 100]]) assert.equal(muestrear(con, x, y), muestrear(sin, x, y));
  assert.ok(distintos < sin.d.length * 0.05, `cambió ${distintos} de ${sin.d.length} nodos`);
});

test("islaPx: 100 % es la celda con su aro de 12 px, 140 % deja 76 px, con tope, escala y defecto 120 %", () => {
  assert.equal(islaPx({ px: 1 }, 100), 12);
  assert.equal(islaPx({ px: 1 }, 140), 76);
  assert.equal(islaPx({ px: 1 }, 200), 172);
  assert.equal(islaPx({ px: 1 }, 50), 12);
  assert.equal(islaPx({ px: 1 }, 900), 172);
  assert.equal(islaPx({ px: 1 }, NaN), 44);
  assert.equal(islaPx({ px: 1 }, undefined), islaPx({ px: 1 }, 120));
  assert.equal(islaPx({ px: 1.5 }, 140), 114);
});

test("enCalma mira los rects de calma de e", () => {
  const e = { calma: rectsCalma([{ x: 100, y: 100, w: 76, h: 94 }], 12) };
  assert.equal(enCalma(e, 90, 90), true);
  assert.equal(enCalma(e, 80, 90), false);
  assert.equal(enCalma(e, 80, 90, 10), true);
  assert.equal(enCalma({}, 0, 0), false);
});

test("rectsFuera cubre justo lo que no tapan los rects, sin superponerse", () => {
  const W = 120, H = 80;
  const tapados = [{ x: 10, y: 10, w: 30, h: 30 }, { x: 30, y: 20, w: 30, h: 40 }, { x: -10, y: 60, w: 30, h: 40 }, { x: 100, y: 0, w: 40, h: 10 }];
  const fuera = rectsFuera(tapados, W, H);
  const cuenta = new Uint8Array(W * H);
  for (const r of fuera)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) cuenta[y * W + x]++;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const tapado = tapados.some((r) => x + 0.5 > r.x && x + 0.5 < r.x + r.w && y + 0.5 > r.y && y + 0.5 < r.y + r.h);
      assert.equal(cuenta[y * W + x], tapado ? 0 : 1, `(${x}, ${y})`);
    }
  assert.deepEqual(rectsFuera([], 10, 10), [{ x: 0, y: 0, w: 10, h: 10 }]);
  assert.ok(fuera.length < 20);
});

test("con ruido, la garantía suma un margen orgánico: la costa junto a un lado largo no corre derecha", () => {
  // una columna de íconos con la isla al 100 %: sin margen, la costa del lado expuesto quedaría a distancia fija del rect
  const px = 1, obstaculos = Array.from({ length: 6 }, (_, i) => ({ x: 20, y: 20 + i * 94, w: 76, h: 94, tipo: "icono" }));
  const calma = rectsCalma(obstaculos, CALMA_CSS * px), isla = islaPx({ px }, 100), amplitud = 24;
  const hacer = (ruido) => {
    const campo = campoDistancia(400, 640, 6, obstaculos, { redondeo: 14, ruido: { semilla: 3, escala: 0.016, amplitud }, isla });
    return aplicarCalma(campo, calma, { isla, amplitud, radio: 14, calma: CALMA_CSS * px, ruido });
  };
  const anchos = (campo) => {
    const x0 = calma[0].x + calma[0].w, w = [];
    for (let y = 40; y < 580; y += 6) { let x = x0; while (x < x0 + 80 && muestrear(campo, x, y) < 0) x++; w.push(x - x0); }
    return w;
  };
  const con = anchos(hacer({ semilla: 3, escala: 0.016 }));
  assert.ok(Math.max(...con) - Math.min(...con) >= 10, `la costa varía ${Math.max(...con) - Math.min(...con)} px`);
  for (const r of calma)
    for (let y = r.y; y <= r.y + r.h; y += 2) for (let x = Math.max(0, r.x); x <= r.x + r.w; x += 2) assert.ok(muestrear(hacer({ semilla: 3, escala: 0.016 }), x, y) < 0);
});
