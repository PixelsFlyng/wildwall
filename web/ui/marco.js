// El marco fijo de la interfaz (C23, C24, C27): barra superior, barra lateral con Pausar y el estado del fondo.
import { el, vaciar, interruptor } from "./componentes.js";
import { textoEstado, puntoEstado, rendimientoValido, infoDeEstado } from "./logica.js";

const ICONOS = { fondos: "▦", misFondos: "✦", editor: "✎", monitores: "▭", ajustes: "⚙" };

/**
 * opciones: { t, puente, aviso, errorMsg, vistas, ir(vista) }
 * Devuelve { barra, nav, ponerBarra({titulo, acciones}), pintarNav(vista), alEstado(estado), alRendimiento(datos), repintar() }
 */
export function crearMarco({ t, puente, aviso, errorMsg, vistas, ir }) {
  const titulo = el("div", { clase: "barra-titulo" });
  const acciones = el("div", { clase: "barra-acciones" });
  const logoTexto = el("span", { clase: "logo-texto", texto: "Wildwall" });
  const barra = el("header", { clase: "barra-sup" },
    el("div", { clase: "logo", title: "Wildwall" }, el("img", { src: new URL("../../assets/icono-64.png", import.meta.url).href, alt: "", width: 32, height: 32 }), logoTexto),
    titulo, acciones);
  const nav = el("nav", { clase: "nav", "aria-label": "Wildwall" });

  let vista = null, manual = false;
  let info = { fps: null, enAhorro: false, pausado: false };
  let botones = {}, pausa = null, estadoTexto = null, punto = null, pie = null;

  function armarNav() {
    botones = {};
    const lista = el("ul", {}, vistas.map((v) => el("li", {}, botones[v] = el("button", {
      type: "button", clase: "nav-boton", title: t(`nav.${v}`), "aria-label": t(`nav.${v}`), onClick: () => ir(v),
    }, el("span", { clase: "nav-icono", "aria-hidden": "true", texto: ICONOS[v] }), el("span", { clase: "nav-texto", texto: t(`nav.${v}`) })))));
    pausa = interruptor({ id: "nav-pausa", etiqueta: t("nav.pausar"), titulo: t("nav.pausarAyuda"), valor: manual, alCambiar: cambiarPausa });
    punto = el("span", { clase: "punto", "aria-hidden": "true" });
    estadoTexto = el("span", { clase: "nav-estado-texto" });
    pie = el("div", { clase: "nav-pie" }, pausa, el("p", { clase: "nav-estado", id: "nav-estado", role: "status" }, punto, estadoTexto));
    vaciar(nav).append(lista, pie);
    pintarNav(vista);
    pintarEstado();
  }

  async function cambiarPausa(v) {
    try {
      const r = await puente.llamar("pausa.cambiar", { pausado: v });
      manual = typeof r?.pausado === "boolean" ? r.pausado : v;
    } catch (e) { aviso(errorMsg(e.codigo), "error"); }
    pausa.poner(manual);
    pintarEstado(); // la pausa real (con la del sistema) llega en el Estado que sigue a este cambio
  }

  function pintarEstado() {
    const datos = { ...info, pausado: manual || info.pausado };
    const texto = textoEstado(datos, t);
    estadoTexto.textContent = texto;
    punto.className = `punto punto-${puntoEstado(datos)}`;
    pie.title = `${t("nav.pausarAyuda")} · ${texto}`;
  }

  function pintarNav(v) {
    vista = v;
    for (const k of vistas) botones[k]?.setAttribute("aria-current", k === v ? "page" : "false");
  }

  armarNav();

  return {
    barra, nav,
    ponerBarra({ titulo: tit, acciones: acc = [] }) {
      vaciar(titulo).append(...[tit].flat().filter(Boolean));
      vaciar(acciones).append(...acc.filter(Boolean));
    },
    pintarNav,
    alEstado(est) {
      info = infoDeEstado(info, est, manual);
      manual = est?.pausaManual === true;
      if (!pausa.querySelector("input").disabled) pausa.poner(manual);
      pintarEstado();
    },
    alRendimiento(d) {
      const v = rendimientoValido(d);
      if (!v) return;
      info = v;
      pintarEstado();
    },
    /** Después de cambiar el idioma: rehace los textos de la barra lateral. */
    repintar() { armarNav(); },
  };
}
