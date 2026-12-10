// El SDK de punta a punta con un navegador de mentira: protocolo, bucle, geometría agrupada y pausa.
import test from "node:test";
import assert from "node:assert/strict";

const P = ["#e9dcc0", "#c9b48a", "#3b2a1a", "#8c2f1b", "#56704a"];

/** Arma los globales mínimos, con reloj y temporizadores manuales. */
function entorno() {
  const enviados = [], escuchas = {}, temporizadores = new Map();
  let ahora = 1000, id = 0, cuadroPedido = null;
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  const canvas = { style: {}, width: 0, height: 0, getContext: () => ctx };
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const win = { chrome: { webview: { postMessage: (m) => enviados.push(m), addEventListener: (_, f) => (escuchas.message = f) } } };
  win.parent = win;
  def("window", win);
  def("location", { search: "" });
  def("innerWidth", 1000); def("innerHeight", 500); def("devicePixelRatio", 1);
  def("addEventListener", () => {});
  def("document", { hidden: false, addEventListener: () => {}, documentElement: { style: {}, dataset: {} },
    body: { style: {}, appendChild: () => {} }, createElement: () => ({ ...canvas, style: {}, getContext: () => ctx }) });
  Object.defineProperty(globalThis, "performance", { value: { now: () => ahora }, configurable: true });
  def("requestAnimationFrame", (f) => { cuadroPedido = f; return ++id; });
  def("cancelAnimationFrame", () => { cuadroPedido = null; });
  def("setTimeout", (f, ms) => { temporizadores.set(++id, { f, en: ahora + (ms ?? 0) }); return id; });
  def("clearTimeout", (i) => temporizadores.delete(i));
  // document.createElement también arma el canvas principal: lo guardamos para leer su estilo
  const creados = [];
  document.createElement = () => { const c = { style: {}, width: 0, height: 0, getContext: () => ctx }; creados.push(c); return c; };
  return {
    enviados, creados,
    host: (m) => escuchas.message({ data: m }),
    avanzar(ms) {
      const fin = ahora + ms;
      while (true) {
        const prox = [...temporizadores.entries()].sort((a, b) => a[1].en - b[1].en)[0];
        if (!prox || prox[1].en > fin) break;
        ahora = Math.max(ahora, prox[1].en);
        temporizadores.delete(prox[0]);
        prox[1].f();
      }
      ahora = fin;
    },
    cuadro(ms = 34) { ahora += ms; const f = cuadroPedido; cuadroPedido = null; f?.(ahora); },
    hayCuadro: () => cuadroPedido !== null,
  };
}

const iniciar = (extra = {}) => ({
  tipo: "iniciar", v: 1, modo: "escritorio", idioma: "en", pantalla: { ancho: 1000, alto: 500, escala: 1 },
  fpsMax: 30, calidad: 1, hora: 720, iconos: [{ x: 10, y: 10, w: 50, h: 50 }], ventanas: [],
  config: { semilla: 3, paleta: P, valores: { radio: 5 }, reacciones: { puntero: true, clic: true, hora: true, sonido: true } },
  paletaNoche: null, ...extra,
});

async function crear(def) {
  const env = entorno();
  const { crearFondo } = await import(`../fondos/_sdk/wildwall.js?${Math.random()}`);
  const e = crearFondo(def);
  return { env, e };
}

test("manda hola, espera iniciar, dibuja y avisa listo una sola vez", async () => {
  const llamadas = [];
  const { env, e } = await crear({
    iniciar: () => llamadas.push("iniciar"), geometria: () => llamadas.push("geometria"), cuadro: () => llamadas.push("cuadro"),
  });
  assert.deepEqual(env.enviados, [{ tipo: "hola" }]);
  env.host({ tipo: "iconos", rects: [] }); // antes de iniciar se ignora
  env.host(iniciar());
  env.host(iniciar({ idioma: "es" })); // un segundo iniciar se ignora
  assert.equal(e.idioma, "en");
  assert.deepEqual(llamadas, ["iniciar", "geometria"]);
  env.cuadro(); env.cuadro();
  assert.equal(env.enviados.filter((m) => m.tipo === "listo").length, 1);
  assert.equal(llamadas.filter((x) => x === "cuadro").length, 2);
  assert.equal(e.ancho, 1000);
  assert.equal(e.obstaculos.length, 1);
});

const correr = (env, ms) => { for (let t = 0; t < ms; t += 34) env.cuadro(34); };

