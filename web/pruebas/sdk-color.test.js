import test from "node:test";
import assert from "node:assert/strict";
import { aRgb, aHex, mezclar, conAlfa, aHsl, deHsl, aclarar, oscurecer, paletaNocturna, esquema, esHex, luminancia, contraste, colorCalma } from "../comun/color.js";

const HEX = /^#[0-9a-f]{6}$/;
const brillo = (hex) => { const [r, g, b] = aRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const distanciaMatiz = (a, b) => { const d = Math.abs(aHsl(a)[0] - aHsl(b)[0]) % 360; return d > 180 ? 360 - d : d; };

test("conversiones hex/rgb/hsl son reversibles", () => {
  assert.deepEqual(aRgb("#f0128e"), [240, 18, 142]);
  assert.equal(aHex([240, 18, 142]), "#f0128e");
  for (const c of ["#e9dcc0", "#3b2a1a", "#18e0ff", "#808080"]) {
    const [h, s, l] = aHsl(c);
    assert.equal(deHsl(h, s, l), c);
  }
});

test("mezclar, aclarar, oscurecer y conAlfa", () => {
  assert.equal(mezclar("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mezclar("#102030", "#ffffff", 0), "#102030");
  assert.equal(aclarar("#000000", 1), "#ffffff");
  assert.equal(oscurecer("#ffffff", 1), "#000000");
  assert.equal(conAlfa("#ff0000", 0.5), "rgba(255, 0, 0, 0.5)");
  assert.ok(esHex("#aabbcc") && !esHex("#abc") && !esHex("rojo") && !esHex(5));
});

test("esquema devuelve 5 hex válidos para los 4 tipos y con la base clara y oscura", () => {
  for (const base of ["#f0128e", "#18e0ff", "#e9dcc0", "#101010"])
    for (const tipo of ["complementario", "analogo", "triada", "monocromo"]) {
      const p = esquema(base, tipo);
      assert.equal(p.length, 5);
      assert.ok(p.every((c) => HEX.test(c)), `${base} ${tipo}: ${p}`);
    }
});

test("el fondo es el más oscuro (o el más claro si la base es clara)", () => {
  for (const tipo of ["complementario", "analogo", "triada", "monocromo"]) {
    const o = esquema("#f0128e", tipo);
    assert.ok(o.slice(1).every((c) => brillo(c) > brillo(o[0])), `${tipo} oscuro`);
    const c = esquema("#e9dcc0", tipo);
    assert.ok(c.slice(1).every((x) => brillo(x) < brillo(c[0])), `${tipo} claro`);
  }
});

test("el complementario tiene un color a ~180 grados de la base", () => {
  const base = "#f0128e", p = esquema(base, "complementario");
  assert.ok(p.some((c) => Math.abs(distanciaMatiz(base, c) - 180) < 6), p.join());
  const triada = esquema(base, "triada");
  assert.ok(triada.some((c) => Math.abs(distanciaMatiz(base, c) - 120) < 6));
  const mono = esquema(base, "monocromo");
  assert.ok(mono.every((c) => distanciaMatiz(base, c) < 6));
});

test("luminancia y contraste dan los valores WCAG conocidos", () => {
  assert.equal(luminancia("#000000"), 0);
  assert.ok(Math.abs(luminancia("#ffffff") - 1) < 1e-9);
  assert.ok(Math.abs(contraste("#ffffff", "#000000") - 21) < 1e-9);
  assert.equal(contraste("#777777", "#ffffff").toFixed(2), "4.48");
  assert.equal(contraste("#767676", "#ffffff").toFixed(2), "4.54");
  assert.equal(contraste("#0000ff", "#ffffff").toFixed(2), "8.59");
  assert.equal(contraste("#ff0000", "#ffffff").toFixed(2), "4.00");
  assert.equal(contraste("#abcdef", "#abcdef"), 1);
  assert.equal(contraste("#ffffff", "#2f6e93"), contraste("#2f6e93", "#ffffff"));
});

test("colorCalma siempre llega al mínimo contra blanco y no toca lo que ya llega", () => {
  const colores = ["#ffffff", "#ffff00", "#e9dcc0", "#9cc68a", "#18e0ff", "#f0128e", "#cdbe9f", "#808080", "#ebdcb0", "#000000"];
  for (const c of colores)
    for (const minimo of [3, 3.2, 4.5, 7]) {
      const k = colorCalma(c, minimo);
      assert.ok(HEX.test(k), k);
      assert.ok(contraste(k, "#ffffff") >= minimo, `${c} → ${k} (${minimo})`);
    }
  assert.equal(colorCalma("#2F6E93"), "#2f6e93");
  assert.ok(Math.abs(aHsl(colorCalma("#9cc68a"))[0] - aHsl("#9cc68a")[0]) < 4, "conserva el matiz");
  assert.ok(contraste(colorCalma("#9cc68a"), "#ffffff") < 3.6, "oscurece lo justo");
  assert.equal(colorCalma("rojo"), "#000000");
  assert.equal(colorCalma("#ffffff", 99), "#000000");
});

test("paletaNocturna es más oscura en cada color", () => {
  const dia = ["#e9dcc0", "#c9b48a", "#3b2a1a", "#8c2f1b", "#56704a"];
  const noche = paletaNocturna(dia);
  assert.equal(noche.length, 5);
  dia.forEach((c, i) => { assert.ok(HEX.test(noche[i])); assert.ok(brillo(noche[i]) < brillo(c)); });
});
