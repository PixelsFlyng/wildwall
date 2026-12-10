// Biblioteca de fondos: "Fondos" (de fábrica) y "Mis fondos" (propios e importados).
import { el, vaciar, boton, modal, banda, conEspera } from "./componentes.js";
import { nombreFondo, nombreValido, esHexValido } from "./logica.js";
import { selectorPantalla, panelRotacion } from "./monitores.js";

const MINIATURA_OK = /^[A-Za-z0-9_-]+\/miniatura\.png(\?v=\d+)?$/;

/** Miniatura del fondo; si no hay o no carga, un degradé con su paleta y el nombre. */
function miniatura(ctx, f) {
  const caja = el("div", { clase: "miniatura" });
  const alternativa = () => {
    const p = f.config?.paleta?.filter(esHexValido) ?? [];
    const falla = el("div", { clase: "miniatura-falla", "aria-hidden": "true" }, el("span", { texto: nombreFondo(f, ctx.idioma()) }));
    if (p.length >= 3) falla.style.background = `linear-gradient(135deg, ${p[0]}, ${p[1]} 55%, ${p[3] ?? p[2]})`;
    vaciar(caja).append(falla);
  };
  if (typeof f.miniatura === "string" && MINIATURA_OK.test(f.miniatura)) {
    const img = el("img", { src: ctx.estado().urlFondos + f.miniatura, alt: "", loading: "lazy", decoding: "async" });
    img.addEventListener("error", alternativa, { once: true });
    caja.append(img);
  } else alternativa();
  return caja;
}