/** Fondo con etapas que anota geometría, etapas y el campo de cada cuadro. */
function fondoConEtapas(extra = {}) {
  const log = [];
  const def = {
    etapas: true,
    campo: (e) => ({ celda: 10, radio: 4, ruido: { escala: 0.01, amplitud: 6 }, isla: 30 * e.px }),
    geometria: (e) => log.push(["geometria", e.reacomodo.etapa, e.reacomodo.k, e.moviendo]),
    etapa: (e, r) => log.push(["etapa", r.etapa, e.iconos.length, e.campo]),
    cuadro: (e) => log.push(["cuadro", e.reacomodo.etapa, e.campo, e.campo ? e.campo.d[e.campo.cols * 30 + 50] : null]),
    ...extra,
  };
  return { def, log };
}

test("un cambio espera 600 ms y se reacomoda por etapas: salir, crecer, volver y quieto", async () => {
  const { def, log } = fondoConEtapas();
  const { env, e } = await crear(def);
  env.host(iniciar());
  const campoInicial = e.campo;
  log.length = 0;
  env.host({ tipo: "iconos", rects: [{ x: 10, y: 10, w: 50, h: 50 }, { x: 480, y: 280, w: 50, h: 50 }] });
  assert.equal(e.moviendo, true);
  correr(env, 550);
  assert.ok(log.every((x) => x[0] === "cuadro" && x[1] === "quieto"), "nada cambia mientras espera");
  assert.equal(e.iconos.length, 1);
  correr(env, 2400);
  const etapas = log.filter((x) => x[0] === "etapa");
  assert.deepEqual(etapas.map((x) => x[1]), ["salir", "crecer", "volver", "quieto"]);
  assert.equal(etapas[0][2], 2, "los íconos nuevos ya están al empezar salir");
  assert.equal(etapas[0][3], campoInicial, "durante salir el campo es el de antes");
  const geos = log.filter((x) => x[0] === "geometria");
  assert.deepEqual(geos, [["geometria", "volver", 0, false]]);
  const enCrecer = log.filter((x) => x[0] === "cuadro" && x[1] === "crecer").map((x) => x[3]);
  assert.ok(new Set(enCrecer).size > 5, "el campo se interpola cuadro a cuadro en crecer");
  assert.ok(enCrecer.at(-1) < 0 && enCrecer[0] > 0, "la isla nueva crece en (500, 300)");
  assert.equal(e.moviendo, false);
  assert.equal(e.reacomodo.n, 1);
  assert.equal(e.calma.length, 2);
  assert.equal(e.islas.length, 2);
  assert.equal(document.documentElement.dataset.etapa, "quieto");
});

test("un fondo sin etapas recibe el fundido genérico con la geometría nueva al empezar", async () => {
  const log = [];
  const { env, e } = await crear({ geometria: (est) => log.push(["geometria", est.reacomodo.etapa, est.moviendo]), etapa: (_e, r) => log.push(["etapa", r.etapa]), cuadro: () => {} });
  env.host(iniciar());
  log.length = 0;
  env.host({ tipo: "ventanas", rects: [{ x: 300, y: 100, w: 200, h: 150 }] });
  correr(env, 2000);
  assert.deepEqual(log, [["geometria", "fundido", false], ["etapa", "fundido"], ["etapa", "quieto"]]);
  assert.equal(e.ventanas.length, 1);
});

test("arrastrando retiene el reacomodo hasta soltar", async () => {
  const { def, log } = fondoConEtapas();
  const { env } = await crear(def);
  env.host(iniciar());
  log.length = 0;
  for (let i = 0; i < 60; i++) { env.host({ tipo: "ventanas", rects: [{ x: 100 + i * 5, y: 100, w: 200, h: 150 }], arrastrando: true }); env.cuadro(34); }
  correr(env, 1500);
  assert.equal(log.filter((x) => x[0] === "etapa").length, 0);
  env.host({ tipo: "ventanas", rects: [{ x: 400, y: 100, w: 200, h: 150 }], arrastrando: false });
  correr(env, 550);
  assert.equal(log.filter((x) => x[0] === "etapa").length, 0);
  correr(env, 200);
  assert.equal(log.filter((x) => x[0] === "etapa")[0][1], "salir");
});

test("la pausa en medio de un reacomodo salta al final", async () => {
  const { def, log } = fondoConEtapas();
  const { env, e } = await crear(def);
  env.host(iniciar());
  env.host({ tipo: "iconos", rects: [{ x: 600, y: 300, w: 50, h: 50 }] });
  correr(env, 800);
  assert.equal(e.reacomodo.etapa, "salir");
  log.length = 0;
  env.host({ tipo: "pausa", pausado: true });
  assert.deepEqual(log.map((x) => x.slice(0, 3)), [["geometria", "volver", 1], ["etapa", "volver", 1], ["etapa", "quieto", 1]]);
  assert.equal(e.reacomodo.etapa, "quieto");
  assert.equal(document.documentElement.dataset.fps, "0");
});

