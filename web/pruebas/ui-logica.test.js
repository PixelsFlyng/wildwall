import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  capaNueva, capasPorDefecto, agregarCapa, quitarCapa, moverCapa, alternarVisible, motivoNoAgregar, crearHistorial,
  mezclarConfig, semillaValida, nombreValido, nombreFondo, horaATexto,
  rectAFisico, puntoAFisico, acotarRect, iconosDePrueba, ventanaDePrueba,
  mensajeIniciar, mensajeDelFondo, mensajeHora, mensajeSonido, mensajeRects, mensajePuntero, mensajeClic, mensajeConfig, nivelDePrueba,
  mensajeVentanas, mensajeIdioma, textoEstado, puntoEstado, rendimientoValido, vistaCaptura, infoDeEstado,
} from "../ui/logica.js";
import { crearTraductor, TEXTOS } from "../ui/i18n.js";
import { crearPuente } from "../ui/puente.js";
import { hexAHsv, hsvAHex } from "../ui/editor/circulo.js";

const esquema = JSON.parse(readFileSync(new URL("../comun/esquema-capas.json", import.meta.url), "utf8"));

// ---------- capas ----------
test("las capas por defecto son las de F5", () => {
  const c = capasPorDefecto(esquema);
  assert.deepEqual(c.map((x) => x.tipo), ["fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones"]);
  assert.equal(c[0].estilo, "papel");
  assert.equal(c[1].radio, 40);
  assert.equal(c[2].estilo, "costa");
  assert.equal(c[2].anillos, 3);
  assert.equal(c[3].forma, "olas");
  assert.equal(c[4].cantidad, 60);
  assert.equal(c[5].puntero, "onda");
  assert.ok(c.every((x) => x.visible === true));
});

test("agregar respeta el máximo de cada tipo y el general", () => {
  let capas = [];
  for (let i = 0; i < 4; i++) capas = agregarCapa(capas, "terreno", esquema).capas;
  assert.equal(capas.length, 4);
  assert.equal(agregarCapa(capas, "terreno", esquema).error, "tipo"); // máx. 4 terrenos
  assert.equal(motivoNoAgregar(capas, "reacciones", esquema), null);
  const llena = Array.from({ length: esquema.maxCapas }, () => capaNueva(esquema, "decoraciones"));
  assert.equal(agregarCapa(llena, "borde", esquema).error, "tope");
  assert.equal(agregarCapa([], "inexistente", esquema).error, "tipo");
});

test("el fondo se agrega primero y el resto al final; solo hay un fondo", () => {
  let r = agregarCapa([capaNueva(esquema, "terreno")], "fondo", esquema);
  assert.deepEqual(r.capas.map((c) => c.tipo), ["fondo", "terreno"]);
  assert.equal(r.indice, 0);
  assert.equal(agregarCapa(r.capas, "fondo", esquema).error, "tipo");
  r = agregarCapa(r.capas, "borde", esquema);
  assert.equal(r.indice, 2);
});

test("subir, bajar y quitar", () => {
  const base = ["fondo", "terreno", "borde"].map((t) => capaNueva(esquema, t));
  let r = moverCapa(base, 2, -1);
  assert.deepEqual(r.capas.map((c) => c.tipo), ["fondo", "borde", "terreno"]);
  assert.equal(r.indice, 1);
  assert.equal(moverCapa(base, 0, -1).capas, base); // en el borde no hace nada
  assert.equal(moverCapa(base, 2, 1).capas, base);
  r = quitarCapa(base, 2);
  assert.equal(r.capas.length, 2);
  assert.equal(r.indice, 1);
  assert.equal(base.length, 3); // no muta
  assert.equal(quitarCapa(base, 9).capas, base);
  assert.equal(quitarCapa([capaNueva(esquema, "fondo")], 0).indice, -1);
});

test("ocultar una capa no toca las demás", () => {
  const base = ["fondo", "terreno"].map((t) => capaNueva(esquema, t));
  const r = alternarVisible(base, 1);
  assert.equal(r[1].visible, false);
  assert.equal(r[0].visible, true);
  assert.equal(base[1].visible, true);
});

