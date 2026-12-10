import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const esquema = JSON.parse(readFileSync(new URL("../comun/esquema-capas.json", import.meta.url), "utf8"));

test("el esquema trae los 6 tipos con sus máximos", () => {
  assert.equal(esquema.formato, "wildwall-esquema-capas");
  assert.equal(esquema.maxCapas, 24);
  assert.equal(esquema.maxImagenes, 12);
  const max = Object.fromEntries(Object.entries(esquema.tipos).map(([k, v]) => [k, v.max]));
  assert.deepEqual(max, { fondo: 1, terreno: 4, borde: 6, decoraciones: 8, particulas: 4, reacciones: 1 });
  assert.equal(esquema.comunes.visible.defecto, true);
});

test("cada prop tiene tipo conocido y su defecto cae dentro del rango", () => {
  for (const [tipo, def] of Object.entries(esquema.tipos))
    for (const [clave, p] of Object.entries(def.props)) {
      const id = `${tipo}.${clave}`;
      switch (p.t) {
        case "numero": case "entero":
          assert.ok(p.min < p.max && p.paso > 0, id);
          assert.ok(p.defecto >= p.min && p.defecto <= p.max, id);
          if (p.t === "entero") assert.ok(Number.isInteger(p.defecto), id);
          break;
        case "opcion": assert.ok(p.opciones.includes(p.defecto), id); break;
        case "color": assert.ok(Number.isInteger(p.defecto) && p.defecto >= 0 && p.defecto <= 4, id); break;
        case "bool": assert.equal(typeof p.defecto, "boolean", id); break;
        case "imagen": assert.equal(p.defecto, null, id); break;
        default: assert.fail(`${id}: tipo ${p.t}`);
      }
    }
});

test("defectos clave del PLAN (F5)", () => {
  const d = (t, c) => esquema.tipos[t].props[c].defecto;
  assert.equal(d("fondo", "estilo"), "papel");
  assert.equal(d("terreno", "radio"), 40);
  assert.equal(d("borde", "anillos"), 3);
  assert.equal(d("borde", "terreno"), 0);
  assert.equal(d("decoraciones", "forma"), "olas");
  assert.equal(d("particulas", "cantidad"), 60);
  assert.equal(d("particulas", "direccion"), 270);
  assert.equal(d("reacciones", "sonido"), "pulso");
  assert.equal(Object.keys(esquema.tipos.reacciones.props).length, 5);
});