test("un cambio de semilla en medio salta al final y rearma todo de una", async () => {
  const { def, log } = fondoConEtapas({ config: (_e, c) => log.push(["config", [...c].join()]) });
  const { env, e } = await crear(def);
  env.host(iniciar());
  env.host({ tipo: "iconos", rects: [{ x: 600, y: 300, w: 50, h: 50 }] });
  correr(env, 1200);
  assert.equal(e.reacomodo.etapa, "crecer");
  log.length = 0;
  env.host({ tipo: "config", config: { ...iniciar().config, semilla: 77 } });
  assert.deepEqual(log.map((x) => x.slice(0, 2)), [["geometria", "volver"], ["etapa", "volver"], ["etapa", "quieto"], ["geometria", "quieto"], ["config", "semilla"]]);
});

test("tormenta: 500 mensajes de 500 íconos dan un solo reacomodo", async () => {
  const { def, log } = fondoConEtapas();
  const { env, e } = await crear(def);
  env.host(iniciar());
  log.length = 0;
  for (let k = 0; k < 500; k++) {
    env.host({ tipo: "iconos", rects: Array.from({ length: 500 }, (_, i) => ({ x: (i * 37 + k) % 950, y: (i * 53 + k) % 450, w: 40, h: 40 })) });
    env.host({ tipo: "ventanas", rects: [{ x: k % 700, y: 10, w: 200, h: 100 }], arrastrando: false });
    if (k % 3 === 0) env.cuadro(10);
  }
  assert.equal(log.filter((x) => x[0] === "etapa").length, 0);
  correr(env, 4000);
  assert.equal(e.reacomodo.n, 1);
  assert.equal(log.filter((x) => x[0] === "geometria").length, 1);
  assert.equal(e.reacomodo.zonas.length <= 32, true);
  assert.equal(e.reacomodo.etapa, "quieto");
});

test("idioma en vivo llega a config; fps en el dataset; wildwallDemo no existe en el escritorio", async () => {
  const cambios = [];
  const { env, e } = await crear({ config: (_e, c) => cambios.push([...c]), cuadro: () => {} });
  env.host(iniciar());
  cambios.length = 0;
  env.host({ tipo: "idioma", idioma: "es" });
  env.host({ tipo: "idioma", idioma: "<script>" });
  env.host({ tipo: "idioma", idioma: "es" }); // el mismo: no avisa
  assert.equal(e.idioma, "es");
  assert.deepEqual(cambios, [["idioma"]]);
  correr(env, 1200);
  assert.ok(Number(document.documentElement.dataset.fps) > 20, document.documentElement.dataset.fps);
  assert.equal(window.wildwallDemo, undefined);
  assert.ok(env.enviados.every((m) => ["hola", "listo", "error"].includes(m.tipo)));
});

test("la pausa frena el bucle y al volver retoma", async () => {
  let cuadros = 0;
  const { env } = await crear({ cuadro: () => cuadros++ });
  env.host(iniciar());
  env.cuadro();
  env.host({ tipo: "pausa", pausado: true });
  assert.equal(env.hayCuadro(), false);
  env.host({ tipo: "pausa", pausado: false });
  assert.equal(env.hayCuadro(), true);
  env.cuadro();
  assert.equal(cuadros, 2);
});

test("el tope de fps salta cuadros y dt no pasa de 0,1", async () => {
  const dts = [];
  const { env } = await crear({ fps: 30, cuadro: (_e, _t, dt) => dts.push(dt) });
  env.host(iniciar({ fpsMax: 10 }));
  env.cuadro(34); env.cuadro(34); env.cuadro(34); // a 10 fps (100 ms) los de 34 ms se saltean
  assert.equal(dts.length, 1);
  env.cuadro(500);
  assert.equal(dts.length, 2);
  assert.equal(dts[1], 0.1);
});