test("el historial deshace y rehace, y un nuevo cambio borra el rehacer", () => {
  const h = crearHistorial([1]);
  assert.equal(h.confirmar([1]), false);
  h.confirmar([1, 2]); h.confirmar([1, 2, 3]);
  assert.deepEqual(h.deshacer(), [1, 2]);
  assert.deepEqual(h.deshacer(), [1]);
  assert.equal(h.deshacer(), null);
  assert.deepEqual(h.rehacer(), [1, 2]);
  h.confirmar([9]);
  assert.equal(h.puedeRehacer, false);
  h.reiniciar([5]);
  assert.equal(h.puedeDeshacer, false);
});

// ---------- config y textos ----------
test("mezclarConfig combina valores y reacciones y reemplaza lo demás", () => {
  const base = { semilla: 1, paleta: ["a"], valores: { x: 1, y: 2 }, reacciones: { puntero: true, clic: false } };
  const r = mezclarConfig(base, { valores: { y: 5 }, reacciones: { clic: true }, semilla: 7 });
  assert.deepEqual(r.valores, { x: 1, y: 5 });
  assert.deepEqual(r.reacciones, { puntero: true, clic: true });
  assert.equal(r.semilla, 7);
  assert.equal(base.valores.y, 2);
});

test("semilla, nombre y hora validan", () => {
  assert.equal(semillaValida("81723"), 81723);
  for (const m of [-1, 1.5, "x", 2147483648, NaN, ""]) assert.equal(semillaValida(m), null, String(m));
  assert.equal(semillaValida(0), 0);
  assert.equal(nombreValido("  Mi fondo \n"), "Mi fondo");
  assert.equal(nombreValido("x".repeat(41)), null);
  assert.equal(nombreValido("   "), null);
  assert.equal(nombreValido("<img src=x onerror=alert(1)>"), "<img src=x onerror=alert(1)>"); // se acepta: se muestra siempre como texto
  assert.equal(horaATexto(75), "01:15");
  assert.equal(horaATexto(99999), "23:59");
  assert.equal(nombreFondo({ id: "a", manifiesto: { nombre: { es: "Hola", en: "Hi" } } }, "en"), "Hi");
  assert.equal(nombreFondo({ id: "a", manifiesto: { nombre: { es: "Hola" } } }, "en"), "Hola");
  assert.equal(nombreFondo({ id: "a" }, "es"), "a");
});

// ---------- coordenadas y mensajes de la vista previa ----------
test("de px CSS de la escena a px físicos del monitor", () => {
  assert.deepEqual(rectAFisico({ x: 10, y: 20, w: 76, h: 88 }, 1.25), { x: 13, y: 25, w: 95, h: 110 });
  assert.deepEqual(rectAFisico({ x: 1, y: 1, w: 2, h: 2 }, 1), { x: 1, y: 1, w: 2, h: 2 });
});

test("el mouse sobre la escena escalada cae en el px físico correcto", () => {
  // Escena de 1536 px CSS (monitor de 1920 a 1.25) mostrada a 384 px de ancho (k = 0.25), esquina en (100, 50).
  const rect = { left: 100, top: 50, width: 384 };
  assert.deepEqual(puntoAFisico(100, 50, rect, 1536, 1.25), { x: 0, y: 0 });
  assert.deepEqual(puntoAFisico(484, 50, rect, 1536, 1.25), { x: 1920, y: 0 });
  assert.deepEqual(puntoAFisico(292, 150, rect, 1536, 1.25), { x: 960, y: 500 });
  assert.deepEqual(puntoAFisico(1, 1, { left: 0, top: 0, width: 0 }, 1536, 1.25), { x: 0, y: 0 });
});

test("acotarRect mantiene el rect dentro de la escena", () => {
  assert.deepEqual(acotarRect({ x: -5, y: 900, w: 100, h: 100 }, 800, 600), { x: 0, y: 500, w: 100, h: 100 });
  assert.deepEqual(acotarRect({ x: 0, y: 0, w: 5000, h: 5000 }, 800, 600), { x: 0, y: 0, w: 800, h: 600 });
  assert.equal(acotarRect({ x: 0, y: 0, w: 10, h: 10 }, 800, 600, 200, 120).w, 200);
});

