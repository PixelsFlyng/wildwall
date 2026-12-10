// Esqueleto de un fondo de fábrica con islas (W2): resuelve lo común (valores, bases horneadas de día y de
// noche, decoraciones que salen y llegan por zonas, capa liviana en "crecer" y borde con su alfa por zona).
// El fondo pone el dibujo. Ver ejemplo-islas.js.
import { crearFondo, crearCapa, crearAzar, islaPx, tocaZona, dentroZona, alfaDeco, mascaraZonas, enmascarar, recortarZonas, enNucleo } from "./wildwall.js";
import { juntarCajas } from "./reacomodo.js";
import { mezclar } from "../../comun/color.js";

const PRESUPUESTO_MS = 8, TOPE_DECO = 2000;
const parejo = (k) => k * k * (3 - 2 * k);
const tocan = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
const cajaDeco = (d) => ({ x: d.x - d.rad, y: d.y - d.rad, w: 2 * d.rad, h: 2 * d.rad });
/** A px enteros y las que se tocan unidas: una caja por decoración pintaba la base decenas de veces (P2). */
const cajasJuntas = (cajas) => juntarCajas(cajas.map((c) => {
  const x = Math.floor(c.x), y = Math.floor(c.y);
  return { x, y, w: Math.ceil(c.x + c.w) - x, h: Math.ceil(c.y + c.h) - y };
}));

/** Valores con los defectos del manifiesto, acotados a cada control. */
export function leerValores(controles, valores) {
  const v = {};
  for (const c of controles) {
    const x = valores?.[c.clave];
    v[c.clave] = Number.isFinite(x) ? Math.min(c.max, Math.max(c.min, x)) : c.defecto;
  }
  return v;
}

/** Cuánto se ve la capa liviana encima de las bases: entra en "salir", queda en "crecer" y se va en "volver". */
export function alfaLiviana(r, enTanda) {
  if (!enTanda) return 0;
  if (r.etapa === "salir") return r.suave;
  if (r.etapa === "crecer") return 1;
  if (r.etapa === "volver") return 1 - parejo(r.k);
  return 0;
}

/** El alfa del borde dentro de las zonas: 1 − suave en "salir", 0 en "crecer", suave en "volver" (afuera, siempre 1). */
export function alfaBorde(r) {
  if (r.etapa === "salir") return 1 - r.suave;
  if (r.etapa === "crecer") return 0;
  if (r.etapa === "volver") return r.suave;
  return 1;
}

/** Al empezar "salir": las decoraciones que tocan las zonas pasan a "sale". Devuelve las cajas que cambian. */
export function marcarSalida(deco, zonas) {
  const cajas = zonas.slice();
  for (const d of deco)
    if (tocaZona(zonas, d)) { d.estado = "sale"; cajas.push(cajaDeco(d)); }
  return cajas;
}

