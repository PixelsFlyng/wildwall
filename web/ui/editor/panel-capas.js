// Lista de capas del editor: agregar, subir, bajar, ocultar y quitar. Las operaciones puras están en ../logica.js.
import { el, vaciar, boton } from "../componentes.js";
import { agregarCapa, quitarCapa, moverCapa, alternarVisible, motivoNoAgregar } from "../logica.js";

export const TIPOS = ["fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones"];

/**
 * modelo: { capas: [], sel: número }. alEditar(confirmar) avisa que cambió la lista; alSeleccion() que cambió la capa elegida.
 */
export function crearPanelCapas({ t, esquema, modelo, soloLectura, alEditar, alSeleccion, aviso }) {
  const lista = el("ul", { clase: "capas-lista", role: "listbox", "aria-label": t("editor.capas") });
  const agregarCaja = el("div", { clase: "capas-agregar" });
  const contador = el("p", { clase: "ayuda" });
  const vacio = el("p", { clase: "vacio-capas", texto: t("editor.vacio") });
  const raiz = el("section", { clase: "panel" }, el("h2", { texto: t("editor.capas") }), vacio, lista, contador, agregarCaja);

  const elegir = (i) => { modelo.sel = i; render(); alSeleccion(); };
  const editar = (nuevas, sel) => { modelo.capas = nuevas; modelo.sel = sel; render(); alEditar(true); alSeleccion(); };

  function agregar(tipo) {
    const r = agregarCapa(modelo.capas, tipo, esquema);
    if (r.error) { aviso(r.error === "tope" ? t("editor.tope", { n: esquema.maxCapas }) : t("editor.topeTipo"), "aviso"); return; }
    editar(r.capas, r.indice);
  }

  function fila(c, i) {
    const nombre = t(`capas.tipo.${c.tipo}`);
    const sel = i === modelo.sel;
    const b = (texto, accion, extra = {}) => boton(texto, (ev) => { ev.stopPropagation(); accion(); }, "secundario", { clase: "boton secundario icono", ...extra });
    return el("li", { clase: `capa${sel ? " activa" : ""}${c.visible ? "" : " apagada"}`, role: "option", "aria-selected": String(sel) },
      el("button", { type: "button", clase: "capa-nombre", texto: nombre, title: nombre, onClick: () => elegir(i) }),
      soloLectura ? null : el("span", { clase: "capa-acciones" },
        b(c.visible ? "◉" : "○", () => editar(alternarVisible(modelo.capas, i), modelo.sel), { "aria-label": t(c.visible ? "editor.ocultar" : "editor.mostrar", { capa: nombre }), "aria-pressed": String(!c.visible) }),
        b("↑", () => { const r = moverCapa(modelo.capas, i, -1); editar(r.capas, r.indice); }, { "aria-label": t("editor.subir", { capa: nombre }), disabled: i === 0 }),
        b("↓", () => { const r = moverCapa(modelo.capas, i, 1); editar(r.capas, r.indice); }, { "aria-label": t("editor.bajar", { capa: nombre }), disabled: i === modelo.capas.length - 1 }),
        b("✕", () => { const r = quitarCapa(modelo.capas, i); editar(r.capas, r.indice); }, { "aria-label": t("editor.quitar", { capa: nombre }) })));
  }

  function render() {
    vaciar(lista).append(...modelo.capas.map(fila));
    vacio.hidden = soloLectura || modelo.capas.some((c) => c.tipo === "terreno");
    contador.textContent = t("editor.contador", { n: modelo.capas.length, max: esquema.maxCapas });
    vaciar(agregarCaja);
    if (soloLectura) return;
    for (const tipo of TIPOS) {
      const b = boton(`+ ${t(`capas.tipo.${tipo}`)}`, () => agregar(tipo), "secundario", { clase: "boton secundario chico" });
      if (motivoNoAgregar(modelo.capas, tipo, esquema)) b.setAttribute("aria-disabled", "true");
      agregarCaja.append(b);
    }
  }
  render();
  return { el: raiz, render };
}