test("íconos y ventana de prueba caben en una pantalla chica", () => {
  const ic = iconosDePrueba(8);
  assert.equal(ic.length, 8);
  const v = ventanaDePrueba(1536, 864);
  assert.equal(v.w, 520); assert.equal(v.h, 340);
  assert.ok(v.x + v.w <= 1536 && v.y + v.h <= 864);
});

test("el mensaje iniciar tiene la forma de F2", () => {
  const cfg = { semilla: 1, paleta: ["#000000", "#111111", "#222222", "#333333", "#444444"], valores: {}, reacciones: { puntero: true, clic: true, hora: true, sonido: false } };
  const m = mensajeIniciar({ idioma: "es", pantalla: { ancho: 1920, alto: 1080, escala: 1.25 }, config: cfg, hora: 600, iconos: [{ x: 1, y: 2, w: 3, h: 4 }], ventanas: [] });
  assert.equal(m.tipo, "iniciar"); assert.equal(m.v, 2); assert.equal(m.modo, "vista-previa");
  assert.equal(m.fpsMax, 30); assert.equal(m.calidad, 0.5); assert.equal(m.paletaNoche, null);
  assert.equal("capas" in m, false); assert.equal("recursos" in m, false);
  const c = mensajeIniciar({ idioma: "en", pantalla: {}, config: cfg, hora: 0, iconos: [], ventanas: [], capas: { formato: "wildwall-capas", v: 1, capas: [] }, recursos: "../u-aabbccdd/" });
  assert.equal(c.recursos, "../u-aabbccdd/"); assert.ok(c.capas);
});

test("los demás mensajes salen acotados", () => {
  assert.deepEqual(mensajeHora(5000), { tipo: "hora", minutos: 1439 });
  assert.deepEqual(mensajeHora(-3), { tipo: "hora", minutos: 0 });
  assert.equal(mensajeSonido(7).nivel, 1);
  assert.equal(mensajeSonido(-1).nivel, 0);
  assert.deepEqual(mensajeRects("iconos", []), { tipo: "iconos", rects: [] });
  assert.deepEqual(mensajePuntero(1, 2, 1), { tipo: "puntero", x: 1, y: 2, dentro: true });
  assert.deepEqual(mensajeClic(3, 4), { tipo: "clic", x: 3, y: 4 });
  assert.equal(mensajeConfig({}).tipo, "config");
  for (let ms = 0; ms < 5000; ms += 37) { const n = nivelDePrueba(ms); assert.ok(n >= 0 && n <= 1); }
});

test("del fondo solo se aceptan hola, listo y error", () => {
  assert.deepEqual(mensajeDelFondo({ tipo: "hola", extra: 1 }), { tipo: "hola" });
  assert.deepEqual(mensajeDelFondo({ tipo: "listo" }), { tipo: "listo" });
  assert.equal(mensajeDelFondo({ tipo: "error", texto: "x".repeat(500) }).texto.length, 200);
  assert.equal(mensajeDelFondo({ tipo: "error", texto: 5 }).texto, "");
  for (const malo of [null, 3, "hola", [], { tipo: "navegar", url: "http://x" }, { tipo: "iniciar" }, {}]) assert.equal(mensajeDelFondo(malo), null);
});

// ---------- color ----------
test("hexAHsv y hsvAHex se corresponden", () => {
  for (const hex of ["#f0128e", "#18e0ff", "#808080", "#000000", "#ffffff", "#336699"]) {
    const vuelta = hsvAHex(hexAHsv(hex));
    const d = (a, b) => Math.abs(parseInt(a, 16) - parseInt(b, 16));
    for (const i of [1, 3, 5]) assert.ok(d(hex.slice(i, i + 2), vuelta.slice(i, i + 2)) <= 2, `${hex} → ${vuelta}`);
  }
});