export function crearFondoDeIslas(def) {
  const controles = (def.manifiesto?.grupos ?? []).flatMap((g) => g.controles ?? []);
  const nucleo = def.nucleo ?? null;
  const base = { dia: null, noche: null }, listo = { dia: false, noche: false };
  let v = leerValores(controles, {}), deco = [], liviana = null, mascara = null, enTanda = false, saltar = false;

  const palDe = (e, variante) => {
    const p = variante === "noche" ? e.paletaNoche : e.paleta;
    return (def.paleta && def.paleta(e, p)) || p;
  };
  const palAhora = (e) => {
    const d = palDe(e, "dia");
    if (e.noche <= 0) return d;
    const n = palDe(e, "noche");
    return d.map((c, i) => mezclar(c, n[i], e.noche));
  };
  const visibles = (e) => (e.noche <= 0 ? ["dia"] : e.noche >= 1 ? ["noche"] : ["dia", "noche"]);

  /** Corre `fn` con el contexto limpio y lo deja como estaba aunque el fondo tire un error. */
  function conEstado(c, fn) {
    c.save();
    try {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.filter = "none";
      fn();
    } finally { c.restore(); }
  }

  /** Pinta la base (y las decoraciones fijas) de una variante; con `cajas`, solo adentro de ellas. */
  function pintarVariante(e, variante, cajas) {
    const c = base[variante].ctx, pal = palDe(e, variante);
    for (const caja of cajas ?? [null]) {
      conEstado(c, () => {
        if (caja) { c.beginPath(); c.rect(caja.x, caja.y, caja.w, caja.h); c.clip(); c.clearRect(caja.x, caja.y, caja.w, caja.h); }
        else c.clearRect(0, 0, e.ancho, e.alto);
        def.pintarBase(c, e, v, pal, caja);
        for (const d of deco)
          if (d.estado === "fija" && (!caja || tocan(caja, cajaDeco(d)))) conEstado(c, () => def.pintarDeco?.(c, e, d, pal, 1, 1));
      });
    }
  }

  function hornearVariante(e, variante) {
    if (!base[variante]) base[variante] = crearCapa(e.ancho, e.alto);
    pintarVariante(e, variante, null);
    listo[variante] = true;
  }

  /** Rehornea las bases visibles (todo, o solo las `cajas`); las otras se hornean enteras cuando hagan falta. */
  function hornear(e, cajas = null) {
    const ver = visibles(e);
    if (cajas) cajas = cajasJuntas(cajas);
    for (const p of ["dia", "noche"]) {
      if (!ver.includes(p)) listo[p] = false;
      else if (cajas && listo[p]) pintarVariante(e, p, cajas);
      else hornearVariante(e, p);
    }
  }

  function sembrarEn(e, region, azar, otras, soloDentro) {
    const lista = def.sembrar ? def.sembrar(e, v, region, azar, otras) : null;
    if (!Array.isArray(lista)) return [];
    return lista.filter((d) => d && [d.x, d.y, d.rad].every(Number.isFinite) && d.rad >= 0
      && (!soloDentro || dentroZona(region, d)) && !enNucleo(e, d.x, d.y, d.rad, nucleo)).slice(0, TOPE_DECO);
  }

  // ---- reacomodo: la capa liviana se funde sobre las bases adentro de las zonas ----
  function pintarLiviana(e) {
    const r = e.reacomodo, c = liviana.ctx, pal = palAhora(e), fn = def.pintarLiviana ?? def.pintarBase;
    for (const z of r.zonas)
      conEstado(c, () => { c.beginPath(); c.rect(z.x, z.y, z.w, z.h); c.clip(); c.clearRect(z.x, z.y, z.w, z.h); fn(c, e, v, pal, z); });
    enmascarar(liviana, mascara, { caja: r.recorte, ancho: e.ancho });
  }

  function empezarTanda(e, r) {
    if (!liviana || liviana.canvas.width !== e.ancho || liviana.canvas.height !== e.alto) {
      liviana = crearCapa(e.ancho, e.alto);
      mascara = crearCapa(e.ancho / 4, e.alto / 4);
    }
    mascaraZonas(mascara, r.zonas, e.ancho, e.alto, 24 * e.px);
    liviana.ctx.clearRect(0, 0, e.ancho, e.alto);
    enTanda = true;
    pintarLiviana(e);
  }

  function geometria(e) {
    const r = e.reacomodo, parcial = (r.etapa === "volver" || r.etapa === "fundido") && r.zonas.length > 0;
    v = leerValores(controles, e.valores);
    def.preparar?.(e, v, { etapa: parcial ? "volver" : "quieto", zonas: parcial ? r.zonas : null, n: r.n });
    if (parcial) {
      // las que tocan las zonas se van (en "fundido" no hubo "salir": sus cajas también se rehornean)
      const cajas = r.zonas.concat(deco.filter((d) => d.estado !== "sale" && tocaZona(r.zonas, d)).map(cajaDeco));
      const quedan = deco.filter((d) => d.estado !== "sale" && !tocaZona(r.zonas, d)).map((d) => ({ ...d, estado: "fija" }));
      const nuevas = sembrarEn(e, r.zonas, crearAzar(e.semilla + r.n * 7919), quedan, true);
      for (const d of nuevas) d.estado = r.etapa === "volver" ? "llega" : "fija";
      deco = quedan.concat(nuevas);
      hornear(e, cajas);
    } else {
      enTanda = false;
      deco = sembrarEn(e, [{ x: 0, y: 0, w: e.ancho, h: e.alto }], crearAzar(e.semilla), [], false);
      for (const d of deco) d.estado = "fija";
      hornear(e);
    }
  }

  function etapa(e, r) {
    if (r.etapa === "salir") {
      hornear(e, marcarSalida(deco, r.zonas));
      empezarTanda(e, r);
    } else if (r.etapa === "volver") {
      if (enTanda) pintarLiviana(e); // con el campo final: al irse deja ver la base nueva
    } else if (r.etapa === "quieto") {
      enTanda = false;
      const llegan = deco.filter((d) => d.estado === "llega");
      deco = deco.filter((d) => d.estado !== "sale");
      for (const d of llegan) d.estado = "fija";
      for (const p of ["dia", "noche"]) {
        if (!listo[p] || !llegan.length) continue;
        const c = base[p].ctx, pal = palDe(e, p);
        for (const d of llegan) conEstado(c, () => def.pintarDeco?.(c, e, d, pal, 1, 1));
      }
    }
  }

  function dibujarBorde(e, t) {
    if (!def.borde || !(e.movBorde > 0)) return;
    const r = e.reacomodo, c = e.ctx, mov = e.movBorde;
    if (!enTanda || !["salir", "crecer", "volver"].includes(r.etapa)) {
      conEstado(c, () => def.borde(c, e, v, t, mov, 1));
      return;
    }
    conEstado(c, () => { recortarZonas(c, r.zonas, e.ancho, e.alto, true); def.borde(c, e, v, t, mov, 1); });
    const a = alfaBorde(r);
    if (a > 0.003) conEstado(c, () => { recortarZonas(c, r.zonas, e.ancho, e.alto, false); def.borde(c, e, v, t, mov, a); });
  }

  function cuadro(e, t, dt) {
    if (!base.dia && !base.noche) return;
    const c = e.ctx, r = e.reacomodo;
    for (const p of visibles(e)) if (!listo[p]) hornearVariante(e, p);
    if (enTanda && r.etapa === "crecer") {
      if (saltar) saltar = false;
      else { const t0 = performance.now(); pintarLiviana(e); saltar = performance.now() - t0 > PRESUPUESTO_MS; }
    }
    conEstado(c, () => {
      if (e.noche < 1) c.drawImage(base.dia.canvas, 0, 0);
      if (e.noche > 0) { c.globalAlpha = e.noche; c.drawImage(base.noche.canvas, 0, 0); }
      const a = alfaLiviana(r, enTanda);
      if (a > 0.003) { c.globalAlpha = a; c.drawImage(liviana.canvas, 0, 0); }
    });
    if (r.etapa === "salir" || r.etapa === "volver") {
      const pal = palAhora(e);
      for (const d of deco) {
        if (d.estado === "fija") continue;
        const a = alfaDeco(r, d);
        if (a > 0.01) conEstado(c, () => def.pintarDeco?.(c, e, d, pal, a, 0.6 + 0.4 * a));
      }
    }
    dibujarBorde(e, t);
    if (def.animar) conEstado(c, () => def.animar(c, e, v, t, dt));
  }

  return crearFondo({
    manifiesto: def.manifiesto,
    fps: def.fps ?? 30,
    etapas: true,
    campo(e) {
      v = leerValores(controles, e.valores);
      const op = def.campo ? def.campo(e, v) : null;
      return op ? { ...op, isla: islaPx(e, v.isla) } : null;
    },
    iniciar(e) { def.iniciar?.(e, v); },
    redimensionar() {
      base.dia = base.noche = liviana = mascara = null;
      listo.dia = listo.noche = enTanda = false;
    },
    geometria,
    etapa,
    config(e, cambios) {
      v = leerValores(controles, e.valores);
      def.config?.(e, v, cambios);
      if (!cambios.has("semilla") && !cambios.has("valores") && (cambios.has("paleta") || cambios.has("idioma"))) hornear(e);
    },
    puntero(e, x, y, dentro) { def.puntero?.(e, x, y, dentro); },
    clic(e, x, y) { def.clic?.(e, x, y); },
    cuadro,
  });
}
