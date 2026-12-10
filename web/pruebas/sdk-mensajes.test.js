import test from "node:test";
import assert from "node:assert/strict";
import { validarMensaje, curvaNoche } from "../fondos/_sdk/mensajes.js";

const P = ["#e9dcc0", "#c9b48a", "#3b2a1a", "#8c2f1b", "#56704a"];
const config = () => ({ semilla: 5, paleta: [...P], valores: { radio: 60 }, reacciones: { puntero: true, clic: false, hora: true, sonido: false } });
const iniciar = (extra = {}) => ({
  tipo: "iniciar", v: 1, modo: "escritorio", idioma: "es", pantalla: { ancho: 1920, alto: 1080, escala: 1.25 },
  fpsMax: 30, calidad: 1, config: config(), paletaNoche: null, hora: 600, iconos: [], ventanas: [], ...extra,
});
const rects = (n) => Array.from({ length: n }, (_, i) => ({ x: i, y: i, w: 10, h: 10 }));

test("iniciar válido se acepta y los campos de más se ignoran", () => {
  const m = validarMensaje(iniciar({ basura: "x", iconos: rects(3) }));
  assert.equal(m.tipo, "iniciar");
  assert.equal(m.iconos.length, 3);
  assert.equal(m.basura, undefined);
  assert.equal(m.config.paletaNoche, null);
});

test("paletaNoche acepta 5 hex (dentro de config o al lado) y rechaza lo demás", () => {
  const N = ["#2a2118", "#3a2e20", "#d8c6a0", "#b0583a", "#6d8a63"];
  assert.deepEqual(validarMensaje(iniciar({ paletaNoche: N })).config.paletaNoche, N);
  assert.deepEqual(validarMensaje({ tipo: "config", config: { ...config(), paletaNoche: N } }).config.paletaNoche, N);
  assert.equal(validarMensaje(iniciar({ paletaNoche: N.slice(1) })), null);
});

test("arrays de más se descartan", () => {
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(500) }).rects.length, 500);
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(501) }), null);
  assert.equal(validarMensaje({ tipo: "ventanas", rects: rects(64) }).rects.length, 64);
  assert.equal(validarMensaje({ tipo: "ventanas", rects: rects(65) }), null);
  assert.equal(validarMensaje(iniciar({ ventanas: rects(65) })), null);
});

test("números no finitos o fuera de rango se descartan", () => {
  for (const malo of [NaN, Infinity, -Infinity, 1e9, "5", null]) {
    assert.equal(validarMensaje({ tipo: "puntero", x: malo, y: 1, dentro: true }), null, String(malo));
    assert.equal(validarMensaje({ tipo: "iconos", rects: [{ x: malo, y: 0, w: 1, h: 1 }] }), null);
  }
  assert.equal(validarMensaje({ tipo: "iconos", rects: [{ x: 0, y: 0, w: -1, h: 1 }] }), null);
  assert.equal(validarMensaje({ tipo: "hora", minutos: 1440 }), null);
  assert.equal(validarMensaje(iniciar({ pantalla: { ancho: NaN, alto: 1, escala: 1 } })), null);
  assert.equal(validarMensaje(iniciar({ config: { ...config(), semilla: -1 } })), null);
});

test("colores inválidos se descartan", () => {
  for (const malo of ["rojo", "#fff", "#gggggg", "url(x)", 5, null]) {
    const c = config(); c.paleta[2] = malo;
    assert.equal(validarMensaje({ tipo: "config", config: c }), null, String(malo));
  }
  const corta = config(); corta.paleta.pop();
  assert.equal(validarMensaje({ tipo: "config", config: corta }), null);
});

test("tipos desconocidos, valores con claves raras y recursos raros se descartan", () => {
  for (const m of [null, 5, "x", [], {}, { tipo: "eval" }, { tipo: 5 }]) assert.equal(validarMensaje(m), null);
  const c = config(); c.valores = { "__proto__x": 1 };
  assert.equal(validarMensaje({ tipo: "config", config: c }), null);
  assert.equal(validarMensaje(iniciar({ recursos: "https://x.example/" })), null);
  assert.equal(validarMensaje(iniciar({ recursos: "../u-0a1b2c3d/" })).recursos, "../u-0a1b2c3d/");
});

test("sonido se acota a 0..1 y el resto de los tipos pasan", () => {
  assert.equal(validarMensaje({ tipo: "sonido", nivel: 5 }).nivel, 1);
  assert.equal(validarMensaje({ tipo: "sonido", nivel: -2 }).nivel, 0);
  assert.equal(validarMensaje({ tipo: "pausa", pausado: true }).pausado, true);
  assert.equal(validarMensaje({ tipo: "pausa", pausado: "si" }), null);
  assert.equal(validarMensaje({ tipo: "salir" }).tipo, "salir");
  assert.deepEqual(validarMensaje({ tipo: "rendimiento", fpsMax: 99, calidad: 0.1 }), { tipo: "rendimiento", fpsMax: 30, calidad: 0.5 });
  assert.equal(validarMensaje({ tipo: "clic", x: 1, y: 2 }).x, 1);
});