// ---------- puente ----------
function transporteFalso() {
  const enviados = []; let fn = () => {};
  return { enviados, t: { enviar: (m) => enviados.push(m), alRecibir: (f) => { fn = f; } }, recibir: (m) => fn(m) };
}

test("el puente resuelve por id y rechaza con el código de error", async () => {
  const f = transporteFalso();
  const p = crearPuente(f.t);
  const a = p.llamar("estado");
  const b = p.llamar("fondo.borrar", { fondo: "x" });
  assert.deepEqual(f.enviados.map((m) => m.id), [1, 2]);
  assert.equal(f.enviados[1].accion, "fondo.borrar");
  f.recibir({ id: 2, ok: false, error: "fondo.noEditable" });
  f.recibir({ id: 1, ok: true, datos: { idioma: "es" } });
  assert.deepEqual(await a, { idioma: "es" });
  await assert.rejects(b, (e) => e.codigo === "fondo.noEditable");
  assert.equal(p.pendientes, 0);
});

test("el puente descarta respuestas con id desconocido o mal formadas", async () => {
  const f = transporteFalso();
  const p = crearPuente(f.t);
  const a = p.llamar("estado");
  for (const raro of [{ id: 99, ok: true, datos: 1 }, { id: "1", ok: true }, null, 5, "x", { ok: true }, { id: 1.5, ok: true }]) f.recibir(raro);
  assert.equal(p.pendientes, 1);
  f.recibir({ id: 1, ok: true, datos: "bien" });
  assert.equal(await a, "bien");
  f.recibir({ id: 1, ok: true, datos: "otra vez" }); // ya resuelto: se ignora
  assert.equal(p.pendientes, 0);
});

test("el puente reparte los eventos de estado", () => {
  const f = transporteFalso();
  const p = crearPuente(f.t);
  const vistos = [];
  const baja = p.alEstado((e) => vistos.push(e));
  f.recibir({ evento: "estado", datos: { n: 1 } });
  baja();
  f.recibir({ evento: "estado", datos: { n: 2 } });
  assert.deepEqual(vistos, [{ n: 1 }]);
});

// ---------- v2: barra lateral (C27) ----------
test("textoEstado: los 6 casos", () => {
  const t = crearTraductor("es", TEXTOS);
  assert.equal(textoEstado({ fps: 24, enAhorro: false, pausado: false }, t), "Corriendo · 24 fps");
  assert.equal(textoEstado({ fps: null, enAhorro: false, pausado: false }, t), "Corriendo");
  assert.equal(textoEstado({ fps: 20, enAhorro: true, pausado: false }, t), "Modo ahorro · 20 fps");
  assert.equal(textoEstado({ fps: null, enAhorro: true, pausado: false }, t), "Modo ahorro");
  assert.equal(textoEstado({ fps: 24, enAhorro: false, pausado: true }, t), "En pausa");
  assert.equal(textoEstado({ fps: 0, enAhorro: true, pausado: true }, t), "En pausa");
  const en = crearTraductor("en", TEXTOS);
  assert.equal(textoEstado({ fps: 20, enAhorro: true, pausado: false }, en), "Battery saver · 20 fps");
  // fps raros: no se muestran
  for (const fps of [0, -3, 2.5, 99999, "24", NaN, undefined]) assert.equal(textoEstado({ fps, enAhorro: false, pausado: false }, t), "Corriendo");
  assert.equal(textoEstado(undefined, t), "Corriendo");
});

test("infoDeEstado: la pausa del sistema llega por el Estado (R1)", () => {
  const t = crearTraductor("es", TEXTOS);
  const corriendo = { fps: 24, enAhorro: false, pausado: false };
  // Maximizada al abrir los ajustes: el Estado trae pausado aunque no haya pausa manual.
  const i1 = infoDeEstado(corriendo, { pausaManual: false, pausado: true, enAhorro: false, fps: 0 }, false);
  assert.equal(textoEstado(i1, t), "En pausa");
  // Pausa y reanuda con el escritorio tapado: sigue en pausa.
  const i2 = infoDeEstado(i1, { pausaManual: true, pausado: true, enAhorro: false, fps: 0 }, false);
  const i3 = infoDeEstado(i2, { pausaManual: false, pausado: true, enAhorro: false, fps: 0 }, true);
  assert.equal(i3.pausado, true);
  // Se destapa: corriendo.
  assert.equal(infoDeEstado(i3, { pausaManual: false, pausado: false, enAhorro: false, fps: 24 }, false).pausado, false);
  // Host sin el campo: sigue a la pausa manual cuando cambia, y no toca la pausa real si no cambió.
  assert.equal(infoDeEstado(corriendo, { pausaManual: true }, false).pausado, true);
  assert.equal(infoDeEstado({ ...corriendo, pausado: true }, { pausaManual: false }, false).pausado, true);
  assert.equal(infoDeEstado(corriendo, { pausado: "si" }, false).pausado, false);
});

