// Host de mentira para probar la interfaz en un navegador (python -m http.server -d app → /web/ui/index.html).
// Responde en memoria con resultados plausibles. ?idioma=en fuerza inglés; ?hostil=1 suma un fondo con un nombre malicioso; ?pausaSistema=1 simula la pausa del sistema.
// El idioma elegido en Ajustes queda en localStorage ("ww-sim-idioma"); emite "rendimiento" cada 2 s si cambió.
import esquema from "../comun/esquema-capas.json" with { type: "json" };
import { capasPorDefecto } from "./logica.js";

const FABRICA = ["mapa-antiguo", "carta-nautica", "archipielago-neon", "arena-zen", "pradera-acuarela", "cosmos", "retro", "multicolor", "playa", "rompecabezas", "planeta-rojo", "terminal", "circuito"];
const NOMBRES = {
  "mapa-antiguo": { es: "Mapa antiguo", en: "Old map" },
  "carta-nautica": { es: "Carta náutica", en: "Nautical chart" },
  "archipielago-neon": { es: "Archipiélago neón", en: "Neon archipelago" },
  "arena-zen": { es: "Jardín de arena zen", en: "Zen sand garden" },
  "pradera-acuarela": { es: "Pradera en acuarela", en: "Watercolor meadow" },
  "cosmos": { es: "Cosmos", en: "Cosmos" },
  "retro": { es: "Retro de videojuegos", en: "Retro arcade" },
  "multicolor": { es: "Multicolor", en: "Multicolor" },
  "playa": { es: "Playa", en: "Beach" },
  "rompecabezas": { es: "Rompecabezas", en: "Jigsaw" },
  "planeta-rojo": { es: "Planeta rojo", en: "Red planet" },
  "terminal": { es: "Terminal", en: "Terminal" },
  "circuito": { es: "Circuito", en: "Circuit board" },
};
const PALETA_CAPAS = ["#0b0712", "#1c1030", "#f0128e", "#18e0ff", "#f5f0ff"];
const MANIFIESTO_BASE = {
  tipo: "programado", descripcion: { es: "", en: "" }, autor: "Wildwall", base: null, paletas: [], grupos: [],
  reacciones: { puntero: true, clic: true, hora: true, sonido: false },
};

const hex8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
const semilla = () => crypto.getRandomValues(new Uint32Array(1))[0] % 2147483647;
const copia = (x) => JSON.parse(JSON.stringify(x));
const texto2 = (v, def) => (typeof v === "string" ? { es: v, en: v } : v && typeof v === "object" ? { es: String(v.es ?? v.en ?? def), en: String(v.en ?? v.es ?? def) } : { es: def, en: def });

async function cargarManifiesto(id) {
  try {
    const r = await fetch(new URL(`../fondos/${id}/manifest.json`, import.meta.url));
    if (!r.ok) throw new Error("sin manifiesto");
    const m = await r.json();
    return {
      ...MANIFIESTO_BASE, ...m,
      nombre: texto2(m.nombre, id), descripcion: texto2(m.descripcion, ""),
      paletas: (m.paletas ?? []).map((p) => ({ ...p, nombre: texto2(p.nombre, "") })),
      grupos: (m.grupos ?? []).map((g) => ({ ...g, nombre: texto2(g.nombre, ""), controles: (g.controles ?? []).map((c) => ({ ...c, nombre: texto2(c.nombre, c.clave) })) })),
      reacciones: { ...MANIFIESTO_BASE.reacciones, ...(m.reacciones ?? {}) },
    };
  } catch {
    // El fondo todavía no tiene manifiesto: uno mínimo para poder probar la interfaz.
    return { ...MANIFIESTO_BASE, nombre: NOMBRES[id], paletas: [{ nombre: texto2("Base", ""), colores: PALETA_CAPAS, noche: null }] };
  }
}

function configPorDefecto(m) {
  const valores = {};
  for (const g of m.grupos) for (const c of g.controles) valores[c.clave] = c.defecto;
  const r = m.reacciones ?? {};
  return {
    semilla: semilla(), paleta: m.paletas[0]?.colores ?? PALETA_CAPAS, valores,
    reacciones: { puntero: r.puntero === true, clic: r.clic === true, hora: r.hora === true, sonido: r.sonido === true },
  };
}