test("iniciar acepta v 1 o 2 y nada más", () => {
  assert.equal(validarMensaje(iniciar({ v: 2 })).tipo, "iniciar");
  for (const malo of [3, 0, "2", null, undefined, 1.5]) assert.equal(validarMensaje(iniciar({ v: malo })), null, String(malo));
});

test("idioma: solo es o en; lo demás se descarta", () => {
  assert.deepEqual(validarMensaje({ tipo: "idioma", idioma: "en", extra: 1 }), { tipo: "idioma", idioma: "en" });
  assert.equal(validarMensaje({ tipo: "idioma", idioma: "es" }).idioma, "es");
  for (const malo of ["<script>alert(1)</script>", "fr", "EN", "", "e".repeat(10000), 5, null, { es: 1 }, ["es"]])
    assert.equal(validarMensaje({ tipo: "idioma", idioma: malo }), null, String(malo).slice(0, 20));
});

test("ventanas: arrastrando es booleano y si falta es false", () => {
  assert.equal(validarMensaje({ tipo: "ventanas", rects: rects(2) }).arrastrando, false);
  assert.equal(validarMensaje({ tipo: "ventanas", rects: rects(2), arrastrando: true }).arrastrando, true);
  for (const malo of ["true", 1, null, {}]) assert.equal(validarMensaje({ tipo: "ventanas", rects: rects(2), arrastrando: malo }), null);
});

test("iconos: arrastrando es booleano y si falta es false (W1)", () => {
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(2) }).arrastrando, false);
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(2), arrastrando: true }).arrastrando, true);
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(2), arrastrando: false }).arrastrando, false);
  for (const malo of ["true", 1, null, {}]) assert.equal(validarMensaje({ tipo: "iconos", rects: rects(2), arrastrando: malo }), null);
});

test("soloBorde: verdadero solo si lo único que cambia entre dos valores es borde", async () => {
  const { soloBorde } = await import("../fondos/_sdk/mensajes.js");
  assert.equal(soloBorde({ isla: 120, borde: 35, puntitos: 50 }, { isla: 120, borde: 0, puntitos: 50 }), true);
  assert.equal(soloBorde({ isla: 120, borde: 35 }, { isla: 130, borde: 0 }), false);
  assert.equal(soloBorde({ isla: 120 }, { isla: 120, borde: 5 }), true);
});

test("islas: opcionales, con índices válidos sin repetir y marcas con formato; si no validan se descarta el mensaje entero", () => {
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(3) }).islas, null);
  const ok = validarMensaje({ tipo: "iconos", rects: rects(3), islas: [{ iconos: [0, 2], marcas: ["pendiente", "a-1"] }, { iconos: [1], marcas: [] }] });
  assert.deepEqual(ok.islas, [{ iconos: [0, 2], marcas: ["pendiente", "a-1"] }, { iconos: [1], marcas: [] }]);
  const malas = [
    "x", [{ iconos: [3], marcas: [] }], [{ iconos: [-1], marcas: [] }], [{ iconos: [0.5], marcas: [] }],
    [{ iconos: [0, 0], marcas: [] }], [{ iconos: [0], marcas: [] }, { iconos: [0], marcas: [] }], [{ iconos: [], marcas: [] }],
    [{ iconos: [0], marcas: ["<script>"] }], [{ iconos: [0], marcas: ["Mayus"] }], [{ iconos: [0], marcas: ["a".repeat(25)] }],
    [{ iconos: [0], marcas: Array(9).fill("a") }], [{ iconos: [0], marcas: "a" }], [null], [{ iconos: "0" }],
  ];
  for (const islas of malas) assert.equal(validarMensaje({ tipo: "iconos", rects: rects(3), islas }), null, JSON.stringify(islas));
  const quinientas = Array.from({ length: 500 }, (_, i) => ({ iconos: [i], marcas: [] }));
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(500), islas: quinientas }).islas.length, 500);
  assert.equal(validarMensaje({ tipo: "iconos", rects: rects(500), islas: [...quinientas, { iconos: [0], marcas: [] }] }), null);
});

test("curvaNoche: 1 de 20:30 a 5:30, 0 de 7:30 a 18:30, rampas suaves", () => {
  const h = (hh, mm = 0) => hh * 60 + mm;
  for (const m of [h(20, 30), h(23), h(0), h(3), h(5, 30)]) assert.equal(curvaNoche(m), 1, `m=${m}`);
  for (const m of [h(7, 30), h(12), h(18, 30)]) assert.equal(curvaNoche(m), 0, `m=${m}`);
  assert.ok(Math.abs(curvaNoche(h(19, 30)) - 0.5) < 1e-9);
  assert.ok(Math.abs(curvaNoche(h(6, 30)) - 0.5) < 1e-9);
  let previo = 0;
  for (let m = h(18, 30); m <= h(20, 30); m += 5) { const v = curvaNoche(m); assert.ok(v >= previo); previo = v; }
  assert.equal(curvaNoche(1440 + h(12)), 0);
});
