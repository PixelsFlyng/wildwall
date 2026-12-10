// Arranque de la interfaz de ajustes: puente, estado, marco fijo y navegación entre vistas.
import esquema from "../comun/esquema-capas.json" with { type: "json" };
import { crearPuente, transporteReal, hayHost } from "./puente.js";
import { crearTransporteSimulado } from "./simulado.js";
import { crearTraductor } from "./i18n.js";
import { el, vaciar, modal, aviso } from "./componentes.js";
import { crearMarco } from "./marco.js";
import { montarBiblioteca } from "./biblioteca.js";
import { montarMonitores } from "./monitores.js";
import { montarGeneral } from "./general.js";
import { montarEditor } from "./editor/editor.js";

const CODIGOS = ["zip.invalido", "zip.muyGrande", "zip.demasiadosArchivos", "zip.rutaInvalida", "zip.tipoNoPermitido", "manifiesto.invalido", "config.invalida", "capas.invalidas",
  "imagen.invalida", "imagen.limite", "base.noExiste", "fondo.noExiste", "fondo.noEditable", "fondo.noExportable", "fondo.limite", "nombre.invalido", "disco.error", "accion.invalida", "datos.invalidos"];
const VISTAS = ["fondos", "misFondos", "editor", "monitores", "ajustes"];