export async function crearTransporteSimulado() {
  const params = new URLSearchParams(location.search);
  const valido = (x) => x === "es" || x === "en";
  const leerGuardado = () => { try { return localStorage.getItem("ww-sim-idioma"); } catch { return null; } };
  const guardado = leerGuardado();
  let idiomaElegido = valido(params.get("idioma")) ? params.get("idioma") : valido(guardado) ? guardado : null;
  const idioma = () => idiomaElegido ?? (navigator.language.toLowerCase().startsWith("es") ? "es" : "en");
  const urlFondos = new URL("../fondos/", import.meta.url).href;
  let oyente = () => {};

  const fondos = [];
  for (const id of FABRICA) {
    const m = await cargarManifiesto(id);
    fondos.push({ id, origen: "fabrica", manifiesto: m, entrada: `${id}/index.html`, recursos: null, miniatura: `${id}/miniatura.png`, config: configPorDefecto(m) });
  }
  const capasDe = new Map();
  const nuevoPropio = (nombre, tipo, base, idFijo) => {
    const id = idFijo ?? `u-${hex8()}`;
    const m = { ...(base ? copia(base.manifiesto) : { ...MANIFIESTO_BASE, paletas: [], reacciones: { puntero: true, clic: true, hora: true, sonido: true } }),
      tipo, nombre: texto2(nombre, id), autor: "Wildwall", base: base?.id ?? null };
    const f = { id, origen: "propio", manifiesto: m, entrada: base ? base.entrada : "_capas/index.html", recursos: tipo === "capas" ? `../${id}/` : null, miniatura: null,
      config: base ? { ...copia(base.config), semilla: semilla() } : { ...configPorDefecto(m), paleta: PALETA_CAPAS } };
    if (tipo === "capas") capasDe.set(id, { formato: "wildwall-capas", v: 1, capas: capasPorDefecto(esquema) });
    fondos.push(f);
    return id;
  };
  if (params.get("hostil") === "1") nuevoPropio("<img src=x onerror=alert(1)>\"'", "capas", null, "u-00000001");

  const general = { fpsMax: 30, calidad: 1, ahorro: false, ahorroConBateria: true };
  const monitores = [
    { id: "m-1a2b3c4d", numero: 1, ancho: 1920, alto: 1080, escala: 1.25, principal: true, fondo: "mapa-antiguo", rotacion: { activa: false, fondos: [], minutos: 15 }, pausado: false },
    { id: "m-5e6f7a8b", numero: 2, ancho: 2560, alto: 1440, escala: 1, principal: false, fondo: "archipielago-neon", rotacion: { activa: false, fondos: [], minutos: 15 }, pausado: false },
  ];
  let arranque = false;
  let horaSimulada = null;
  let pausaManual = false;
  const pausaSistema = params.get("pausaSistema") === "1"; // como una ventana maximizada
  const enAhorro = () => general.ahorro === true;
  const fps = () => (pausaManual || pausaSistema ? 0 : enAhorro() ? 20 : 24);

  const estado = () => ({
    idioma: idioma(), version: "2.0.0", urlFondos, monitores: copia(monitores), general: { ...general, idioma: idiomaElegido }, arranque, horaSimulada, fondos: copia(fondos),
    pausaManual, pausado: pausaManual || pausaSistema, enAhorro: enAhorro(), fps: fps(),
  });
  const buscar = (id) => fondos.find((f) => f.id === id);
  const cambio = () => setTimeout(() => oyente({ evento: "estado", datos: estado() }), 0);
  const bien = (datos) => ({ ok: true, datos });
  const mal = (error) => ({ ok: false, error });

  function atender(accion, d = {}) {
    switch (accion) {
      case "estado": return bien(estado());
      case "fondo.aplicar":
        if (!buscar(d.fondo)) return mal("fondo.noExiste");
        for (const m of monitores) if (d.monitor === "todos" || d.monitor === m.id) m.fondo = d.fondo;
        cambio(); return bien();
      case "fondo.config": {
        const f = buscar(d.fondo); if (!f) return mal("fondo.noExiste");
        const c = d.config ?? {};
        if (Number.isInteger(c.semilla)) f.config.semilla = c.semilla;
        if (Array.isArray(c.paleta) && c.paleta.length === 5) f.config.paleta = c.paleta;
        if (c.valores) Object.assign(f.config.valores, c.valores);
        if (c.reacciones) Object.assign(f.config.reacciones, c.reacciones);
        cambio(); return bien(copia(f.config));
      }
      case "fondo.nuevo": { const id = nuevoPropio(d.nombre, "capas"); cambio(); return bien({ fondo: id }); }
      case "fondo.duplicar": {
        const f = buscar(d.fondo); if (!f) return mal("fondo.noExiste");
        const n = texto2(f.manifiesto.nombre, f.id), nombre = { es: n.es + " (copia)", en: n.en + " (copy)" };
        const id = f.origen === "fabrica" ? nuevoPropio(nombre, "variante", f) : nuevoPropio(nombre, f.manifiesto.tipo, f);
        if (capasDe.has(f.id)) capasDe.set(id, copia(capasDe.get(f.id)));
        cambio(); return bien({ fondo: id });
      }
      case "fondo.renombrar": {
        const f = buscar(d.fondo); if (!f) return mal("fondo.noExiste");
        if (f.origen === "fabrica") return mal("fondo.noEditable");
        f.manifiesto.nombre = texto2(d.nombre, f.id); cambio(); return bien();
      }
      case "fondo.borrar": {
        const i = fondos.findIndex((f) => f.id === d.fondo);
        if (i < 0) return mal("fondo.noExiste");
        if (fondos[i].origen === "fabrica") return mal("fondo.noEditable");
        fondos.splice(i, 1);
        for (const m of monitores) { if (m.fondo === d.fondo) m.fondo = "mapa-antiguo"; m.rotacion.fondos = m.rotacion.fondos.filter((x) => x !== d.fondo); }
        cambio(); return bien();
      }
      case "fondo.importar": case "fondo.exportar": case "plantilla.guardar": case "imagen.agregar": return mal("cancelado");
      case "capas.leer": return capasDe.has(d.fondo) ? bien({ capas: copia(capasDe.get(d.fondo)) }) : mal("fondo.noEditable");
      case "capas.guardar": {
        if (!capasDe.has(d.fondo)) return mal("fondo.noEditable");
        const c = Array.isArray(d.capas) ? { formato: "wildwall-capas", v: 1, capas: d.capas } : d.capas;
        if (!c || !Array.isArray(c.capas) || c.capas.length > esquema.maxCapas) return mal("capas.invalidas");
        capasDe.set(d.fondo, copia(c)); return bien({ capas: copia(c) });
      }
      case "miniatura.capturar": return bien();
      case "general.guardar": {
        const g = { ...(d.general ?? {}) };
        if ("idioma" in g) {
          if (g.idioma !== null && !valido(g.idioma)) return mal("datos.invalidos");
          idiomaElegido = g.idioma;
          try { if (g.idioma) localStorage.setItem("ww-sim-idioma", g.idioma); else localStorage.removeItem("ww-sim-idioma"); } catch { /* sin almacenamiento: dura hasta recargar */ }
          delete g.idioma;
        }
        Object.assign(general, g); cambio(); return bien({ ...general, idioma: idiomaElegido });
      }
      case "pausa.cambiar":
        if (typeof d.pausado !== "boolean") return mal("datos.invalidos");
        pausaManual = d.pausado; cambio(); return bien({ pausado: pausaManual });
      case "arranque.cambiar": arranque = !!d.activo; cambio(); return bien({ activo: arranque });
      case "rotacion.guardar": {
        const m = monitores.find((x) => x.id === d.monitor); if (!m) return mal("datos.invalidos");
        m.rotacion = { activa: !!d.rotacion?.activa, fondos: (d.rotacion?.fondos ?? []).slice(0, 20), minutos: Math.max(1, Math.min(1440, Number(d.rotacion?.minutos) || 15)) };
        cambio(); return bien(copia(m.rotacion));
      }
      case "hora.simular": horaSimulada = d.minutos ?? null; cambio(); return bien();
      case "carpeta.abrir": return bien();
      default: return mal("accion.invalida");
    }
  }

  // Como el host: cada 2 s, y solo si algo cambió.
  let ultimoRendimiento = "";
  setInterval(() => {
    const datos = { fps: fps(), enAhorro: enAhorro(), pausado: pausaManual || pausaSistema };
    const clave = JSON.stringify(datos);
    if (clave === ultimoRendimiento) return;
    ultimoRendimiento = clave;
    oyente({ evento: "rendimiento", datos });
  }, 2000);

  return {
    enviar(m) {
      const r = atender(m.accion, m.datos);
      setTimeout(() => oyente({ id: m.id, ...r }), 0);
    },
    alRecibir(fn) { oyente = fn; },
  };
}
