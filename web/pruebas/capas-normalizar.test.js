// normalizar.js del motor _capas: las reglas de F5 contra el esquema real.
import test from "node:test";
import assert from "node:assert/strict";
import esquema from "../comun/esquema-capas.json" with { type: "json" };
import { normalizarCapas, capasPorDefecto, capaPorDefecto, valorProp, IMAGEN } from "../fondos/_capas/normalizar.js";

const doc = (capas) => ({ formato: "wildwall-capas", v: 1, capas });

test("rechaza formato distinto, capas que no son lista y más de maxCapas", () => {
  assert.equal(normalizarCapas(null, esquema), null);
  assert.equal(normalizarCapas([], esquema), null);
  assert.equal(normalizarCapas({ formato: "otro", v: 1, capas: [] }, esquema), null);
  assert.equal(normalizarCapas({ formato: "wildwall-capas", capas: {} }, esquema), null);
  const muchas = Array.from({ length: esquema.maxCapas + 1 }, () => ({ tipo: "decoraciones" }));
  assert.equal(normalizarCapas(doc(muchas), esquema), null);
  const diezMil = Array.from({ length: 10000 }, () => ({ tipo: "terreno" }));
  assert.equal(normalizarCapas(doc(diezMil), esquema), null);
});

test("descarta tipos desconocidos y lo que no es objeto", () => {
  const r = normalizarCapas(doc([{ tipo: "script" }, "texto", 3, null, [], { tipo: "__proto__" }, { tipo: "toString" }, { tipo: "terreno" }]), esquema);
  assert.deepEqual(r.capas.map((c) => c.tipo), ["terreno"]);
});

test("descarta las capas de más de un tipo (respeta el máximo de cada uno)", () => {
  const capas = [
    ...Array.from({ length: 3 }, () => ({ tipo: "fondo" })),
    ...Array.from({ length: 6 }, () => ({ tipo: "terreno" })),
    ...Array.from({ length: 2 }, () => ({ tipo: "reacciones" })),
  ];
  const r = normalizarCapas(doc(capas), esquema);
  const cuenta = (t) => r.capas.filter((c) => c.tipo === t).length;
  assert.equal(cuenta("fondo"), 1);
  assert.equal(cuenta("terreno"), 4);
  assert.equal(cuenta("reacciones"), 1);
});

test("descarta props desconocidas y completa las que faltan con el defecto", () => {
  const r = normalizarCapas(doc([{ tipo: "borde", onload: "alert(1)", html: "<script>" }]), esquema);
  const c = r.capas[0];
  assert.equal("onload" in c, false);
  assert.equal("html" in c, false);
  assert.deepEqual(c, capaPorDefecto(esquema, "borde"));
  assert.equal(c.visible, true);
});

test("acota números fuera de rango y redondea enteros", () => {
  const r = normalizarCapas(doc([
    { tipo: "terreno", radio: -5, irregularidad: 7, opacidad: 1e308 },
    { tipo: "borde", anillos: 3.7, terreno: 99, ancho: -1 },
    { tipo: "particulas", cantidad: 1e9, velocidad: -3 },
  ]), esquema);
  const [t, b, p] = r.capas;
  assert.equal(t.radio, 0);
  assert.equal(t.irregularidad, 1);
  assert.equal(t.opacidad, 1);
  assert.equal(b.anillos, 4);
  assert.equal(b.terreno, 3);
  assert.equal(b.ancho, 0.5);
  assert.equal(p.cantidad, 400);
  assert.equal(p.velocidad, 0);
});

test("tipo JSON equivocado → valor por defecto", () => {
  const r = normalizarCapas(doc([
    { tipo: "terreno", radio: "300", irregularidad: null, color: "2", alrededor: 1 },
    { tipo: "borde", animado: "true", velocidad: NaN, opacidad: Infinity, visible: 0 },
  ]), esquema);
  const [t, b] = r.capas;
  const dt = esquema.tipos.terreno.props, db = esquema.tipos.borde.props;
  assert.equal(t.radio, dt.radio.defecto);
  assert.equal(t.irregularidad, dt.irregularidad.defecto);
  assert.equal(t.color, dt.color.defecto);
  assert.equal(t.alrededor, dt.alrededor.defecto);
  assert.equal(b.animado, db.animado.defecto);
  assert.equal(b.velocidad, db.velocidad.defecto);
  assert.equal(b.opacidad, db.opacidad.defecto);
  assert.equal(b.visible, true);
});

