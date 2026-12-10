// Controles de un fondo programado, de fábrica o variante: los grupos del manifiesto como deslizadores e interruptores.
import { el, deslizador, interruptor } from "../componentes.js";

const texto = (n, idioma) => (n && (n[idioma] || n.es || n.en)) || "";

/** opciones: { t, idioma, manifiesto, config (valores vivos), alCambiar({valores:{clave:v}}) } */
export function crearPanelControles({ t, idioma, manifiesto, config, alCambiar }) {
  const grupos = manifiesto.grupos ?? [];
  const raiz = el("section", { clase: "panel" }, el("h2", { texto: t("editor.ajustes") }));
  if (!grupos.length) raiz.append(el("p", { clase: "ayuda", texto: t("editor.sinControles") }));
  const defectos = [];
  for (const g of grupos) {
    const det = el("details", { clase: "grupo", open: true }, el("summary", { texto: texto(g.nombre, idioma) }));
    for (const c of g.controles ?? []) {
      const valor = Number.isFinite(config.valores?.[c.clave]) ? config.valores[c.clave] : c.defecto;
      const poner = (v) => alCambiar({ valores: { [c.clave]: v } });
      const w = c.tipo === "interruptor"
        ? interruptor({ etiqueta: texto(c.nombre, idioma), valor: valor === 1, alCambiar: (v) => poner(v ? 1 : 0) })
        : deslizador({ etiqueta: texto(c.nombre, idioma), min: c.min, max: c.max, paso: c.paso, valor, alCambiar: poner });
      defectos.push({ c, w });
      det.append(w);
      if (c.clave === "isla") det.append(el("p", { clase: "ayuda", texto: t("fondo.islaAyuda") }));
      if (c.clave === "borde") det.append(el("p", { clase: "ayuda", texto: t("fondo.bordeAyuda") }));
    }
    raiz.append(det);
  }
  /** Vuelve todos los controles a los valores del manifiesto y los manda. */
  function restaurar() {
    const valores = {};
    for (const { c, w } of defectos) { w.poner(c.tipo === "interruptor" ? c.defecto === 1 : c.defecto); valores[c.clave] = c.defecto; }
    alCambiar({ valores });
  }
  return { el: raiz, restaurar, hayControles: defectos.length > 0 };
}
