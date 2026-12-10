// Validación de los mensajes que llegan al fondo (F2 con los cambios de V1) y curva día-noche. Funciones puras, sin DOM.
import { esHex } from "../../comun/color.js";

export const MAX_ICONOS = 500;
export const MAX_VENTANAS = 64;
const LIMITE = 100000;
const MAX_MARCAS = 8;
const CLAVE = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
const RECURSOS = /^\.\.\/u-[0-9a-f]{8}\/$/;
const MARCA = /^[a-z][a-z0-9-]{0,23}$/;
const INVALIDO = Symbol("invalido");

const esObjeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v, min = -LIMITE, max = LIMITE) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

function rects(arr, tope) {
  if (!Array.isArray(arr) || arr.length > tope) return null;
  const salida = [];
  for (const r of arr) {
    if (!esObjeto(r) || !num(r.x) || !num(r.y) || !num(r.w, 0) || !num(r.h, 0)) return null;
    salida.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
  }
  return salida;
}

/** Islas de varios íconos (V1, preparado para la v5). null si no vinieron; INVALIDO si algo no cumple. */
function islas(arr, cantidad) {
  if (arr === undefined || arr === null) return null;
  if (!Array.isArray(arr) || arr.length > MAX_ICONOS) return INVALIDO;
  const usados = new Set();
  const salida = [];
  for (const isla of arr) {
    if (!esObjeto(isla) || !Array.isArray(isla.iconos) || isla.iconos.length === 0) return INVALIDO;
    for (const i of isla.iconos) {
      if (!Number.isInteger(i) || i < 0 || i >= cantidad || usados.has(i)) return INVALIDO;
      usados.add(i);
    }
    const marcas = isla.marcas ?? [];
    if (!Array.isArray(marcas) || marcas.length > MAX_MARCAS || !marcas.every((m) => typeof m === "string" && MARCA.test(m))) return INVALIDO;
    salida.push({ iconos: [...isla.iconos], marcas: [...marcas] });
  }
  return salida;
}

function paleta5(p) {
  return Array.isArray(p) && p.length === 5 && p.every(esHex) ? p.map((c) => c.toLowerCase()) : null;
}

/** ConfigFondo + paletaNoche. Devuelve null si algo no cumple. */
function config(c, noche) {
  if (!esObjeto(c) || !num(c.semilla, 0, 2147483647)) return null;
  const paleta = paleta5(c.paleta);
  if (!paleta || !esObjeto(c.valores) || !esObjeto(c.reacciones)) return null;
  const claves = Object.keys(c.valores);
  if (claves.length > 32) return null;
  const valores = {};
  for (const k of claves) {
    if (!CLAVE.test(k) || !num(c.valores[k], -1e6, 1e6)) return null;
    valores[k] = c.valores[k];
  }
  const r = c.reacciones;
  const reacciones = { puntero: r.puntero === true, clic: r.clic === true, hora: r.hora === true, sonido: r.sonido === true };
  let paletaNoche = null;
  if (noche !== undefined && noche !== null) {
    paletaNoche = paleta5(noche);
    if (!paletaNoche) return null;
  }
  return { semilla: Math.floor(c.semilla), paleta, valores, reacciones, paletaNoche };
}

/**
 * Valida y copia un mensaje del host (o de la interfaz, en la vista previa).
 * Devuelve el mensaje limpio, o null si no corresponde: tipo desconocido, arrays de más,
 * números no finitos o colores inválidos. Los campos de más se ignoran.
 */
