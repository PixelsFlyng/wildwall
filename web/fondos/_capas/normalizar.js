// Normaliza un capas.json (F5) con esquema-capas.json: las mismas reglas que Wildwall.Datos en C#.
// Pura y sin DOM, para poder probarla en Node.

/** Nombre válido de una imagen de un fondo de capas. */
export const IMAGEN = /^img\/[a-z0-9-]{1,40}\.(png|webp|jpg)$/;

const esObjeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Valor de una prop según su definición: tipo equivocado o ausente → defecto; fuera de rango → acotado. */
export function valorProp(def, v, imagenes = null) {
  switch (def.t) {
    case "numero":
      return typeof v === "number" && Number.isFinite(v) ? acotar(v, def.min, def.max) : def.defecto;
    case "entero":
      return typeof v === "number" && Number.isFinite(v) ? acotar(Math.round(v), def.min, def.max) : def.defecto;
    case "color":
      return typeof v === "number" && Number.isFinite(v) ? acotar(Math.round(v), 0, 4) : def.defecto;
    case "bool":
      return typeof v === "boolean" ? v : def.defecto;
    case "opcion":
      return typeof v === "string" && def.opciones.includes(v) ? v : def.defecto;
    case "imagen":
      return typeof v === "string" && IMAGEN.test(v) && (!imagenes || imagenes.has(v)) ? v : null;
    default:
      return def.defecto ?? null;
  }
}

/** Capa nueva de un tipo con todos sus valores por defecto. */
export function capaPorDefecto(esquema, tipo) {
  return normalizarCapa(esquema, { tipo });
}

function normalizarCapa(esquema, c, imagenes = null) {
  const props = { ...esquema.comunes, ...esquema.tipos[c.tipo].props };
  const salida = { tipo: c.tipo };
  for (const [clave, def] of Object.entries(props)) salida[clave] = valorProp(def, tiene(c, clave) ? c[clave] : undefined, imagenes);
  return salida;
}

/**
 * Devuelve {formato, v, capas} normalizado, o null si se rechaza entero
 * (formato distinto, `capas` que no es lista o más capas que `maxCapas`).
 * Tipo desconocido → la capa se descarta; más capas de un tipo que su máximo → se descartan las de más;
 * prop desconocida → se descarta. `imagenes` (Set opcional): las que existen en la carpeta del fondo.
 */
export function normalizarCapas(json, esquema, { imagenes = null } = {}) {
  if (!esObjeto(json) || json.formato !== "wildwall-capas" || !Array.isArray(json.capas)) return null;
  if (json.capas.length > esquema.maxCapas) return null;
  const cuenta = {};
  const capas = [];
  for (const c of json.capas) {
    if (!esObjeto(c) || typeof c.tipo !== "string" || !tiene(esquema.tipos, c.tipo)) continue;
    cuenta[c.tipo] = (cuenta[c.tipo] ?? 0) + 1;
    if (cuenta[c.tipo] > esquema.tipos[c.tipo].max) continue;
    capas.push(normalizarCapa(esquema, c, imagenes));
  }
  return { formato: "wildwall-capas", v: 1, capas };
}

/** Las capas de un fondo nuevo (F5): fondo papel, terreno, borde costa, olas en el agua, puntos y reacciones. */
export function capasPorDefecto(esquema) {
  return {
    formato: "wildwall-capas", v: 1,
    capas: ["fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones"].map((t) => capaPorDefecto(esquema, t)),
  };
}
