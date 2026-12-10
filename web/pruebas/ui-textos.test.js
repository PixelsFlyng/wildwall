import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { crearTraductor, TEXTOS, idiomaDelNavegador } from "../ui/i18n.js";

const ui = new URL("../ui/", import.meta.url);
const esquema = JSON.parse(readFileSync(new URL("../comun/esquema-capas.json", import.meta.url), "utf8"));

const fuentes = () => readdirSync(ui, { recursive: true })
  .filter((n) => n.endsWith(".js"))
  .map((n) => new URL(n.replaceAll("\\", "/"), ui));

test("es.json y en.json tienen exactamente las mismas claves", () => {
  const a = Object.keys(TEXTOS.es).sort(), b = Object.keys(TEXTOS.en).sort();
  assert.deepEqual(a, b);
});

test("ningún texto está vacío y los marcadores {x} coinciden entre idiomas", () => {
  for (const k of Object.keys(TEXTOS.es)) {
    assert.ok(TEXTOS.es[k].trim() && TEXTOS.en[k].trim(), k);
    const marcas = (s) => (s.match(/\{[a-z]+\}/gi) ?? []).sort().join();
    // "fondos.aplicarA" y "fondos.masAcciones" usan {nombre} en los dos idiomas
    assert.equal(marcas(TEXTOS.es[k]), marcas(TEXTOS.en[k]), k);
  }
});

// Nombres de acciones del puente y códigos de error que se parecen a una clave pero no son textos.
const ACCIONES = new Set(["capas.leer", "capas.guardar", "capas.invalidas", "rotacion.guardar", "general.guardar"]);

test("toda clave citada en el código existe", () => {
  const re = /"((?:ajustes|bienvenida|capas|color|comun|editor|error|fondos|general|monitores|nav|pantalla|reac|rotacion|vp)\.[A-Za-z0-9.]+)"/g;
  const faltan = [];
  for (const u of fuentes()) {
    const src = readFileSync(u, "utf8");
    for (const m of src.matchAll(re)) if (!(m[1] in TEXTOS.es) && !ACCIONES.has(m[1])) faltan.push(`${u.pathname.split("/ui/")[1]}: ${m[1]}`);
  }
  assert.deepEqual(faltan, []);
});

test("el esquema de capas tiene su etiqueta para cada tipo, prop y opción", () => {
  const faltan = [];
  const hay = (k) => { if (!(k in TEXTOS.es)) faltan.push(k); };
  for (const [tipo, def] of Object.entries(esquema.tipos)) {
    hay(`capas.tipo.${tipo}`);
    for (const [prop, p] of Object.entries(def.props)) {
      hay(`capas.${tipo}.${prop}`);
      for (const o of p.opciones ?? []) hay(`capas.opcion.${o}`);
    }
  }
  assert.deepEqual(faltan, []);
});

test("cada código de error de F8 (menos cancelado) tiene su texto", () => {
  const codigos = ["zip.invalido", "zip.muyGrande", "zip.demasiadosArchivos", "zip.rutaInvalida", "zip.tipoNoPermitido", "manifiesto.invalido", "config.invalida", "capas.invalidas",
    "imagen.invalida", "imagen.limite", "base.noExiste", "fondo.noExiste", "fondo.noEditable", "fondo.noExportable", "fondo.limite", "nombre.invalido", "disco.error", "accion.invalida", "datos.invalidos"];
  for (const c of codigos) assert.ok(`error.${c}` in TEXTOS.es, c);
  const appSrc = readFileSync(new URL("../ui/app.js", import.meta.url), "utf8");
  for (const c of codigos) assert.ok(appSrc.includes(`"${c}"`), `app.js no lista ${c}`);
});

test("los mensajes de error no llevan rutas ni trazas", () => {
  for (const [k, v] of Object.entries(TEXTOS.es)) if (k.startsWith("error.")) assert.doesNotMatch(v, /[\\/]|Exception|\.cs\b/, k);
});

test("el traductor reemplaza variables y cae al español y a la clave", () => {
  const t = crearTraductor("en", { es: { a: "Hola {n}", solo: "solo es" }, en: { a: "Hello {n}" } });
  assert.equal(t("a", { n: 3 }), "Hello 3");
  assert.equal(t("solo"), "solo es");
  assert.equal(t("nada"), "nada");
  t.cambiar("es");
  assert.equal(t("a", { n: "x" }), "Hola x");
  assert.equal(crearTraductor("fr", TEXTOS).idioma(), idiomaDelNavegador());
});

test("v2: las claves nuevas están en los dos idiomas con el texto de DISENO", () => {
  const esperado = {
    "nav.pausar": ["Pausar", "Pause"], "nav.enPausa": ["En pausa", "Paused"],
    "nav.corriendo": ["Corriendo · {fps} fps", "Running · {fps} fps"], "nav.corriendoSinFps": ["Corriendo", "Running"],
    "nav.ahorro": ["Modo ahorro · {fps} fps", "Battery saver · {fps} fps"], "nav.ahorroSinFps": ["Modo ahorro", "Battery saver"],
    "nav.pausarAyuda": ["Pausa el fondo y baja el uso de la PC.", "Pauses the wallpaper and lowers PC use."],
    "general.idioma": ["Idioma", "Language"],
    "general.idiomaAyuda": ["Elegí el idioma de Wildwall. Cambia al instante.", "Choose Wildwall's language. It changes right away."],
    "fondo.islaAyuda": ["Más grande deja más aire alrededor de tus íconos.", "Bigger leaves more room around your icons."],
    "editor.pestanaCapas": ["Capas", "Layers"], "editor.pestanaProps": ["Propiedades", "Properties"],
    "error.recuperado": ["Algo no salió como esperaba. Volví a cargar la pantalla.", "Something didn't go as expected. I reloaded the screen."],
  };
  for (const [k, [es, en]] of Object.entries(esperado)) {
    assert.equal(TEXTOS.es[k], es, k);
    assert.equal(TEXTOS.en[k], en, k);
  }
  assert.ok("editor.pestanaAjustes" in TEXTOS.es && "editor.pestanaColor" in TEXTOS.es);
});

test("ningún texto trae HTML", () => {
  for (const idioma of ["es", "en"]) for (const [k, v] of Object.entries(TEXTOS[idioma])) assert.doesNotMatch(v, /<[a-z/!]|&[a-z#0-9]+;/i, `${idioma} ${k}`);
});

test("el traductor solo acepta es o en: lo demás cae al idioma del navegador y cambiar() lo ignora", () => {
  const nav = idiomaDelNavegador();
  assert.ok(nav === "es" || nav === "en");
  for (const malo of ["fr", "<script>alert(1)</script>", "x".repeat(10000), 3, null, undefined, {}, ["en"], "EN", " es"]) {
    assert.equal(crearTraductor(malo, TEXTOS).idioma(), nav, String(malo).slice(0, 20));
  }
  const t = crearTraductor("es", TEXTOS);
  assert.equal(t.cambiar("<script>"), false);
  assert.equal(t.idioma(), "es");
  assert.equal(t.cambiar("en"), true);
  assert.equal(t("nav.enPausa"), "Paused");
  assert.equal(t.cambiar("en"), false);
});

test("la interfaz no usa innerHTML, eval ni estilos en línea", () => {
  for (const u of fuentes()) {
    const src = readFileSync(u, "utf8");
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|setAttribute\(\s*["']style/, u.pathname);
  }
  const html = readFileSync(new URL("index.html", ui), "utf8");
  assert.doesNotMatch(html, /<style|style=|<script(?![^>]*src=)/);
});
