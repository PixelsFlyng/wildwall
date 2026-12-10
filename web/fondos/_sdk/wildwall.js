// SDK de los fondos de Wildwall: protocolo con el host (V1, W1), estado, bucle, reacomodo por etapas (V2)
// y lo de la v3 (W2): núcleo sin cuadrado, costas estables, borde animado y formas extra del campo.
import { mezclar, paletaNocturna } from "../../comun/color.js";
import { crearAzar } from "./azar.js";
import { validarMensaje, curvaNoche, soloBorde } from "./mensajes.js";
import { crearMaquina, calcularZonas, cajaDe, nodosEnZonas, interpolar, rangoMezcla, rectsIguales, CURVAS } from "./reacomodo.js";
import { CALMA_CSS, rectsCalma } from "./calma.js";
import { ALCANCE_CSS, opcionesCampo, calcularCampo } from "./campo.js";
import { seguirCostas } from "./costas.js";
import { crearCapa, dibujarFundido } from "./lienzo.js";

export * from "./azar.js";
export * from "./geometria.js";
export * from "./islas.js";
export { crearCapa } from "./lienzo.js";
export { islaPx, enCalma, recortarCalma } from "./calma.js";
export { enZona } from "./reacomodo.js";
export { pesoNucleo, mascaraNucleo, pintarNucleo, borrarNucleo, enNucleo, factorCalma } from "./nucleo.js";
export { calcularCostas, caminoTierra, puntoEn, ondular, ondularPuntos, faseEn } from "./costas.js";
export { validarMensaje, curvaNoche };

const TAU_NOCHE = 2, TAU_SONIDO = 0.3, T_CONGELADO = 10, BORDE_DEFECTO = 0.35;
const DPR_DEMO = { "1": 1, "1.25": 1.25, "1.5": 1.5 };

