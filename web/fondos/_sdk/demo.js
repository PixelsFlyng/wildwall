// Modo demo: hace de host dentro del navegador para ver y probar un fondo sin Wildwall.
// Celdas de íconos como la grilla de Windows, una ventana, escenas de prueba y la medición automática (V3, W4, W5).
import { crearAzar } from "./azar.js";

const PALETA_DEFECTO = ["#0b0712", "#1c1030", "#f0128e", "#18e0ff", "#f5f0ff"];
const CELDAS = { chico: [75, 62], mediano: [76, 94], grande: [112, 140] }; // px al 100 %
const VENTANA = { w: 520, h: 340 };
const FILAS = 6, INICIO = 2, ESCENA_MS = 1500, MEDIR_CALMA_MS = 2500, ENVIO_MS = 34, ASA = 16;
const NOMBRES = ["notas.txt", "fotos", "informe.pdf", "musica", "plano.png", "juego", "lista.csv", "video.mp4"];

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function leerManifiesto() {
  try {
    const r = await fetch("./manifest.json");
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
}

function minutosDe(texto) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(texto ?? "");
  if (m && +m[1] < 24 && +m[2] < 60) return +m[1] * 60 + +m[2];
  return null;
}

function valoresPorDefecto(manifiesto) {
  const valores = {};
  for (const g of manifiesto.grupos ?? [])
    for (const c of g.controles ?? [])
      if (/^[a-zA-Z][a-zA-Z0-9]{0,31}$/.test(c.clave) && Number.isFinite(c.defecto)) valores[c.clave] = c.defecto;
  return valores;
}

/** Celda en px CSS: las de referencia (al 100 %) o `<W>x<H>` en px físicos. */
function celdaCss(texto, dpr) {
  if (Object.hasOwn(CELDAS, texto ?? "")) return CELDAS[texto];
  const m = /^(\d{2,3})x(\d{2,3})$/.exec(texto ?? "");
  if (m && +m[1] >= 16 && +m[2] >= 16) return [+m[1] / dpr, +m[2] / dpr];
  return CELDAS.mediano;
}

function caja(clase, estilo) {
  const el = document.createElement("div");
  el.className = clase;
  el.style.cssText = `position:fixed;box-sizing:border-box;touch-action:none;user-select:none;${estilo}`;
  return el;
}

const ubicar = (el, r) => Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });

/** Ícono de mentira: glifo y nombre blanco con sombra, como en el escritorio de Windows. */
function vistaIcono(r, nombre) {
  const el = caja("demo-icono", "cursor:grab;");
  const lado = Math.min(r.w * 0.55, r.h * 0.5);
  const glifo = caja("", `position:absolute;left:50%;top:4px;width:${lado}px;height:${lado}px;transform:translateX(-50%);border-radius:6px;background:rgba(235,240,250,.9);box-shadow:0 1px 3px rgba(0,0,0,.5);`);
  const rotulo = caja("", "position:absolute;left:0;right:0;bottom:2px;text-align:center;color:#fff;font:12px 'Segoe UI',sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.85);overflow:hidden;white-space:nowrap;");
  rotulo.textContent = nombre;
  el.append(glifo, rotulo);
  ubicar(el, r);
  return el;
}