test("colores: índices de 0 a 4", () => {
  const r = normalizarCapas(doc([{ tipo: "terreno", color: 9 }, { tipo: "terreno", color: -2 }, { tipo: "terreno", color: 2.4 }]), esquema);
  assert.deepEqual(r.capas.map((c) => c.color), [4, 0, 2]);
});

test("opciones que no están → defecto", () => {
  const r = normalizarCapas(doc([{ tipo: "fondo", estilo: "<img src=x onerror=alert(1)>" }, { tipo: "decoraciones", forma: "estrellas", donde: "cielo" }]), esquema);
  assert.equal(r.capas[0].estilo, esquema.tipos.fondo.props.estilo.defecto);
  assert.equal(r.capas[1].forma, "estrellas");
  assert.equal(r.capas[1].donde, esquema.tipos.decoraciones.props.donde.defecto);
});

test("imágenes: solo img/<a-z0-9->.(png|webp|jpg) y, si se sabe, que existan", () => {
  const malas = ["../secreto.png", "img/../x.png", "/img/a.png", "img/A.png", "img/a.gif", "img/a.png.js", "C:/a.png",
    "https://x.example/a.png", "img/" + "a".repeat(41) + ".png", "img/a b.png", "img\\a.png", "img/.png", 5, null];
  for (const m of malas) {
    const r = normalizarCapas(doc([{ tipo: "fondo", estilo: "imagen", imagen: m }]), esquema);
    assert.equal(r.capas[0].imagen, null, String(m));
  }
  assert.ok(IMAGEN.test("img/fondo-1.webp"));
  const ok = normalizarCapas(doc([{ tipo: "particulas", imagen: "img/hoja.png" }]), esquema);
  assert.equal(ok.capas[0].imagen, "img/hoja.png");
  const existentes = new Set(["img/hoja.png"]);
  const r = normalizarCapas(doc([{ tipo: "particulas", imagen: "img/hoja.png" }, { tipo: "particulas", imagen: "img/otra.png" }]), esquema, { imagenes: existentes });
  assert.deepEqual(r.capas.map((c) => c.imagen), ["img/hoja.png", null]);
});

test("las capas por defecto son las de F5 y se normalizan igual", () => {
  const def = capasPorDefecto(esquema);
  assert.deepEqual(def.capas.map((c) => c.tipo), ["fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones"]);
  const [fondo, terreno, borde, deco, part, reac] = def.capas;
  assert.equal(fondo.estilo, "papel");
  assert.equal(terreno.alrededor, "ambos");
  assert.equal(terreno.radio, 40);
  assert.equal(borde.estilo, "costa");
  assert.equal(borde.anillos, 3);
  assert.equal(deco.forma, "olas");
  assert.equal(deco.donde, "agua");
  assert.equal(part.forma, "puntos");
  assert.equal(part.cantidad, 60);
  assert.deepEqual([reac.puntero, reac.clic, reac.sonido], ["onda", "onda", "pulso"]);
  assert.deepEqual(normalizarCapas(def, esquema), def);
});

test("cada prop por defecto del esquema queda tal cual (los defectos están en rango)", () => {
  for (const [tipo, def] of Object.entries(esquema.tipos))
    for (const [clave, d] of Object.entries(def.props)) assert.deepEqual(valorProp(d, d.defecto), d.defecto, `${tipo}.${clave}`);
});

test("no muta la entrada", () => {
  const entrada = doc([{ tipo: "terreno", radio: -5, raro: 1 }]);
  const copia = JSON.parse(JSON.stringify(entrada));
  normalizarCapas(entrada, esquema);
  assert.deepEqual(entrada, copia);
});

test("la capa borde v3: movimiento y estiloMovimiento con sus defectos y rangos", () => {
  const def = capaPorDefecto(esquema, "borde");
  assert.equal(def.movimiento, 35);
  assert.equal(def.estiloMovimiento, "olas");
  // un capas.json viejo, sin las props nuevas, toma los defectos
  assert.equal(normalizarCapas(doc([{ tipo: "borde", estilo: "halo" }]), esquema).capas[0].movimiento, 35);
  const r = (c) => normalizarCapas(doc([{ tipo: "borde", ...c }]), esquema).capas[0];
  assert.equal(r({ movimiento: -5 }).movimiento, 0);
  assert.equal(r({ movimiento: 1e9 }).movimiento, 100);
  assert.equal(r({ movimiento: "x" }).movimiento, 35);
  assert.equal(r({ movimiento: NaN }).movimiento, 35);
  assert.equal(r({ estiloMovimiento: "<script>" }).estiloMovimiento, "olas");
  for (const o of ["olas", "luz", "ondulado", "escalones"]) assert.equal(r({ estiloMovimiento: o }).estiloMovimiento, o);
});