export function montarBiblioteca(ctx, cont, { propios }) {
  const { t, puente, aviso } = ctx;
  let rotacionAbierta = false;
  let errorImport = null; // texto de la banda de error al importar; sobrevive a los render

  const intentar = async (accion, datos) => {
    try { return await puente.llamar(accion, datos); } catch (e) {
      if (e.codigo !== "cancelado") aviso(ctx.errorMsg(e.codigo), "error");
      return null;
    }
  };

  async function aplicar(f) {
    const p = ctx.pantalla();
    const r = await intentar("fondo.aplicar", { monitor: p === "todos" || !p ? "todos" : p, fondo: f.id });
    if (r !== null) aviso(t("fondos.aplicado"), "ok");
  }
  async function duplicar(f, editar) {
    const r = await intentar("fondo.duplicar", { fondo: f.id });
    if (r?.fondo) { if (editar) ctx.abrirEditor(r.fondo); else aviso(t("fondos.duplicado"), "ok"); }
  }
  async function renombrar(f) {
    const r = await modal({
      titulo: t("fondos.renombrar"), campo: { valor: nombreFondo(f, ctx.idioma()), max: 40, etiqueta: t("editor.nombre") },
      botones: [{ texto: t("comun.cancelar"), cancelar: true }, { texto: t("comun.guardar"), tipo: "primario", predeterminado: true }],
    });
    if (r.boton !== 1) return;
    const n = nombreValido(r.valor);
    if (!n) { aviso(t("error.nombre.invalido"), "error"); return; }
    await intentar("fondo.renombrar", { fondo: f.id, nombre: n });
  }
  async function borrar(f) {
    const nombre = nombreFondo(f, ctx.idioma());
    const r = await modal({
      titulo: t("fondos.borrarTitulo", { nombre }), texto: t("fondos.borrarTexto"),
      botones: [{ texto: t("fondos.borrar"), tipo: "destructivo" }, { texto: t("comun.cancelar"), cancelar: true, predeterminado: true }],
    });
    if (r.boton === 0) await intentar("fondo.borrar", { fondo: f.id });
  }
  async function exportar(f) {
    const r = await intentar("fondo.exportar", { fondo: f.id });
    if (r !== null) aviso(t("fondos.exportado"), "ok");
  }
  async function importar() {
    let r = null;
    try { r = await puente.llamar("fondo.importar"); } catch (e) {
      if (e.codigo !== "cancelado") { errorImport = ctx.errorMsg(e.codigo); render(); }
    }
    if (r?.fondo) ctx.abrirEditor(r.fondo, { capturarAlListo: true });
  }
  async function nuevo() {
    const r = await modal({
      titulo: t("fondos.nuevo"), texto: t("fondos.nuevoTexto"), campo: { valor: "", max: 40, etiqueta: t("editor.nombre") },
      botones: [{ texto: t("comun.cancelar"), cancelar: true }, { texto: t("comun.crear"), tipo: "primario", predeterminado: true }],
    });
    if (r.boton !== 1) return;
    const n = nombreValido(r.valor);
    if (!n) { aviso(t("error.nombre.invalido"), "error"); return; }
    const res = await intentar("fondo.nuevo", { nombre: n });
    if (res?.fondo) ctx.abrirEditor(res.fondo);
  }
  async function plantilla() {
    const r = await intentar("plantilla.guardar");
    if (r !== null) aviso(t("fondos.plantillaGuardada"), "ok");
  }

  function tarjeta(f) {
    const est = ctx.estado();
    const p = ctx.pantalla();
    const enUso = est.monitores.filter((m) => m.fondo === f.id && (p === "todos" || !p || m.id === p));
    const nombre = nombreFondo(f, ctx.idioma());
    const origen = t(f.origen === "fabrica" ? "fondos.fabrica" : "fondos.propio");
    const acciones = [boton(t("fondos.editar"), () => ctx.abrirEditor(f.id))];
    if (f.origen === "fabrica") acciones.push(boton(t("fondos.duplicarEditar"), () => duplicar(f, true)));
    else acciones.push(boton(t("fondos.duplicar"), () => duplicar(f, false)), boton(t("fondos.exportar"), () => exportar(f)),
      boton(t("fondos.renombrar"), () => renombrar(f)), boton(t("fondos.borrar"), () => borrar(f), "destructivo"));
    const menu = el("details", { clase: "menu" }, el("summary", { "aria-label": t("fondos.masAcciones", { nombre }), texto: "⋯" }),
      el("div", { clase: "menu-lista" }, acciones.map((a) => { a.addEventListener("click", () => menu.removeAttribute("open")); return a; })));
    const aplicarBoton = el("button", { type: "button", clase: "tarjeta-boton", "aria-label": t("fondos.aplicarA", { nombre }), title: nombre }, miniatura(ctx, f));
    aplicarBoton.addEventListener("click", conEspera(aplicarBoton, () => aplicar(f)));
    return el("article", { clase: `tarjeta${enUso.length ? " activa" : ""}` },
      aplicarBoton,
      el("div", { clase: "tarjeta-pie" },
        el("div", { clase: "tarjeta-texto" },
          el("h3", { texto: nombre, title: nombre }),
          el("div", { clase: "chips" },
            enUso.length ? el("span", { clase: "chip chip-uso", texto: `${t("fondos.enUso")}${est.monitores.length > 1 ? ` · ${enUso.map((m) => m.numero).join(", ")}` : ""}` }) : null,
            el("span", { clase: `chip${f.origen === "fabrica" ? "" : " chip-propio"}`, texto: origen }))),
        menu));
  }

  function render() {
    const est = ctx.estado();
    const lista = est.fondos.filter((f) => (propios ? f.origen === "propio" : f.origen === "fabrica"));
    const sp = selectorPantalla(ctx, render);
    const acciones = propios
      ? [boton(t("fondos.nuevo"), nuevo, "primario"), boton(t("fondos.importar"), importar), boton(t("fondos.plantilla"), plantilla)]
      : [boton(t("rotacion.chip"), () => { rotacionAbierta = !rotacionAbierta; render(); document.querySelector('.barra-acciones [data-valor="rotacion"]')?.focus(); }, "secundario", { "aria-expanded": String(rotacionAbierta), "data-valor": "rotacion" })];
    ctx.ponerBarra({ titulo: el("h1", { texto: t(propios ? "nav.misFondos" : "nav.fondos") }), acciones });
    const hijos = [el("div", { clase: "encabezado" }, el("p", { clase: "subtitulo", texto: t(propios ? "fondos.subtituloPropios" : "fondos.subtitulo") }), sp)];
    if (errorImport) hijos.push(banda(errorImport, t("comun.entendido"), () => { errorImport = null; }));
    if (!propios && rotacionAbierta) {
      const p = ctx.pantalla();
      const ms = est.monitores.filter((m) => p === "todos" || !p || m.id === p);
      hijos.push(el("div", { clase: "rotaciones" }, ms.map((m) => panelRotacion(ctx, m))));
    }
    if (!lista.length) {
      hijos.push(el("div", { clase: "vacio" }, el("p", { texto: t("fondos.vacio") }),
        el("div", { clase: "barra" }, boton(t("fondos.nuevo"), nuevo, "primario"), boton(t("fondos.importar"), importar))));
    } else hijos.push(el("div", { clase: "grilla" }, lista.map(tarjeta)));
    vaciar(cont).append(...hijos);
  }
  render();
  return { alEstado: render };
}
