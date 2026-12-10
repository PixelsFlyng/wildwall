// Lógica pura de la interfaz (sin DOM): capas, coordenadas, mensajes de la vista previa. La prueban ui-*.test.js.

export const esHexValido = (s) => typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);

/** Nombre del fondo en el idioma pedido (siempre texto; la interfaz lo muestra con textContent). */
export function nombreFondo(f, idioma) {
  const n = f?.manifiesto?.nombre;
  const v = n && (n[idioma] || n.es || n.en);
  return typeof v === "string" && v ? v : String(f?.id ?? "");
}

/** Nombre escrito por el usuario: sin caracteres de control, de 1 a 40. Devuelve null si no sirve. */
export function nombreValido(texto) {
  const s = String(texto ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return s.length >= 1 && s.length <= 40 ? s : null;
}

export function horaATexto(min) {
  const m = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// ---------- Capas (F5) ----------

/** Capa nueva de un tipo con los valores por defecto del esquema. */
export function capaNueva(esquema, tipo) {
  const capa = { tipo, visible: esquema.comunes.visible.defecto };
  for (const [clave, def] of Object.entries(esquema.tipos[tipo].props)) capa[clave] = def.defecto;
  return capa;
}

/** Las capas de un fondo nuevo (F5): fondo papel, terreno, borde costa, olas, puntos y reacciones. */
export function capasPorDefecto(esquema) {
  return ["fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones"].map((t) => capaNueva(esquema, t));
}

export const contarTipo = (capas, tipo) => capas.filter((c) => c.tipo === tipo).length;

/** null si se puede agregar; "tope" (máximo general) o "tipo" (máximo de ese tipo). */
export function motivoNoAgregar(capas, tipo, esquema) {
  if (!esquema.tipos[tipo]) return "tipo";
  if (capas.length >= esquema.maxCapas) return "tope";
  if (contarTipo(capas, tipo) >= esquema.tipos[tipo].max) return "tipo";
  return null;
}

/** → {capas, indice} con la capa nueva (el fondo va primero, el resto al final), o {error}. */
export function agregarCapa(capas, tipo, esquema) {
  const error = motivoNoAgregar(capas, tipo, esquema);
  if (error) return { error };
  const nueva = capaNueva(esquema, tipo);
  if (tipo === "fondo") return { capas: [nueva, ...capas], indice: 0 };
  return { capas: [...capas, nueva], indice: capas.length };
}

export function quitarCapa(capas, i) {
  if (!Number.isInteger(i) || i < 0 || i >= capas.length) return { capas, indice: Math.min(i, capas.length - 1) };
  const nuevas = capas.filter((_, k) => k !== i);
  return { capas: nuevas, indice: Math.min(i, nuevas.length - 1) };
}

/** Sube (delta -1) o baja (+1) una capa. Fuera de rango, no cambia nada. */
export function moverCapa(capas, i, delta) {
  const j = i + delta;
  if (!Number.isInteger(i) || i < 0 || i >= capas.length || j < 0 || j >= capas.length) return { capas, indice: i };
  const nuevas = capas.slice();
  [nuevas[i], nuevas[j]] = [nuevas[j], nuevas[i]];
  return { capas: nuevas, indice: j };
}

export function alternarVisible(capas, i) {
  return capas.map((c, k) => (k === i ? { ...c, visible: !c.visible } : c));
}

/** Deshacer y rehacer por instantáneas. confirmar() guarda el estado anterior si algo cambió. */
export function crearHistorial(inicial, tope = 50) {
  const copia = (x) => JSON.stringify(x);
  let actual = copia(inicial);
  const deshacer = [];
  const rehacer = [];
  return {
    confirmar(valor) {
      const s = copia(valor);
      if (s === actual) return false;
      deshacer.push(actual);
      if (deshacer.length > tope) deshacer.shift();
      rehacer.length = 0;
      actual = s;
      return true;
    },
    reiniciar(valor) { actual = copia(valor); deshacer.length = 0; rehacer.length = 0; },
    deshacer() {
      if (!deshacer.length) return null;
      rehacer.push(actual);
      actual = deshacer.pop();
      return JSON.parse(actual);
    },
    rehacer() {
      if (!rehacer.length) return null;
      deshacer.push(actual);
      actual = rehacer.pop();
      return JSON.parse(actual);
    },
    get puedeDeshacer() { return deshacer.length > 0; },
    get puedeRehacer() { return rehacer.length > 0; },
  };
}

// ---------- Config (F6) ----------

/** Mezcla un cambio parcial de config en otro (valores y reacciones se combinan; el resto reemplaza). */
export function mezclarConfig(base, cambio) {
  const r = { ...base };
  for (const [k, v] of Object.entries(cambio ?? {})) {
    if ((k === "valores" || k === "reacciones") && v && typeof v === "object") r[k] = { ...(base?.[k] ?? {}), ...v };
    else r[k] = v;
  }
  return r;
}

/** Semilla entera 0..2147483647 desde un texto o número; null si no sirve. */
export function semillaValida(x) {
  if (typeof x === "string" && x.trim() === "") return null;
  const n = Number(x);
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= 2147483647 ? n : null;
}

// ---------- Vista previa (F2, modo "vista-previa") ----------

/** Rect en px CSS de la escena → px físicos del monitor (enteros). */
export function rectAFisico(r, escala) {
  return { x: Math.round(r.x * escala), y: Math.round(r.y * escala), w: Math.round(r.w * escala), h: Math.round(r.h * escala) };
}

/** Punto del mouse (px de la interfaz) → px físicos del monitor, dado el rect en pantalla de la escena escalada. */
export function puntoAFisico(clientX, clientY, rectEscena, anchoCss, escala) {
  const k = rectEscena.width / anchoCss; // factor del transform: scale()
  if (!(k > 0)) return { x: 0, y: 0 };
  return {
    x: Math.round(((clientX - rectEscena.left) / k) * escala),
    y: Math.round(((clientY - rectEscena.top) / k) * escala),
  };
}

/** Acota un rect (px CSS) dentro de una escena. */
export function acotarRect(r, ancho, alto, minW = 1, minH = 1) {
  const w = Math.max(minW, Math.min(r.w, ancho));
  const h = Math.max(minH, Math.min(r.h, alto));
  return { x: Math.max(0, Math.min(r.x, ancho - w)), y: Math.max(0, Math.min(r.y, alto - h)), w, h };
}

/** Íconos de prueba: 8 en una columna a la izquierda (px CSS de la escena). */
export function iconosDePrueba(n = 8) {
  return Array.from({ length: n }, (_, i) => ({ x: 24, y: 24 + i * 100, w: 76, h: 88 }));
}

export function ventanaDePrueba(ancho, alto) {
  const w = Math.min(520, Math.round(ancho * 0.4)), h = Math.min(340, Math.round(alto * 0.4));
  return { x: Math.round(ancho * 0.5), y: Math.round(alto * 0.25), w, h };
}

export function mensajeIniciar({ idioma, pantalla, config, hora, iconos, ventanas, capas, recursos }) {
  const m = { tipo: "iniciar", v: 2, modo: "vista-previa", idioma, pantalla, fpsMax: 30, calidad: 0.5, config, paletaNoche: null, hora, iconos, ventanas };
  if (capas) m.capas = capas;
  if (recursos) m.recursos = recursos;
  return m;
}

export const mensajeRects = (tipo, rects) => ({ tipo, rects });
/** ventanas (V1): arrastrando es true mientras se mueve o se agranda la ventana de prueba. */
export const mensajeVentanas = (rects, arrastrando) => ({ tipo: "ventanas", rects, arrastrando: arrastrando === true });
/** idioma (V1): solo es o en; otro valor → null (no se manda). */
export const mensajeIdioma = (idioma) => (idioma === "es" || idioma === "en" ? { tipo: "idioma", idioma } : null);
export const mensajePuntero = (x, y, dentro) => ({ tipo: "puntero", x, y, dentro: !!dentro });
export const mensajeClic = (x, y) => ({ tipo: "clic", x, y });
export const mensajeHora = (minutos) => ({ tipo: "hora", minutos: Math.max(0, Math.min(1439, Math.round(minutos))) });
export const mensajeSonido = (nivel) => ({ tipo: "sonido", nivel: Math.max(0, Math.min(1, nivel)) });
export const mensajeConfig = (config) => ({ tipo: "config", config, paletaNoche: null });
export const mensajeCapas = (capas) => ({ tipo: "capas", capas });

/** Solo se aceptan hola, listo y error con su forma (lo demás se ignora). */
export function mensajeDelFondo(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  if (d.tipo === "hola" || d.tipo === "listo") return { tipo: d.tipo };
  if (d.tipo === "error") return { tipo: "error", texto: typeof d.texto === "string" ? d.texto.slice(0, 200) : "" };
  return null;
}

/** Nivel de sonido de prueba (senoidal 0..1) según el tiempo en ms. */
export const nivelDePrueba = (ms) => 0.5 + 0.5 * Math.sin(ms / 400);

// ---------- Barra lateral: estado y rendimiento (C27) ----------

/** fps válido para mostrar: entero de 1 a 1000; si no, null. */
const fpsMostrable = (fps) => (Number.isInteger(fps) && fps >= 1 && fps <= 1000 ? fps : null);

/** Texto del estado del fondo: "Corriendo · 24 fps", "Modo ahorro · 20 fps", "En pausa" (o sin fps si no se conocen). */
export function textoEstado({ fps, enAhorro, pausado } = {}, t) {
  if (pausado === true) return t("nav.enPausa");
  const n = fpsMostrable(fps);
  if (enAhorro === true) return n === null ? t("nav.ahorroSinFps") : t("nav.ahorro", { fps: n });
  return n === null ? t("nav.corriendoSinFps") : t("nav.corriendo", { fps: n });
}

/** Color del punto del estado: "pausa", "ahorro" u "ok". */
export const puntoEstado = ({ enAhorro, pausado } = {}) => (pausado === true ? "pausa" : enAhorro === true ? "ahorro" : "ok");

/** Datos del evento "rendimiento" (V4) validados; null si no tienen la forma. */
export function rendimientoValido(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  if (!(d.fps === null || (Number.isInteger(d.fps) && d.fps >= 0 && d.fps <= 1000))) return null;
  if (typeof d.enAhorro !== "boolean" || typeof d.pausado !== "boolean") return null;
  return { fps: d.fps, enAhorro: d.enAhorro, pausado: d.pausado };
}

/**
 * Lo que el Estado le aporta a la línea de estado. `pausado` es la pausa real (manual o del sistema: maximizada,
 * pantalla completa, sesión bloqueada); si un host viejo no la manda, se sigue a la pausa manual cuando esta cambia.
 */
export function infoDeEstado(info, est, manualAntes) {
  const r = { ...info, enAhorro: est?.enAhorro === true };
  if (est?.fps === null || Number.isInteger(est?.fps)) r.fps = est.fps;
  const manual = est?.pausaManual === true;
  if (typeof est?.pausado === "boolean") r.pausado = est.pausado;
  else if (manual !== manualAntes) r.pausado = manual;
  return r;
}

// ---------- Miniaturas (C25) ----------

/** vista de miniatura.capturar (V4): innerWidth/innerHeight en px CSS, enteros 200..10000; null si no sirve. */
export function vistaCaptura(ancho, alto) {
  const a = Math.round(Number(ancho)), h = Math.round(Number(alto));
  const ok = (n) => Number.isInteger(n) && n >= 200 && n <= 10000;
  return ok(a) && ok(h) ? { ancho: a, alto: h } : null;
}