test("la noche sigue a la hora y el sonido sube rápido y baja despacio", async () => {
  const { env, e } = await crear({ cuadro: () => {} });
  env.host(iniciar({ hora: 23 * 60 }));
  assert.equal(e.noche, 1);
  assert.notDeepEqual(e.paletaActual, P);
  env.host({ tipo: "hora", minutos: 720 });
  for (let i = 0; i < 20; i++) env.cuadro(34);
  assert.ok(e.noche < 1 && e.noche > 0.5, `noche=${e.noche}`); // τ ≈ 2 s: gradual
  env.host({ tipo: "sonido", nivel: 0.8 });
  env.cuadro(34);
  assert.equal(e.sonido, 0.8);
  env.host({ tipo: "sonido", nivel: 0 });
  env.cuadro(34);
  assert.ok(e.sonido > 0.5 && e.sonido < 0.8);
});

test("config avisa qué cambió y un error del fondo sale como mensaje error", async () => {
  const cambios = [];
  const { env, e } = await crear({ config: (_e, c) => cambios.push([...c].sort()), cuadro: () => { throw new Error("x".repeat(500)); } });
  env.host(iniciar());
  env.host({ tipo: "config", config: { ...iniciar().config, semilla: 9, valores: { radio: 7 } } });
  assert.deepEqual(cambios.at(-1), ["semilla", "valores"]);
  assert.equal(e.semilla, 9);
  env.cuadro(); env.cuadro(34);
  const err = env.enviados.filter((m) => m.tipo === "error");
  assert.equal(err.length, 1); // como mucho uno por segundo
  assert.equal(err[0].texto.length, 200);
  assert.ok(env.enviados.every((m) => ["hola", "listo", "error"].includes(m.tipo)));
});

test("puntero y clic llegan en px de canvas", async () => {
  const vistos = [];
  const { env } = await crear({ puntero: (_e, x, y, d) => vistos.push(["p", x, y, d]), clic: (_e, x, y) => vistos.push(["c", x, y]), cuadro: () => {} });
  env.host(iniciar({ calidad: 0.5 }));
  env.host({ tipo: "puntero", x: 200, y: 100, dentro: true });
  env.host({ tipo: "clic", x: 400, y: 40 });
  assert.deepEqual(vistos, [["p", 100, 50, true], ["c", 200, 20]]);
});

test("íconos arrastrando: un iconos con los mismos rects solo retiene, y al soltar arranca la tanda (W1)", async () => {
  const { def, log } = fondoConEtapas();
  const { env, e } = await crear(def);
  env.host(iniciar());
  log.length = 0;
  const mismos = [{ x: 10, y: 10, w: 50, h: 50 }];
  env.host({ tipo: "iconos", rects: mismos, arrastrando: true });
  assert.equal(e.moviendo, false, "los mismos rects no son un cambio");
  env.host({ tipo: "ventanas", rects: [{ x: 300, y: 100, w: 200, h: 150 }] });
  correr(env, 3000);
  assert.equal(log.filter((x) => x[0] === "etapa").length, 0, "retenido mientras se arrastra un ícono");
  env.host({ tipo: "iconos", rects: [{ x: 11, y: 10, w: 50, h: 50 }], arrastrando: false }); // ±1 px: igual
  assert.equal(log.filter((x) => x[0] === "etapa").length, 0);
  correr(env, 100);
  assert.equal(log.filter((x) => x[0] === "etapa")[0][1], "salir", "la espera ya había pasado: arranca al soltar");
});

test("la pausa congela el reloj: t sigue desde donde quedó", async () => {
  const ts = [];
  const { env } = await crear({ cuadro: (_e, t) => ts.push(t) });
  env.host(iniciar());
  correr(env, 1000);
  const antes = ts.at(-1);
  env.host({ tipo: "pausa", pausado: true });
  env.avanzar(60000);
  env.host({ tipo: "pausa", pausado: false });
  env.cuadro(34); env.cuadro(34);
  assert.ok(ts.at(-1) - antes > 0 && ts.at(-1) - antes < 0.2, `t saltó ${ts.at(-1) - antes} s`);
});

test("cambiar solo el borde no rearma la geometría: config avisa borde", async () => {
  const cambios = [], geos = [];
  const { env } = await crear({ config: (_e, c) => cambios.push([...c].sort()), geometria: () => geos.push(1), cuadro: () => {} });
  env.host(iniciar({ config: { ...iniciar().config, valores: { radio: 5, borde: 35 } } }));
  geos.length = 0;
  env.host({ tipo: "config", config: { ...iniciar().config, valores: { radio: 5, borde: 0 } } });
  assert.deepEqual(cambios.at(-1), ["borde"]);
  assert.equal(geos.length, 0);
  env.host({ tipo: "config", config: { ...iniciar().config, valores: { radio: 6, borde: 0 } } });
  assert.deepEqual(cambios.at(-1), ["valores"]);
  assert.equal(geos.length, 1);
});
