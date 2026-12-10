// Los 13 fondos de fábrica (W3, W4, S8): manifiestos según F4 con el grupo Aspecto, paletas sin amarillo
// saturado, miniaturas de 960x540, solo archivos propios y del SDK, y nada de red ni HTML armado.
// Cada test lee lo suyo adentro: un fondo que todavía no existe falla solo en sus tests.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { aHsl, contraste } from "../comun/color.js";

const IDS = [
  "mapa-antiguo", "carta-nautica", "archipielago-neon", "arena-zen", "pradera-acuarela", "cosmos",
  "retro", "multicolor", "playa", "rompecabezas", "planeta-rojo", "terminal", "circuito",
];
const NOMBRES_NUEVOS = {
  retro: ["Retro de videojuegos", "Retro arcade"], multicolor: ["Multicolor", "Multicolor"], playa: ["Playa", "Beach"],
  rompecabezas: ["Rompecabezas", "Jigsaw"], "planeta-rojo": ["Planeta rojo", "Red planet"], terminal: ["Terminal", "Terminal"],
  circuito: ["Circuito", "Circuit board"],
};
const ISLA = { clave: "isla", nombre: { es: "Tamaño de isla", en: "Island size" }, tipo: "deslizador", min: 100, max: 200, paso: 5, defecto: 120 };
const BORDE = { clave: "borde", nombre: { es: "Movimiento del borde", en: "Edge motion" }, tipo: "deslizador", min: 0, max: 100, paso: 5, defecto: 35 };

const carpeta = (id) => new URL(`../fondos/${id}/`, import.meta.url);
const manifiesto = (id) => JSON.parse(readFileSync(new URL("manifest.json", carpeta(id)), "utf8"));
const codigo = (id) => readdirSync(carpeta(id)).filter((n) => /\.(js|html)$/.test(n)).map((f) => [f, readFileSync(new URL(f, carpeta(id)), "utf8")]);
const HEX = /^#[0-9a-fA-F]{6}$/;
const textoOk = (t, max) => typeof t === "object" && t !== null && ["es", "en"].every((k) => typeof t[k] === "string" && t[k].trim().length >= 1 && t[k].length <= max);
/** Amarillo saturado (W3): tono entre 40° y 70°, S > 0,55 y L entre 0,3 y 0,8. */
const amarillo = (hex) => { const [h, s, l] = aHsl(hex); return h >= 40 && h <= 70 && s > 0.55 && l > 0.3 && l < 0.8; };

