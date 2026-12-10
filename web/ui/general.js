// Ajustes generales: idioma, arranque con Windows, rendimiento, ahorro, hora simulada y datos de la app.
import { el, vaciar, interruptor, selector, deslizador, segmentado } from "./componentes.js";
import { horaATexto } from "./logica.js";

export function montarGeneral(ctx, cont) {
  const { t, puente, aviso } = ctx;
  const intentar = async (accion, datos) => {
    try { return await puente.llamar(accion, datos); } catch (e) { aviso(ctx.errorMsg(e.codigo), "error"); return null; }
  };

  let enfocarIdioma = null; // el botón de idioma elegido recupera el foco cuando llega el Estado nuevo

  function render() {
    const est = ctx.estado();
    const g = est.general;
    const guardar = (parcial) => intentar("general.guardar", { general: parcial });

    const arranque = interruptor({
      etiqueta: t("ajustes.arranque"), ayuda: t(est.arranque ? "ajustes.arranqueOn" : "ajustes.arranqueOff"), valor: est.arranque,
      alCambiar: async (v) => {
        const r = await intentar("arranque.cambiar", { activo: v });
        if (!r) arranque.poner(!v);
      },
    });

    // Idioma (C35): los nombres van siempre en su propio idioma, sin traducir. Al llegar el Estado nuevo, app.js repinta todo.
    const idioma = el("div", { clase: "campo" },
      el("span", { clase: "etiqueta", texto: t("general.idioma") }),
      segmentado({
        etiqueta: t("general.idioma"), id: "general-idioma", valor: est.idioma,
        opciones: [{ valor: "es", texto: "Español", lang: "es" }, { valor: "en", texto: "English", lang: "en" }],
        alElegir: (v) => { enfocarIdioma = v; return guardar({ idioma: v }); },
      }),
      el("p", { clase: "ayuda", texto: t("general.idiomaAyuda") }));

    const simulada = est.horaSimulada != null;
    let ultimo = 0;
    const hora = deslizador({ etiqueta: t("ajustes.hora"), min: 0, max: 1439, paso: 5, valor: simulada ? est.horaSimulada : 720, formato: horaATexto,
      alCambiar: (m) => { if (!interHora.activo || performance.now() - ultimo < 100) return; ultimo = performance.now(); puente.llamar("hora.simular", { minutos: m }).catch(() => {}); },
      alConfirmar: (m) => { if (interHora.activo) intentar("hora.simular", { minutos: m }); } });
    const interHora = interruptor({ etiqueta: t("ajustes.simularHora"), ayuda: t("ajustes.simularHoraAyuda"), valor: simulada,
      alCambiar: (v) => { interHora.activo = v; intentar("hora.simular", { minutos: v ? Number(hora.querySelector("input").value) : null }); } });
    interHora.activo = simulada;

    ctx.ponerBarra({ titulo: el("h1", { texto: t("nav.ajustes") }) });
    vaciar(cont).append(
      el("section", { clase: "panel" }, el("h2", { texto: t("ajustes.general") }), idioma, arranque),
      el("section", { clase: "panel" }, el("h2", { texto: t("ajustes.rendimiento") }),
        selector({ etiqueta: t("ajustes.fps"), opciones: [15, 20, 24, 30].map((n) => ({ valor: n, texto: `${n} fps` })), valor: g.fpsMax, alCambiar: (v) => guardar({ fpsMax: Number(v) }) }),
        selector({ etiqueta: t("ajustes.calidad"), opciones: [{ valor: 1, texto: t("ajustes.calidadAlta") }, { valor: 0.75, texto: t("ajustes.calidadMedia") }, { valor: 0.5, texto: t("ajustes.calidadBaja") }], valor: g.calidad, alCambiar: (v) => guardar({ calidad: Number(v) }) }),
        interruptor({ etiqueta: t("ajustes.ahorro"), ayuda: t("ajustes.ahorroAyuda"), valor: g.ahorro, alCambiar: (v) => guardar({ ahorro: v }) }),
        interruptor({ etiqueta: t("ajustes.ahorroBateria"), ayuda: t("ajustes.ahorroBateriaAyuda"), valor: g.ahorroConBateria, alCambiar: (v) => guardar({ ahorroConBateria: v }) }),
        el("p", { clase: "ayuda", texto: t("ajustes.pausa") })),
      el("section", { clase: "panel" }, el("h2", { texto: t("ajustes.pruebas") }), interHora, hora),
      el("section", { clase: "panel" }, el("h2", { texto: t("ajustes.acerca") }),
        el("p", { texto: `Wildwall ${t("ajustes.version")} ${String(est.version).slice(0, 20)}` }),
        el("p", { clase: "ayuda", texto: t("ajustes.privacidad") })));
    if (enfocarIdioma && est.idioma === enfocarIdioma) {
      cont.querySelector(`#general-idioma [data-valor="${enfocarIdioma}"]`)?.focus();
      enfocarIdioma = null;
    }
  }
  render();
  return { alEstado: render };
}
