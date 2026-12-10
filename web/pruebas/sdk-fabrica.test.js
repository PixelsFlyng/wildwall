// Esqueleto de los fondos de fábrica (W2): valores, alfas por etapa y decoraciones que salen por zonas.
import test from "node:test";
import assert from "node:assert/strict";
import { leerValores, alfaLiviana, alfaBorde, marcarSalida } from "../fondos/_sdk/fabrica.js";

const CONTROLES = [
  { clave: "isla", min: 100, max: 200, paso: 5, defecto: 120 },
  { clave: "borde", min: 0, max: 100, paso: 5, defecto: 35 },
  { clave: "puntitos", min: 0, max: 100, paso: 1, defecto: 50 },
];

test("leerValores: defectos del manifiesto, acotados al control, y lo que no es número no entra", () => {
  assert.deepEqual(leerValores(CONTROLES, undefined), { isla: 120, borde: 35, puntitos: 50 });
  assert.deepEqual(leerValores(CONTROLES, { isla: 90, borde: 250, puntitos: 7 }), { isla: 100, borde: 100, puntitos: 7 });
  assert.deepEqual(leerValores(CONTROLES, { isla: "150", borde: NaN, puntitos: Infinity, otro: 3 }), { isla: 120, borde: 35, puntitos: 50 });
  assert.deepEqual(leerValores([], { isla: 150 }), {});
});

test("alfaLiviana: entra en salir, queda en crecer, se va en volver y fuera de una tanda es 0", () => {
  assert.equal(alfaLiviana({ etapa: "salir", suave: 0.3 }, true), 0.3);
  assert.equal(alfaLiviana({ etapa: "crecer", suave: 0.1 }, true), 1);
  assert.equal(alfaLiviana({ etapa: "volver", k: 0 }, true), 1);
  assert.equal(alfaLiviana({ etapa: "volver", k: 1 }, true), 0);
  const medio = alfaLiviana({ etapa: "volver", k: 0.5 }, true);
  assert.ok(Math.abs(medio - 0.5) < 1e-9);
  assert.equal(alfaLiviana({ etapa: "quieto" }, true), 0);
  assert.equal(alfaLiviana({ etapa: "crecer" }, false), 0);
  // volver no baja de golpe: pasos chicos a 30 fps
  let previo = 1;
  for (let k = 0; k <= 1.0001; k += 1 / 14) { const a = alfaLiviana({ etapa: "volver", k: Math.min(1, k) }, true); assert.ok(previo - a <= 0.12); previo = a; }
});

test("alfaBorde: se apaga en salir, no está en crecer y vuelve en volver; quieto o fundido, 1", () => {
  assert.equal(alfaBorde({ etapa: "salir", suave: 0.25 }), 0.75);
  assert.equal(alfaBorde({ etapa: "crecer", suave: 0.5 }), 0);
  assert.equal(alfaBorde({ etapa: "volver", suave: 0.4 }), 0.4);
  assert.equal(alfaBorde({ etapa: "quieto" }), 1);
  assert.equal(alfaBorde({ etapa: "fundido", suave: 0.2 }), 1);
});

test("marcarSalida: las que tocan una zona pasan a sale y sus cajas se suman a las zonas", () => {
  const zonas = [{ x: 100, y: 100, w: 100, h: 100 }];
  const deco = [
    { x: 150, y: 150, rad: 4, estado: "fija" },  // adentro
    { x: 98, y: 150, rad: 4, estado: "fija" },   // asoma
    { x: 300, y: 300, rad: 4, estado: "fija" },  // lejos
    { x: 95, y: 150, rad: 4, estado: "fija" },   // justo afuera (toca el borde: no cuenta)
  ];
  const cajas = marcarSalida(deco, zonas);
  assert.deepEqual(deco.map((d) => d.estado), ["sale", "sale", "fija", "fija"]);
  assert.equal(cajas.length, 3);
  assert.deepEqual(cajas[0], zonas[0]);
  assert.deepEqual(cajas[2], { x: 94, y: 146, w: 8, h: 8 });
  assert.notEqual(cajas, zonas, "no cambia la lista de zonas");
  assert.equal(zonas.length, 1);
});