export function crearFondo(def) {
  const params = new URLSearchParams(location.search);
  const enIframe = window.parent !== window;
  // WebView2 también define chrome.webview dentro del iframe de la vista previa: el iframe manda.
  const modo = enIframe ? (params.get("demo") === "1" ? "demo" : "vista-previa") : window.chrome?.webview ? "escritorio" : "demo";
  const demo = modo === "demo";
  const dprDemo = demo ? DPR_DEMO[params.get("dpr")] ?? null : null;
  const congelar = demo && (params.get("congelar") === "1" || params.get("medir") === "reacomodo");
  const ganchos = demo ? {} : null; // solo la demo escucha las etapas y los cuadros (medición)
  const raiz = document.documentElement;

  raiz.style.cssText = "margin:0;height:100%;overflow:hidden;background:#000";
  document.body.style.cssText = "margin:0;height:100%;overflow:hidden;background:#000";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 600ms ease";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });

  const r = { etapa: "quieto", k: 1, suave: 1, zonas: [], recorte: null, antes: null, despues: null, n: 0, px: 1, ancho: 1, alto: 1 };
  const e = {
    canvas, ctx, ancho: 1, alto: 1, px: 1, modo: demo ? "escritorio" : modo, idioma: "es",
    semilla: 0, paleta: [], paletaActual: [], noche: 0, valores: {}, reacciones: {},
    iconos: [], ventanas: [], obstaculos: [], calma: [], islas: [], reacomodo: r,
    puntero: { x: 0, y: 0, dentro: false }, sonido: 0,
    pausado: false, moviendo: false, campo: null, azar: crearAzar(0), capas: null, recursos: null,
    movBorde: BORDE_DEFECTO, movPermitido: 1, paletaNoche: [],
    t: (txt) => (txt && typeof txt === "object" ? txt[e.idioma] ?? txt.es ?? "" : String(txt ?? "")),
  };

  let pantalla = { ancho: 1, alto: 1, escala: 1 };
  let fpsMax = 30, calidad = 1, hora = 720, paletaNoche = null, nocheCache = null;
  let iniciado = false, listoEnviado = false, saliendo = false, detenido = false;
  let objetivoSonido = 0, raf = 0, ultimo = 0, reloj = 0; // reloj: segundos de fondo corriendo (se frena en pausa)
  let ultimoError = 0, cuadros = 0, marcaFps = 0;
  const objetivo = { iconos: [], ventanas: [], islas: null }; // lo último que mandó el host
  let tanda = null; // {despues, mezcla, nodos, tope, foto}
  const maquina = crearMaquina({ empezar, etapa: alEtapa });
  const costas = seguirCostas(e);

  const pH = () => dprDemo ?? (window.devicePixelRatio || 1);

  // ---- comunicación ----
  function enviar(msg) {
    if (modo === "escritorio") window.chrome.webview.postMessage(msg);
    else if (modo === "vista-previa") window.parent.postMessage(msg, "*");
  }

  function error(texto) {
    const ahora = performance.now();
    if (ahora - ultimoError < 1000) return;
    ultimoError = ahora;
    if (demo) raiz.dataset.error = String(texto).slice(0, 200); // visible en la demo
    enviar({ tipo: "error", texto: String(texto).slice(0, 200) });
  }

  function seguro(fn, ...args) {
    if (typeof fn !== "function") return;
    try { fn(...args); } catch (err) { error(err?.message ?? err); }
  }

  const marcarFps = (v) => { raiz.dataset.fps = String(v); };

  // ---- estado derivado ----
  function factor() { return canvas.width / pantalla.ancho; }

  function dimensionar() {
    const px = pH() * calidad;
    const w = Math.max(1, Math.round(innerWidth * px)), h = Math.max(1, Math.round(innerHeight * px));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    e.ancho = w; e.alto = h; e.px = px;
    r.px = px; r.ancho = w; r.alto = h;
  }

  function recalcularPaleta(forzar) {
    if (!forzar && nocheCache !== null && Math.abs(nocheCache - e.noche) < 0.002) return;
    nocheCache = e.noche;
    const nocturna = paletaNoche ?? paletaNocturna(e.paleta);
    e.paletaNoche = nocturna;
    e.paletaActual = e.paleta.map((c, i) => (e.noche <= 0 ? c : mezclar(c, nocturna[i], e.noche)));
  }

  function aCanvas(lista, tipo) {
    const f = factor();
    return lista.map((q) => ({ x: q.x * f, y: q.y * f, w: q.w * f, h: q.h * f, tipo }));
  }

  // ---- geometría ----
  /** La geometría que mandó el host, en px de canvas. */
  function geometriaObjetivo() {
    const obstaculos = [...aCanvas(objetivo.iconos, "icono"), ...aCanvas(objetivo.ventanas, "ventana")];
    return {
      iconos: objetivo.iconos, ventanas: objetivo.ventanas, obstaculos,
      calma: rectsCalma(obstaculos.filter((o) => o.tipo === "icono"), CALMA_CSS * e.px),
      islas: objetivo.islas ?? objetivo.iconos.map((_, i) => ({ iconos: [i], marcas: [] })),
    };
  }

  function aplicar(g) {
    e.iconos = g.iconos; e.ventanas = g.ventanas; e.obstaculos = g.obstaculos; e.calma = g.calma; e.islas = g.islas;
  }

  /** geometria() siempre es firme: el fondo arma todo (moviendo = false durante la llamada). */
  function geometriaFirme() {
    const antes = e.moviendo;
    e.moviendo = false;
    seguro(def.geometria, e);
    e.moviendo = antes;
  }

  /** Al iniciar, redimensionar o cambiar semilla o valores: todo de una, sin etapas. */
  function geometriaCompleta() {
    maquina.terminar();
    maquina.descartar();
    seguro(() => {
      const g = geometriaObjetivo();
      aplicar(g);
      e.campo = calcularCampo(e, opcionesCampo(def, e), g);
    });
    costas.marcar(e.campo, null);
    e.moviendo = false;
    geometriaFirme();
  }

  // ---- reacomodo ----
  const movimientoReducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** e.movBorde y e.movPermitido: 0 con movimiento reducido o en modo ahorro (fpsMax ≤ 20 y calidad ≤ 0,75). */
  function actualizarMovimiento() {
    e.movPermitido = movimientoReducido() || (fpsMax <= 20 && calidad <= 0.75) ? 0 : 1;
    const b = e.valores?.borde;
    e.movBorde = e.movPermitido * (Number.isFinite(b) ? Math.min(1, Math.max(0, b / 100)) : BORDE_DEFECTO);
  }

  /** Arma la tanda: zonas, campo nuevo (solo en las zonas) y lo nuevo en `e`. Devuelve el modo o null. */
  function empezar() {
    let modoTanda = null;
    seguro(() => {
      const g = geometriaObjetivo();
      const previa = { iconos: e.iconos, ventanas: e.ventanas, obstaculos: e.obstaculos, calma: e.calma, islas: e.islas };
      aplicar(g); // el fondo arma su campo (y sus extras) con la geometría nueva
      const op = opcionesCampo(def, e);
      const alcance = op ? op.alcance : ALCANCE_CSS * e.px;
      const zonas = calcularZonas(previa.obstaculos, g.obstaculos, alcance, e.ancho, e.alto, factor() + 0.001);
      if (!zonas.length) { aplicar(previa); return; }
      const antes = e.campo;
      const mismaGrilla = !!(op && antes && antes.celda === op.celda);
      const enZonas = mismaGrilla ? nodosEnZonas(antes, zonas) : null;
      const despues = calcularCampo(e, op, g, enZonas ? antes : null, enZonas?.mascara ?? null);
      r.antes = { obstaculos: previa.obstaculos, campo: antes };
      r.despues = { obstaculos: g.obstaculos, campo: despues };
      r.zonas = zonas; r.recorte = cajaDe(zonas); r.n++;
      const reducido = movimientoReducido();
      modoTanda = reducido ? "corto" : def.etapas ? "etapas" : "fundido";
      tanda = { despues, mezcla: null, nodos: enZonas?.nodos ?? null, tope: 0, rango: 0, foto: null };
      if (modoTanda === "etapas" && enZonas && despues) {
        tanda.mezcla = { cols: antes.cols, filas: antes.filas, celda: antes.celda, d: Float32Array.from(antes.d), origen: antes }; // origen: afuera de las zonas es igual (cachés)
        tanda.tope = op.isla !== null ? op.isla + op.amp + CALMA_CSS * e.px : alcance;
        tanda.rango = rangoMezcla(antes.d, despues.d, tanda.nodos, tanda.tope);
      }
      if (modoTanda !== "etapas") {
        tanda.foto = crearCapa(e.ancho, e.alto);
        tanda.foto.ctx.drawImage(canvas, 0, 0);
      }
    });
    if (!modoTanda) e.moviendo = maquina.pendiente;
    return modoTanda;
  }

  function alEtapa(nombre, salto) {
    r.etapa = nombre;
    r.k = salto || nombre === "quieto" ? 1 : 0;
    r.suave = r.k;
    raiz.dataset.etapa = nombre;
    if (nombre === "crecer" && tanda?.mezcla) e.campo = tanda.mezcla;
    if (nombre === "volver" || nombre === "fundido") {
      if (tanda) { e.campo = tanda.despues; costas.marcar(e.campo, r.zonas); }
      geometriaFirme();
    }
    if (nombre === "quieto") { tanda = null; e.moviendo = maquina.pendiente; }
    seguro(def.etapa, e, r);
    ganchos?.etapa?.(nombre, performance.now());
  }

  function avanzar(ahora) {
    const p = maquina.paso(ahora);
    if (r.etapa === "quieto") return;
    r.k = p.k;
    r.suave = (CURVAS[r.etapa] ?? CURVAS.volver)(r.k);
    if (r.etapa === "crecer" && tanda?.mezcla) {
      interpolar(tanda.mezcla.d, r.antes.campo.d, tanda.despues.d, tanda.nodos, r.suave, tanda.tope, tanda.rango);
      tanda.mezcla.version = (tanda.mezcla.version ?? 0) + 1; // el mismo objeto cambió: las cachés lo miran
    }
  }

  function cambioDeGeometria(arrastrando, fuente) {
    const ahora = performance.now();
    e.moviendo = true;
    maquina.cambio(ahora, arrastrando, fuente);
    ganchos?.cambio?.(ahora);
  }

  /** Un `iconos` con los mismos rects (±1 px) y las mismas islas solo cambia la retención (W1). */
  function recibirIconos(m) {
    if (rectsIguales(m.rects, objetivo.iconos) && JSON.stringify(m.islas) === JSON.stringify(objetivo.islas)) {
      maquina.retener(performance.now(), m.arrastrando, "iconos");
      return;
    }
    objetivo.iconos = m.rects; objetivo.islas = m.islas;
    cambioDeGeometria(m.arrastrando, "iconos");
  }


  function aplicarConfig(c, nueva) {
    const cambios = new Set();
    if (c.semilla !== e.semilla || nueva) { e.semilla = c.semilla; e.azar = crearAzar(c.semilla); cambios.add("semilla"); }
    if (nueva || c.paleta.join() !== e.paleta.join() || (c.paletaNoche?.join() ?? "") !== (paletaNoche?.join() ?? "")) cambios.add("paleta");
    e.paleta = c.paleta; paletaNoche = c.paletaNoche;
    if (nueva || JSON.stringify(c.valores) !== JSON.stringify(e.valores)) cambios.add(!nueva && soloBorde(e.valores, c.valores) ? "borde" : "valores");
    e.valores = c.valores;
    if (nueva || JSON.stringify(c.reacciones) !== JSON.stringify(e.reacciones)) cambios.add("reacciones");
    e.reacciones = c.reacciones;
    if (!c.reacciones.hora) e.noche = 0;
    if (!c.reacciones.sonido) { e.sonido = 0; objetivoSonido = 0; }
    recalcularPaleta(true);
    actualizarMovimiento();
    return cambios;
  }

  // ---- mensajes ----
  function iniciar(m) {
    if (iniciado) return;
    iniciado = true;
    pantalla = m.pantalla; fpsMax = m.fpsMax; calidad = m.calidad; hora = m.hora;
    e.idioma = m.idioma; e.modo = m.modo; e.capas = m.capas; e.recursos = m.recursos;
    objetivo.iconos = m.iconos; objetivo.ventanas = m.ventanas;
    aplicarConfig(m.config, true);
    e.noche = e.reacciones.hora ? curvaNoche(hora) : 0;
    recalcularPaleta(true);
    actualizarMovimiento();
    dimensionar();
    seguro(def.iniciar, e);
    geometriaCompleta();
    pedirCuadro();
  }

  function procesar(crudo) {
    const m = validarMensaje(crudo);
    if (!m) return;
    if (m.tipo === "iniciar") return iniciar(m);
    if (!iniciado) return;
    switch (m.tipo) {
      case "iconos": recibirIconos(m); break;
      case "ventanas": objetivo.ventanas = m.rects; cambioDeGeometria(m.arrastrando, "ventanas"); break;
      case "puntero": {
        const f = factor();
        e.puntero = { x: m.x * f, y: m.y * f, dentro: m.dentro };
        seguro(def.puntero, e, e.puntero.x, e.puntero.y, m.dentro);
        break;
      }
      case "clic": { const f = factor(); seguro(def.clic, e, m.x * f, m.y * f); break; }
      case "hora": hora = m.minutos; break;
      case "sonido": objetivoSonido = e.reacciones.sonido ? m.nivel : 0; break;
      case "idioma":
        if (m.idioma !== e.idioma) { e.idioma = m.idioma; seguro(def.config, e, new Set(["idioma"])); }
        break;
      case "config": {
        const cambios = aplicarConfig(m.config, false);
        if (cambios.size) {
          if (cambios.has("semilla") || cambios.has("valores")) geometriaCompleta();
          seguro(def.config, e, cambios);
        }
        break;
      }
      case "capas": e.capas = m.capas; seguro(def.config, e, new Set(["capas"])); break;
      case "rendimiento": {
        const cambioCalidad = m.calidad !== calidad;
        fpsMax = m.fpsMax; calidad = m.calidad;
        actualizarMovimiento();
        if (cambioCalidad) redimensionar();
        break;
      }
      case "pausa":
        e.pausado = m.pausado;
        if (m.pausado) detener(); else pedirCuadro();
        break;
      case "salir":
        saliendo = true;
        canvas.style.transition = "opacity 500ms ease";
        canvas.style.opacity = "0";
        setTimeout(() => { detenido = true; cancelarCuadro(); }, 600);
        break;
    }
  }

  function redimensionar() {
    if (!iniciado) return;
    dimensionar();
    seguro(def.redimensionar, e);
    geometriaCompleta();
  }

  // ---- bucle ----
  function pedirCuadro() {
    if (!raf && iniciado && !e.pausado && !document.hidden && !detenido) { ultimo = 0; marcaFps = 0; cuadros = 0; raf = requestAnimationFrame(cuadro); }
  }
  function cancelarCuadro() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /** Pausa u oculto: el reacomodo salta al final y el bucle para. */
  function detener() {
    maquina.terminar();
    cancelarCuadro();
    marcarFps(0);
  }

  function cuadro(ts) {
    raf = 0;
    if (e.pausado || document.hidden || detenido) return;
    raf = requestAnimationFrame(cuadro);
    const fps = Math.min(def.fps ?? 30, fpsMax);
    if (ultimo && ts - ultimo < 1000 / fps - 2) return;
    const dt = congelar ? 0 : ultimo ? Math.min(0.1, (ts - ultimo) / 1000) : 1 / fps;
    if (!congelar) reloj += ultimo ? Math.min(0.25, (ts - ultimo) / 1000) : 1 / fps;
    ultimo = ts;

    avanzar(ts);
    const objNoche = e.reacciones.hora ? curvaNoche(hora) : 0;
    e.noche += (objNoche - e.noche) * (1 - Math.exp(-dt / TAU_NOCHE));
    if (Math.abs(objNoche - e.noche) < 0.001) e.noche = objNoche;
    recalcularPaleta(false);
    e.sonido = objetivoSonido > e.sonido ? objetivoSonido : e.sonido + (objetivoSonido - e.sonido) * (1 - Math.exp(-dt / TAU_SONIDO));
    if (e.sonido < 0.001 && objetivoSonido === 0) e.sonido = 0;

    const antes = ganchos ? performance.now() : 0;
    seguro(def.cuadro, e, congelar ? T_CONGELADO : reloj, dt);
    if (r.etapa === "fundido" && tanda?.foto) dibujarFundido(ctx, r, tanda.foto.canvas);
    ganchos?.cuadro?.(ts, performance.now() - antes);

    if (!listoEnviado && !saliendo) {
      listoEnviado = true;
      canvas.style.opacity = "1";
      enviar({ tipo: "listo" });
    }
    cuadros++;
    if (!marcaFps) marcaFps = ts;
    else if (ts - marcaFps >= 1000) {
      marcarFps(Math.round((cuadros * 1000) / (ts - marcaFps)));
      cuadros = 0; marcaFps = ts;
    }
  }

  // ---- arranque ----
  addEventListener("resize", () => { clearTimeout(redimensionar.timer); redimensionar.timer = setTimeout(redimensionar, 50); });
  document.addEventListener("visibilitychange", () => (document.hidden ? detener() : pedirCuadro()));
  raiz.dataset.etapa = "quieto";

  if (modo === "escritorio") {
    window.chrome.webview.addEventListener("message", (ev) => procesar(ev.data));
    enviar({ tipo: "hola" });
  } else if (modo === "vista-previa") {
    addEventListener("message", (ev) => { if (ev.source === window.parent) procesar(ev.data); });
    enviar({ tipo: "hola" });
  } else {
    import("./demo.js").then((d) => d.iniciarDemo({ procesar, params, e, dpr: pH(), ganchos, manifiesto: def.manifiesto }))
      .catch((err) => error(err?.message ?? err));
  }
  return e;
}