export function validarMensaje(m) {
  if (!esObjeto(m) || typeof m.tipo !== "string") return null;
  switch (m.tipo) {
    case "iniciar": {
      if (m.v !== 1 && m.v !== 2) return null;
      if (m.modo !== "escritorio" && m.modo !== "vista-previa") return null;
      const p = m.pantalla;
      if (!esObjeto(p) || !num(p.ancho, 1) || !num(p.alto, 1) || !num(p.escala, 0.1, 10)) return null;
      if (!num(m.fpsMax) || !num(m.calidad) || !num(m.hora, 0, 1439)) return null;
      const cfg = config(m.config, m.paletaNoche ?? m.config?.paletaNoche);
      const ic = rects(m.iconos ?? [], MAX_ICONOS), ve = rects(m.ventanas ?? [], MAX_VENTANAS);
      if (!cfg || !ic || !ve) return null;
      if (m.recursos != null && !(typeof m.recursos === "string" && RECURSOS.test(m.recursos))) return null;
      if (m.capas != null && !esObjeto(m.capas)) return null;
      return {
        tipo: "iniciar", modo: m.modo, idioma: m.idioma === "en" ? "en" : "es",
        pantalla: { ancho: p.ancho, alto: p.alto, escala: p.escala },
        fpsMax: acotar(Math.round(m.fpsMax), 10, 30), calidad: acotar(m.calidad, 0.5, 1),
        config: cfg, hora: Math.floor(m.hora), iconos: ic, ventanas: ve,
        capas: m.capas ?? null, recursos: m.recursos ?? null,
      };
    }
    case "iconos": {
      const r = rects(m.rects, MAX_ICONOS);
      if (!r) return null;
      const is = islas(m.islas, r.length);
      if (is === INVALIDO || (m.arrastrando !== undefined && typeof m.arrastrando !== "boolean")) return null;
      return { tipo: "iconos", rects: r, islas: is, arrastrando: m.arrastrando === true };
    }
    case "ventanas": {
      const r = rects(m.rects, MAX_VENTANAS);
      if (!r || (m.arrastrando !== undefined && typeof m.arrastrando !== "boolean")) return null;
      return { tipo: "ventanas", rects: r, arrastrando: m.arrastrando === true };
    }
    case "idioma":
      return m.idioma === "es" || m.idioma === "en" ? { tipo: "idioma", idioma: m.idioma } : null;
    case "puntero":
      return num(m.x) && num(m.y) && typeof m.dentro === "boolean" ? { tipo: "puntero", x: m.x, y: m.y, dentro: m.dentro } : null;
    case "clic":
      return num(m.x) && num(m.y) ? { tipo: "clic", x: m.x, y: m.y } : null;
    case "hora":
      return num(m.minutos, 0, 1439) ? { tipo: "hora", minutos: m.minutos } : null;
    case "sonido":
      return num(m.nivel) ? { tipo: "sonido", nivel: acotar(m.nivel, 0, 1) } : null;
    case "config": {
      const cfg = config(m.config, m.paletaNoche ?? m.config?.paletaNoche);
      return cfg && { tipo: "config", config: cfg };
    }
    case "capas":
      return esObjeto(m.capas) ? { tipo: "capas", capas: m.capas } : null;
    case "rendimiento":
      return num(m.fpsMax) && num(m.calidad)
        ? { tipo: "rendimiento", fpsMax: acotar(Math.round(m.fpsMax), 10, 30), calidad: acotar(m.calidad, 0.5, 1) } : null;
    case "pausa":
      return typeof m.pausado === "boolean" ? { tipo: "pausa", pausado: m.pausado } : null;
    case "salir":
      return { tipo: "salir" };
    default:
      return null;
  }
}

/** ¿Entre dos juegos de valores solo cambió `borde`? (se aplica en vivo, sin rearmar la geometría) */
export function soloBorde(a, b) {
  const claves = new Set([...Object.keys(a), ...Object.keys(b)]);
  claves.delete("borde");
  return [...claves].every((k) => a[k] === b[k]);
}

/** Objetivo de `noche` (0..1) para una hora en minutos: 1 de 20:30 a 5:30, 0 de 7:30 a 18:30, rampas coseno entre medio. */
export function curvaNoche(minutos) {
  const m = ((minutos % 1440) + 1440) % 1440;
  const rampa = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k); // 0 → 1
  if (m >= 450 && m <= 1110) return 0;
  if (m > 1110 && m < 1230) return rampa((m - 1110) / 120);
  if (m >= 1230 || m <= 330) return 1;
  return 1 - rampa((m - 330) / 120);
}