/** S8: lo que ningún .js ni .html de un fondo de fábrica puede tener. */
const PROHIBIDO = [
  /https?:/, /["'`(]\s*\/\//, /\bfetch\(/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /\bimport\(/, /\bWorker\(/, /@import/,
  /\burl\(/, /<link/i, /<img/i, /<iframe/i, /\beval\(/, /new Function/, /innerHTML/, /outerHTML/, /insertAdjacentHTML/,
  /document\.write/, /window\.open/, /\blocation\b/,
];
const IMPORTS = /^(\.\/[a-z0-9-]+\.(js|json)|\.\.\/_sdk\/wildwall\.js|\.\.\/_sdk\/fabrica\.js|\.\.\/\.\.\/comun\/color\.js)$/;

for (const id of IDS) {
  test(`${id}: manifiesto según F4`, () => {
    const m = manifiesto(id);
    assert.equal(m.formato, "wildwall-fondo");
    assert.equal(m.v, 1);
    assert.equal(m.tipo, "programado");
    assert.ok(textoOk(m.nombre, 60) && textoOk(m.descripcion, 300));
    assert.ok(typeof m.autor === "string" && m.autor.length <= 60);
    assert.ok(existsSync(new URL(m.entrada, carpeta(id))), "la entrada existe");
    assert.ok(Buffer.byteLength(JSON.stringify(m)) < 64 * 1024);
    if (NOMBRES_NUEVOS[id]) assert.deepEqual([m.nombre.es, m.nombre.en], NOMBRES_NUEVOS[id]);
  });

  test(`${id}: las cuatro reacciones en true`, () => {
    const m = manifiesto(id);
    assert.deepEqual(Object.keys(m.reacciones).sort(), ["clic", "hora", "puntero", "sonido"]);
    for (const v of Object.values(m.reacciones)) assert.equal(v, true);
  });

  test(`${id}: primer grupo Aspecto con isla y borde, y al menos 3 controles propios válidos`, () => {
    const m = manifiesto(id);
    assert.ok(m.grupos.length >= 2 && m.grupos.length <= 8);
    const [aspecto, ...propios] = m.grupos;
    assert.deepEqual(aspecto.nombre, { es: "Aspecto", en: "Look" });
    assert.equal(aspecto.controles.length, 2);
    for (const [c, esperado] of [[aspecto.controles[0], ISLA], [aspecto.controles[1], BORDE]])
      for (const [k, v] of Object.entries(esperado)) assert.deepEqual(c[k], v, `${esperado.clave}.${k}`);
    const controles = m.grupos.flatMap((g) => { assert.ok(textoOk(g.nombre, 60)); return g.controles; });
    assert.ok(propios.flatMap((g) => g.controles).length >= 3, "al menos 3 controles propios");
    assert.ok(controles.length <= 32);
    assert.equal(new Set(controles.map((c) => c.clave)).size, controles.length, "claves únicas");
    for (const c of controles) {
      assert.match(c.clave, /^[a-zA-Z][a-zA-Z0-9]{0,31}$/);
      assert.ok(textoOk(c.nombre, 60));
      assert.ok(["deslizador", "interruptor"].includes(c.tipo), `${c.clave}: ${c.tipo}`);
      assert.ok(c.min < c.max && c.paso > 0 && c.paso <= c.max - c.min);
      assert.ok(c.defecto >= c.min && c.defecto <= c.max, `${c.clave} fuera de rango`);
      if (c.tipo === "interruptor") assert.deepEqual([c.min, c.max, c.paso], [0, 1, 1]);
    }
  });

  test(`${id}: tres paletas de 5 colores con su noche, sin amarillo saturado`, () => {
    const m = manifiesto(id);
    assert.equal(m.paletas.length, 3);
    for (const p of m.paletas) {
      assert.ok(textoOk(p.nombre, 60));
      for (const lista of [p.colores, p.noche]) {
        assert.equal(lista.length, 5);
        for (const c of lista) { assert.match(c, HEX); assert.ok(!amarillo(c), `${c} es amarillo saturado`); }
      }
    }
  });

  test(`${id}: miniatura PNG de 960x540`, () => {
    const b = readFileSync(new URL("miniatura.png", carpeta(id)));
    assert.equal(b.subarray(1, 4).toString("ascii"), "PNG");
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [960, 540]);
  });

  test(`${id}: solo archivos .html, .js, .json y .png, sin subcarpetas`, () => {
    for (const n of readdirSync(carpeta(id))) {
      assert.ok(!statSync(new URL(n, carpeta(id))).isDirectory(), `${n} es una carpeta`);
      assert.match(n, /\.(html|js|json|png)$/, n);
    }
  });

  test(`${id}: imports solo propios, del SDK y de comun (W3)`, () => {
    for (const [f, s] of codigo(id))
      for (const [, ruta] of s.matchAll(/\b(?:from|import)\s+["']([^"']+)["']/g)) assert.match(ruta, IMPORTS, `${f}: ${ruta}`);
  });

  test(`${id}: S8, el código no pide nada de afuera ni arma HTML`, () => {
    for (const [f, s] of codigo(id)) for (const re of PROHIBIDO) assert.doesNotMatch(s, re, `${f}: ${re}`);
  });
}

test("los 13 nombres son distintos entre sí (en es y en en)", () => {
  const nombres = IDS.map((id) => manifiesto(id).nombre);
  assert.equal(new Set(nombres.map((n) => n.es)).size, 13);
  assert.equal(new Set(nombres.map((n) => n.en)).size, 13);
});

// DISENO, "Color de la isla bajo el nombre": de día y de noche, con el blanco del nombre da 3:1 o más.
const COLOR_ISLA = {
  "mapa-antiguo": ["#7A5C3A", "#2C2A22"], "carta-nautica": ["#2F6E93", "#0B1F33"], "archipielago-neon": ["#1B1030"],
  "arena-zen": ["#7A6E58"], "pradera-acuarela": ["#5E8F5A"], cosmos: ["#120C2E"], retro: ["#3A2A8A", "#241A5E"],
  multicolor: ["#B0267A", "#2F5FB0", "#1F7F63", "#C24A3A", "#6A3FB0", "#2A1F3F"], playa: ["#8A6A5C", "#3E3440"],
  rompecabezas: ["#2B4C7E", "#C04A38", "#217F6A", "#6E45AA"], "planeta-rojo": ["#8A3F33", "#4A2A30"], terminal: ["#0C2A20"],
  circuito: ["#16507A", "#0F3350"],
};

test("el color de la isla bajo el nombre (DISENO) da contraste de 3 o más con el blanco", () => {
  assert.deepEqual(Object.keys(COLOR_ISLA).sort(), [...IDS].sort());
  for (const [id, colores] of Object.entries(COLOR_ISLA))
    for (const c of colores) assert.ok(contraste(c, "#ffffff") >= 3, `${id}: ${c}`);
});

// Zen y Pradera calculan el color de la isla de su paleta: si el archivo sigue ahí, cada paleta da 3:1 o más.
for (const id of ["arena-zen", "pradera-acuarela"]) {
  const ruta = new URL("colores.js", carpeta(id));
  test(`${id}: colorIsla de cada paleta (día y noche) da 3 o más con el blanco`, { skip: !existsSync(ruta) && "sin colores.js" }, async () => {
    const { colorIsla } = await import(ruta);
    for (const p of manifiesto(id).paletas)
      for (const lista of [p.colores, p.noche]) assert.ok(contraste(colorIsla(lista), "#ffffff") >= 3, `${lista.join()} -> ${colorIsla(lista)}`);
  });
}

const NOMBRES_MAPA = new URL("mapa-antiguo/nombres.js", new URL("../fondos/", import.meta.url));
test("nombres inventados del mapa: nunca forman una palabra bloqueada y no se repiten en una carta", { skip: !existsSync(NOMBRES_MAPA) && "sin nombres.js" }, async () => {
  const { palabra, crearNombres, bloqueado } = await import(NOMBRES_MAPA);
  const { crearAzar } = await import("../fondos/_sdk/azar.js");
  assert.ok(bloqueado("Isla Putaria") && bloqueado("NAZIland") && !bloqueado("Isla Marrúa"));
  for (let s = 0; s < 400; s++) {
    const azar = crearAzar(s);
    for (let i = 0; i < 20; i++) assert.ok(!bloqueado(palabra(azar)));
    const gen = crearNombres(crearAzar(s * 7)), vistos = new Set();
    for (let i = 0; i < 8; i++) {
      const n = gen.tierra();
      assert.ok(!bloqueado(n) && !vistos.has(n), n);
      vistos.add(n);
    }
  }
});

const CAPAS = new URL("../fondos/_capas/", import.meta.url);
test("_capas: solo importa de su carpeta, del SDK y de comun, sin red ni HTML", { skip: !existsSync(CAPAS) && "sin _capas" }, () => {
  for (const f of readdirSync(CAPAS).filter((n) => /\.(js|html)$/.test(n))) {
    const s = readFileSync(new URL(f, CAPAS), "utf8");
    assert.doesNotMatch(s, /https?:\/\/|innerHTML|outerHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket/, f);
    for (const [, ruta] of s.matchAll(/from\s+"([^"]+)"/g)) assert.match(ruta, /^(\.\/[a-z-]+\.js|\.\.\/_sdk\/(wildwall|fabrica)\.js|\.\.\/\.\.\/comun\/(color\.js|esquema-capas\.json))$/, `${f}: ${ruta}`);
  }
});