export async function iniciarDemo({ procesar, params, e, dpr, ganchos, manifiesto: deFondo }) {
  const manifiesto = deFondo && typeof deFondo === "object" ? deFondo : await leerManifiesto();
  const entero = (clave, defecto, min, max) => {
    const v = parseInt(params.get(clave) ?? "", 10);
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defecto;
  };

  // Config inicial desde el manifiesto y los parámetros de la URL
  const paletas = Array.isArray(manifiesto.paletas) ? manifiesto.paletas : [];
  const paleta = paletas[Math.min(paletas.length - 1, entero("paleta", 0, 0, 7))] ?? null;
  const reacMan = manifiesto.reacciones ?? {};
  const reacciones = {
    puntero: reacMan.puntero === true, clic: reacMan.clic === true,
    hora: reacMan.hora === true, sonido: reacMan.sonido === true,
  };
  const quiereSonido = params.get("sonido") === "1" && reacMan.sonido != null;
  if (quiereSonido) reacciones.sonido = true;
  const horaFija = minutosDe(params.get("hora"));
  if (horaFija !== null && reacMan.hora != null) reacciones.hora = true;
  const ahora = () => new Date().getHours() * 60 + new Date().getMinutes();
  const valores = valoresPorDefecto(manifiesto);
  if (params.has("isla")) valores.isla = entero("isla", 120, 100, 200);
  if (params.has("borde")) valores.borde = entero("borde", 35, 0, 100);
  const idiomaParam = params.get("idioma");
  const idioma = idiomaParam === "es" || idiomaParam === "en" ? idiomaParam : navigator.language?.startsWith("en") ? "en" : "es";

  // Íconos (grilla pegada como la de Windows) y ventana, en px CSS
  const [cw, ch] = celdaCss(params.get("celda"), dpr);
  const bordes = params.get("bordes") === "1";
  const ox = INICIO + (bordes ? cw + 24 : 0), oy = INICIO + (bordes ? ch + 24 : 0);
  const filas = Math.max(1, Math.min(FILAS, Math.floor((innerHeight - oy) / ch)));
  const iconos = Array.from({ length: entero("iconos", 12, 0, 60) }, (_, i) => ({
    x: ox + Math.floor(i / filas) * cw, y: oy + (i % filas) * ch, w: cw, h: ch,
  }));
  if (bordes) {
    const W = innerWidth - cw, H = innerHeight - ch;
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [W / 2, H], [0, H / 2], [W, H / 2]]) iconos.push({ x, y, w: cw, h: ch });
  }
  const ventana = params.get("ventana") === "0" ? null
    : { x: Math.max(120, innerWidth - VENTANA.w - 80), y: 120, w: VENTANA.w, h: VENTANA.h };

  const aFisico = (r) => ({ x: Math.round(r.x * dpr), y: Math.round(r.y * dpr), w: Math.round(r.w * dpr), h: Math.round(r.h * dpr) });
  const mandarIconos = (arrastrando = false) => procesar({ tipo: "iconos", rects: iconos.map(aFisico), arrastrando });
  const mandarVentana = (arrastrando) => procesar({ tipo: "ventanas", rects: ventana ? [aFisico(ventana)] : [], arrastrando });

  // Ganchos del SDK: registro de etapas y oyentes de la medición
  const etapas = [];
  const oyentes = new Set();
  ganchos.etapa = (etapa, ms) => {
    etapas.push({ etapa, ms: Math.round(ms) });
    if (etapas.length > 200) etapas.shift();
    for (const o of oyentes) o.etapa?.(etapa, ms);
  };
  ganchos.cambio = (ms) => { for (const o of oyentes) o.cambio?.(ms); };
  ganchos.cuadro = (ms, dur) => { for (const o of oyentes) o.cuadro?.(ms, dur); };

  const configInicial = { semilla: entero("semilla", 81723, 0, 2147483647), paleta: paleta?.colores ?? PALETA_DEFECTO, valores, reacciones };
  procesar({
    tipo: "iniciar", v: 2, modo: "escritorio", idioma,
    pantalla: { ancho: Math.round(innerWidth * dpr), alto: Math.round(innerHeight * dpr), escala: dpr },
    fpsMax: entero("fps", 30, 10, 30),
    calidad: Math.min(1, Math.max(0.5, parseFloat(params.get("calidad") ?? "1") || 1)),
    config: configInicial,
    paletaNoche: paleta?.noche ?? null,
    hora: horaFija ?? ahora(), iconos: iconos.map(aFisico), ventanas: ventana ? [aFisico(ventana)] : [],
  });

  // Íconos: se arrastra un fantasma; al agarrar se avisa `arrastrando:true` y al soltar van los rects nuevos (W1)
  const vistas = [];
  const agregarVista = (r) => {
    const el = vistaIcono(r, NOMBRES[vistas.length % NOMBRES.length]);
    let fantasma = null, dx = 0, dy = 0;
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      el.setPointerCapture(ev.pointerId);
      dx = ev.clientX - r.x; dy = ev.clientY - r.y;
      fantasma = el.cloneNode(true);
      fantasma.style.opacity = "0.55";
      fantasma.style.pointerEvents = "none";
      document.body.appendChild(fantasma);
      mandarIconos(true);
    });
    el.addEventListener("pointermove", (ev) => {
      if (fantasma) ubicar(fantasma, { ...r, x: ev.clientX - dx, y: ev.clientY - dy });
    });
    el.addEventListener("pointerup", (ev) => {
      if (!fantasma) return;
      fantasma.remove(); fantasma = null;
      r.x = ev.clientX - dx; r.y = ev.clientY - dy;
      ubicar(el, r);
      mandarIconos(false);
    });
    document.body.appendChild(el);
    vistas.push({ el, r });
  };
  iconos.forEach(agregarVista);
  const repintar = () => { for (const v of vistas) ubicar(v.el, v.r); };

  // Ventana: se arrastra o se agranda desde la esquina; manda `arrastrando:true` a ≤ 30/s y false al soltar
  let vistaVentana = null;
  if (ventana) {
    vistaVentana = caja("demo-ventana", "cursor:move;border-radius:10px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.4);");
    vistaVentana.appendChild(caja("", `position:absolute;right:0;bottom:0;width:${ASA}px;height:${ASA}px;cursor:nwse-resize;`));
    ubicar(vistaVentana, ventana);
    let accion = null, sx = 0, sy = 0, base = null, ultimoEnvio = 0;
    vistaVentana.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      vistaVentana.setPointerCapture(ev.pointerId);
      const enAsa = ev.clientX > ventana.x + ventana.w - ASA && ev.clientY > ventana.y + ventana.h - ASA;
      accion = enAsa ? "tamano" : "mover";
      sx = ev.clientX; sy = ev.clientY; base = { ...ventana };
      mandarVentana(true); ultimoEnvio = performance.now();
    });
    vistaVentana.addEventListener("pointermove", (ev) => {
      if (!accion) return;
      if (accion === "mover") { ventana.x = base.x + ev.clientX - sx; ventana.y = base.y + ev.clientY - sy; }
      else { ventana.w = Math.max(160, base.w + ev.clientX - sx); ventana.h = Math.max(100, base.h + ev.clientY - sy); }
      ubicar(vistaVentana, ventana);
      const t = performance.now();
      if (t - ultimoEnvio >= ENVIO_MS) { ultimoEnvio = t; mandarVentana(true); }
    });
    vistaVentana.addEventListener("pointerup", () => { if (accion) { accion = null; mandarVentana(false); } });
    document.body.appendChild(vistaVentana);
  }

  // Puntero y clic reales del navegador (≤ 30/s)
  let ultimoPuntero = 0;
  document.addEventListener("pointermove", (ev) => {
    const t = performance.now();
    if (!reacciones.puntero || t - ultimoPuntero < 33) return;
    ultimoPuntero = t;
    procesar({ tipo: "puntero", x: ev.clientX * dpr, y: ev.clientY * dpr, dentro: true });
  });
  document.addEventListener("pointerleave", () => procesar({ tipo: "puntero", x: 0, y: 0, dentro: false }));
  document.addEventListener("pointerdown", (ev) => {
    if (reacciones.clic) procesar({ tipo: "clic", x: ev.clientX * dpr, y: ev.clientY * dpr });
  });

  // Hora real (o fija) y sonido de mentira
  if (horaFija === null) setInterval(() => procesar({ tipo: "hora", minutos: ahora() }), 60000);
  if (quiereSonido) {
    const t0 = performance.now();
    setInterval(() => procesar({ tipo: "sonido", nivel: 0.5 + 0.5 * Math.sin(((performance.now() - t0) / 1000) * 2 * Math.PI * 1.2) }), 33);
  }

  // Escenas: cada una devuelve una promesa que termina con su último mensaje
  const escenas = {
    async mover() {
      if (!iconos.length) return;
      iconos[0].x += 300;
      repintar(); mandarIconos();
    },
    async arrastrar() {
      if (!ventana) return;
      const x0 = ventana.x, inicio = performance.now();
      for (let k = 0; k < 1; ) {
        k = Math.min(1, (performance.now() - inicio) / 1200);
        ventana.x = x0 - 400 * k;
        ubicar(vistaVentana, ventana);
        mandarVentana(true);
        if (k < 1) await esperar(ENVIO_MS);
      }
      mandarVentana(false);
    },
    // Como una persona: agarra un ícono, lo suelta a los 350 ms y agarra el siguiente 250 ms después;
    // al final crea uno y borra otro con 300 ms entre medio (C30, W1).
    async lluvia() {
      const n = Math.min(5, iconos.length);
      for (let i = 0; i < n; i++) {
        if (i) await esperar(250);
        mandarIconos(true);
        await esperar(350);
        iconos[i].x += 4 * cw;
        repintar(); mandarIconos(false);
      }
      await esperar(250);
      const nuevo = { x: ox + 6 * cw, y: oy + ch, w: cw, h: ch };
      iconos.push(nuevo); agregarVista(nuevo); mandarIconos();
      await esperar(300);
      if (iconos.length > n + 1) {
        iconos.splice(n, 1);
        vistas.splice(n, 1)[0].el.remove();
        mandarIconos();
      }
    },
    async tormenta() {
      const azar = crearAzar(7);
      const azaroso = (w, h) => aFisico({ x: azar.entre(0, innerWidth - w), y: azar.entre(0, innerHeight - h), w, h });
      const fin = performance.now() + 5000;
      while (performance.now() < fin) {
        procesar({ tipo: "iconos", rects: Array.from({ length: 500 }, () => azaroso(cw, ch)) });
        procesar({ tipo: "ventanas", rects: Array.from({ length: 8 }, () => azaroso(300, 200)), arrastrando: false });
        await esperar(10);
      }
    },
  };
  const nombreEscena = params.get("escena") ?? (params.get("mover") === "1" ? "mover" : null);
  const escena = Object.hasOwn(escenas, nombreEscena ?? "") ? escenas[nombreEscena] : null;

  // Medición y acceso para scripts de prueba (solo existe en la demo)
  const medidor = () => import("./medir.js");
  const medidorBorde = () => import("./medir-borde.js");
  // `config` con otro valor de borde (para medir con y sin movimiento)
  const ponerBorde = (b) => procesar({ tipo: "config", config: { ...configInicial, valores: { ...valores, borde: b } }, paletaNoche: paleta?.noche ?? null });
  const bordeDefecto = Number.isFinite(valores.borde) ? valores.borde : 35;
  window.wildwallDemo = Object.freeze({
    e, enviar: procesar, etapas,
    medirCalma: async () => (await medidor()).medirCalma(e),
    grabarReacomodo: async (accion) => (await medidor()).grabarReacomodo(e, oyentes, accion),
    medirBorde: async () => (await medidorBorde()).medirBorde(e, ponerBorde, bordeDefecto),
    medirCuadro: async () => (await medidorBorde()).medirCuadro(e, oyentes, ponerBorde, bordeDefecto),
  });

  const medir = params.get("medir");
  const raiz = document.documentElement;
  const publicarDatos = (datos) => { raiz.dataset.medicion = JSON.stringify(datos); raiz.dataset.medicionLista = "1"; };
  const publicar = (calma, reacomodo) => publicarDatos({ ok: calma.fallas.length === 0 && (reacomodo?.ok ?? true), calma, reacomodo });
  if (medir === "borde" || medir === "cuadro") {
    setTimeout(async () => {
      await (await medidor()).esperarQuieto(e);
      const m = await medidorBorde();
      const res = medir === "borde" ? await m.medirBorde(e, ponerBorde, bordeDefecto) : await m.medirCuadro(e, oyentes, ponerBorde, bordeDefecto);
      publicarDatos({ ok: res.ok, [medir]: res });
    }, MEDIR_CALMA_MS);
  } else if (medir === "reacomodo") {
    setTimeout(async () => {
      const m = await medidor();
      const reacomodo = await m.grabarReacomodo(e, oyentes, escena ?? escenas.mover);
      publicar(await m.medirCalma(e), reacomodo);
    }, ESCENA_MS);
  } else {
    if (escena) setTimeout(escena, ESCENA_MS);
    if (medir === "calma") {
      setTimeout(async () => {
        const m = await medidor();
        await m.esperarQuieto(e);
        publicar(await m.medirCalma(e), null);
      }, MEDIR_CALMA_MS);
    }
  }
}