async function iniciar() {
  const puente = crearPuente(hayHost() ? transporteReal() : await crearTransporteSimulado());
  let estado = await puente.llamar("estado");
  const t = crearTraductor(estado.idioma);
  document.documentElement.lang = t.idioma();
  document.title = "Wildwall";

  let pantalla = estado.monitores.length > 1 ? "todos" : estado.monitores[0]?.id ?? "todos";
  let vista = "fondos", montada = null, editor = null, editorId = null;
  const errorMsg = (codigo) => (CODIGOS.includes(codigo) ? t(`error.${codigo}`) : t("error.generico"));

  // Navegación en fila: tocar rápido varias vistas no monta dos a la vez.
  let cola = Promise.resolve();
  const enCola = (fn) => (cola = cola.then(fn, fn));

  const marco = crearMarco({ t, puente, aviso, errorMsg, vistas: VISTAS, ir: (v) => enCola(() => irYa(v)) });
  const principal = el("main", { clase: "contenido", id: "contenido", tabindex: "-1" });
  document.getElementById("raiz").replaceChildren(marco.barra, marco.nav, principal);

  const ctx = {
    t, puente, esquema, aviso, errorMsg,
    idioma: () => t.idioma(),
    estado: () => estado,
    pantalla: () => pantalla,
    ponerPantalla: (v) => { pantalla = v; },
    ponerBarra: (contenido) => marco.ponerBarra(contenido),
    abrirEditor: (id, opciones) => enCola(() => abrirEditorYa(id, opciones)),
    volver: () => enCola(() => irYa("fondos")),
    duplicarYEditar: async (id) => {
      try { const r = await puente.llamar("fondo.duplicar", { fondo: id }); if (r?.fondo) await ctx.abrirEditor(r.fondo); } catch (e) { aviso(errorMsg(e.codigo), "error"); }
    },
  };

  async function soltarEditor(forzar = false) {
    if (!editor) return true;
    if (!forzar && editor.haySinGuardar()) {
      const r = await modal({
        titulo: t("editor.salirTitulo"), texto: t("editor.salirTexto"),
        botones: [{ texto: t("editor.salirSin"), tipo: "destructivo" }, { texto: t("editor.seguir"), cancelar: true, predeterminado: true }],
      });
      if (r.boton !== 0) return false;
    }
    const e = editor; editor = null; editorId = null;
    await e.destruir();
    return true;
  }

  function montar(destino) {
    vista = destino; montada = null;
    principal.classList.remove("contenido-editor");
    vaciar(principal);
    if (destino === "fondos") montada = montarBiblioteca(ctx, principal, { propios: false });
    else if (destino === "misFondos") montada = montarBiblioteca(ctx, principal, { propios: true });
    else if (destino === "monitores") montada = montarMonitores(ctx, principal);
    else montada = montarGeneral(ctx, principal);
    marco.pintarNav(vista);
  }

  /** Si una vista falla al pintarse, vuelve a Fondos y lo avisa (nunca queda una pantalla a medias). */
  function recuperar() {
    try { montar("fondos"); } catch { vaciar(principal).append(el("p", { clase: "vacio", texto: t("error.generico") })); }
    aviso(t("error.recuperado"), "aviso");
  }

  async function irYa(destino) {
    if (destino === "editor") {
      if (editorId) return;
      const m = estado.monitores.find((x) => x.id === pantalla) ?? estado.monitores[0];
      return abrirEditorYa(m?.fondo ?? estado.fondos[0]?.id);
    }
    if (!(await soltarEditor())) return;
    try { montar(VISTAS.includes(destino) ? destino : "fondos"); } catch { recuperar(); }
  }

  async function abrirEditorYa(id, opciones) {
    if (!id) return;
    if (editorId === id && editor) return;
    if (!(await soltarEditor())) return;
    try { estado = await puente.llamar("estado"); } catch (e) { aviso(errorMsg(e.codigo), "error"); return; }
    vista = "editor"; montada = null; editorId = id;
    vaciar(principal);
    principal.classList.add("contenido-editor");
    marco.pintarNav(vista);
    try { editor = await montarEditor(ctx, principal, id, opciones); } catch { editor = null; editorId = null; recuperar(); }
  }

  puente.alEvento("rendimiento", (d) => marco.alRendimiento(d));

  puente.alEstado((nuevo) => {
    if (!nuevo || typeof nuevo !== "object" || !Array.isArray(nuevo.fondos) || !Array.isArray(nuevo.monitores)) return;
    estado = nuevo;
    const cambioIdioma = t.cambiar(estado.idioma);
    marco.alEstado(estado);
    if (cambioIdioma) { document.documentElement.lang = t.idioma(); marco.repintar(); }
    if (vista === "editor") {
      if (cambioIdioma) editor?.idioma(t.idioma());
      if (editorId && !estado.fondos.some((f) => f.id === editorId)) enCola(() => soltarEditor(true).then(() => irYa("fondos")));
      return;
    }
    const a = document.activeElement;
    const adentro = principal.contains(a) || marco.barra.contains(a);
    if (!cambioIdioma && principal.contains(a) && ["INPUT", "SELECT"].includes(a.tagName)) return; // no pisar lo que se está tocando
    // Después de re-pintar, el foco vuelve al mismo control (el idioma se busca por su valor, que no se traduce).
    const valor = adentro ? a.dataset.valor : null;
    const etiqueta = adentro ? a.getAttribute("aria-label") || a.textContent : null;
    try { montada?.alEstado(); } catch { recuperar(); return; }
    const botones = [...principal.querySelectorAll("button,summary"), ...marco.barra.querySelectorAll("button")];
    const destino = (valor && botones.find((b) => b.dataset.valor === valor)) || (etiqueta && botones.find((b) => (b.getAttribute("aria-label") || b.textContent) === etiqueta));
    destino?.focus();
  });

  // Solo en el modo simulado (sin host): ?vista=<vista>&fondo=<id> abre esa vista directo, para probar y capturar.
  const pedida = hayHost() ? null : new URLSearchParams(location.search);
  const vistaPedida = pedida?.get("vista");
  if (vistaPedida === "editor" && estado.fondos.some((f) => f.id === pedida.get("fondo"))) await ctx.abrirEditor(pedida.get("fondo"));
  else await enCola(() => irYa(VISTAS.includes(vistaPedida) && vistaPedida !== "editor" ? vistaPedida : "fondos"));
  if (!vistaPedida && !localStorage.getItem("ww-bienvenida")) bienvenida();

  function bienvenida() {
    const cerrar = () => { try { localStorage.setItem("ww-bienvenida", "1"); } catch { /* sin almacenamiento: se muestra de nuevo */ } fondo.remove(); principal.focus(); };
    const entrar = el("button", { type: "button", clase: "boton primario", texto: t("bienvenida.boton"), onClick: cerrar });
    const fondo = el("div", { clase: "bienvenida", role: "dialog", "aria-modal": "true", "aria-labelledby": "bienvenida-titulo" },
      el("img", { src: new URL("../../assets/icono-128.png", import.meta.url).href, alt: "", width: 96, height: 96 }),
      el("h1", { id: "bienvenida-titulo", texto: t("bienvenida.titulo") }),
      el("p", { clase: "bienvenida-lema", texto: t("bienvenida.lema") }),
      el("ul", {}, ["bienvenida.l1", "bienvenida.l2"].map((k) => el("li", { texto: t(k) }))),
      entrar);
    fondo.addEventListener("keydown", (ev) => { if (ev.key === "Escape") cerrar(); });
    document.body.append(fondo);
    entrar.focus();
  }
}

iniciar().catch(() => {
  document.getElementById("raiz").replaceChildren(el("p", { clase: "vacio", texto: String(navigator.language).toLowerCase().startsWith("es")
    ? "Wildwall: no se pudo cargar la interfaz." : "Wildwall: the interface couldn't be loaded." }));
});