test("puntoEstado: pausa, ahorro u ok", () => {
  assert.equal(puntoEstado({ pausado: true, enAhorro: true }), "pausa");
  assert.equal(puntoEstado({ pausado: false, enAhorro: true }), "ahorro");
  assert.equal(puntoEstado({ pausado: false, enAhorro: false }), "ok");
});

test("rendimientoValido acepta solo la forma de V4", () => {
  assert.deepEqual(rendimientoValido({ fps: 24, enAhorro: false, pausado: false, extra: 1 }), { fps: 24, enAhorro: false, pausado: false });
  assert.deepEqual(rendimientoValido({ fps: null, enAhorro: true, pausado: true }), { fps: null, enAhorro: true, pausado: true });
  for (const malo of [null, [], "x", { fps: "24", enAhorro: false, pausado: false }, { fps: -1, enAhorro: false, pausado: false }, { fps: 24, enAhorro: 1, pausado: false }, { fps: 24.5, enAhorro: false, pausado: false }, { fps: 24, enAhorro: false }])
    assert.equal(rendimientoValido(malo), null);
});

// ---------- v2: miniaturas (C25) ----------
test("vistaCaptura: enteros de 200 a 10000, si no null", () => {
  assert.deepEqual(vistaCaptura(1000, 650), { ancho: 1000, alto: 650 });
  assert.deepEqual(vistaCaptura(820.4, 559.6), { ancho: 820, alto: 560 });
  assert.deepEqual(vistaCaptura(200, 10000), { ancho: 200, alto: 10000 });
  for (const [a, h] of [[199, 600], [800, 10001], [NaN, 600], [800, undefined], ["x", 600], [-800, 600], [Infinity, 600]]) assert.equal(vistaCaptura(a, h), null);
});

// ---------- v2: protocolo de la vista previa (V1) ----------
test("iniciar va con v:2; ventanas lleva arrastrando; idioma solo es/en", () => {
  const m = mensajeIniciar({ idioma: "es", pantalla: { ancho: 1920, alto: 1080, escala: 1 }, config: {}, hora: 0, iconos: [], ventanas: [] });
  assert.equal(m.v, 2);
  const r = [{ x: 1, y: 2, w: 3, h: 4 }];
  assert.deepEqual(mensajeVentanas(r, true), { tipo: "ventanas", rects: r, arrastrando: true });
  assert.equal(mensajeVentanas(r).arrastrando, false);
  assert.equal(mensajeVentanas(r, "si").arrastrando, false);
  assert.deepEqual(mensajeIdioma("en"), { tipo: "idioma", idioma: "en" });
  for (const malo of ["fr", "<script>", null, 1]) assert.equal(mensajeIdioma(malo), null);
});

test("el puente reparte el evento rendimiento y descarta eventos desconocidos", () => {
  let oyente;
  const p = crearPuente({ enviar() {}, alRecibir(fn) { oyente = fn; } });
  const vistos = [];
  const dejar = p.alEvento("rendimiento", (d) => vistos.push(d));
  p.alEvento("inventado", () => vistos.push("no"));
  oyente({ evento: "rendimiento", datos: { fps: 24 } });
  oyente({ evento: "inventado", datos: {} });
  dejar();
  oyente({ evento: "rendimiento", datos: { fps: 20 } });
  assert.deepEqual(vistos, [{ fps: 24 }]);
});
