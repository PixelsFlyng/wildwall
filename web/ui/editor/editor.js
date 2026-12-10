// El editor de un fondo: controles (programados, de fábrica, variantes) o capas, con vista previa en vivo.
import { el, boton, interruptor, deslizador } from "../componentes.js";
import { nombreFondo, nombreValido, horaATexto, mezclarConfig, semillaValida, crearHistorial, vistaCaptura } from "../logica.js";
import { crearVistaPrevia } from "./vista-previa.js";
import { crearCirculo } from "./circulo.js";
import { crearPanelCapas } from "./panel-capas.js";
import { crearPanelProps } from "./panel-props.js";
import { crearPanelControles } from "./panel-controles.js";

const copia = (x) => JSON.parse(JSON.stringify(x));
const REACCIONES = ["puntero", "clic", "hora", "sonido"];
const esperarCuadros = (n) => new Promise((ok) => { const paso = (k) => (k <= 0 ? setTimeout(ok, 120) : requestAnimationFrame(() => paso(k - 1))); paso(n); });
const semillaAzar = () => crypto.getRandomValues(new Uint32Array(1))[0] % 2147483647;

/**
 * ctx: { t, idioma, puente, estado(), esquema, aviso, errorMsg(codigo), pantalla(), ponerBarra({titulo, acciones}), duplicarYEditar(id), volver() }
 * opciones: { capturarAlListo }
 * Devuelve { destruir(), haySinGuardar(), idioma(nuevo) }
 */
export async function montarEditor(ctx, cont, id, opciones = {}) {
  const { t, puente, esquema, aviso } = ctx;
  const info = ctx.estado().fondos.find((f) => f.id === id);
  const sinEditor = { destruir() {}, haySinGuardar: () => false, idioma() {} };
  if (!info) { cont.replaceChildren(el("p", { clase: "vacio", texto: t("error.fondo.noExiste") })); return sinEditor; }

  const modoCapas = info.manifiesto.tipo === "capas";
  const propio = info.origen === "propio";
  let config = copia(info.config);
  const modelo = { capas: [], sel: 0 };
  if (modoCapas) {
    try {
      const r = await puente.llamar("capas.leer", { fondo: id });
      modelo.capas = copia(Array.isArray(r.capas) ? r.capas : r.capas?.capas ?? []);
    } catch (e) { aviso(ctx.errorMsg(e.codigo), "error"); cont.replaceChildren(el("p", { clase: "vacio", texto: ctx.errorMsg(e.codigo) })); return sinEditor; }
  }
  const historial = crearHistorial(modelo.capas);
  let sinGuardar = false, destruido = false, simulandoHora = false, capturado = false;
  const docCapas = () => ({ formato: "wildwall-capas", v: 1, capas: modelo.capas });
  const monitores = ctx.estado().monitores;
  const monitor = monitores.find((m) => m.id === ctx.pantalla()) ?? monitores.find((m) => m.principal) ?? monitores[0]
    ?? { ancho: 1920, alto: 1080, escala: 1.25 };
  const activo = () => ctx.estado().monitores.some((m) => m.fondo === id);

  // ---- config en vivo (agrupada a 150 ms) ----
  let pendiente = null, timerCfg = 0;
  async function enviarConfig() {
    clearTimeout(timerCfg); timerCfg = 0;
    if (!pendiente) return;
    const cambio = pendiente; pendiente = null;
    try { await puente.llamar("fondo.config", { fondo: id, config: cambio }); } catch (e) { aviso(ctx.errorMsg(e.codigo), "error"); }
  }
  function cambiarConfig(parcial) {
    config = mezclarConfig(config, parcial);
    vista.config(config);
    pendiente = mezclarConfig(pendiente ?? {}, parcial);
    clearTimeout(timerCfg); timerCfg = setTimeout(enviarConfig, 150);
  }

  // ---- vista previa ----
  const horaInicial = new Date().getHours() * 60 + new Date().getMinutes();
  const vista = crearVistaPrevia({
    t, urlFondos: ctx.estado().urlFondos, fondo: info, monitor, idioma: ctx.idioma(), config, capas: modoCapas ? docCapas() : null, hora: horaInicial,
    alListo() { if (opciones.capturarAlListo && !capturado) { capturado = true; setTimeout(() => { if (!destruido) capturarMiniatura(); }, 1500); } },
    alError() { aviso(t("error.fondoFalla"), "error"); },
  });

  async function capturarMiniatura() {
    vista.ocultarPrueba(true);
    try {
      await esperarCuadros(2);
      // vista (V4): el tamaño de la interfaz en px CSS, para que el host escale el rect sin depender del monitor.
      const tamano = vistaCaptura(window.innerWidth, window.innerHeight);
      if (tamano) await puente.llamar("miniatura.capturar", { fondo: id, rect: vista.rectEnPantalla(), vista: tamano });
    } catch { /* la miniatura es un extra: si falla, el fondo se guardó igual */ }
    if (!destruido) vista.ocultarPrueba(false);
  }

  // ---- paneles ----
  const alEditarCapas = (confirmar) => {
    sinGuardar = true; marcar();
    vista.capas(docCapas());
    if (confirmar) { historial.confirmar(modelo.capas); estadoHistorial(); }
  };
  const panelCapas = modoCapas ? crearPanelCapas({ t, esquema, modelo, soloLectura: false, alEditar: alEditarCapas, alSeleccion: () => panelProps.render(), aviso }) : null;
  const panelProps = modoCapas ? crearPanelProps({ t, esquema, modelo, fondoId: id, puente, soloLectura: false, alEditar: alEditarCapas, aviso, codigoAMensaje: ctx.errorMsg }) : null;
  const panelControles = modoCapas ? null : crearPanelControles({ t, idioma: ctx.idioma(), manifiesto: info.manifiesto, config, alCambiar: cambiarConfig });
  const circulo = crearCirculo({ t, idioma: ctx.idioma(), paleta: config.paleta, paletas: info.manifiesto.paletas ?? [], alCambiar: (p) => cambiarConfig({ paleta: p }) });

  // semilla
  const entradaSemilla = el("input", { type: "number", min: 0, max: 2147483647, step: 1, value: config.semilla, "aria-label": t("editor.semilla") });
  const ponerSemilla = (n) => { entradaSemilla.value = n; cambiarConfig({ semilla: n }); };
  entradaSemilla.addEventListener("change", () => {
    const n = semillaValida(entradaSemilla.value);
    if (n === null) { entradaSemilla.value = config.semilla; aviso(t("editor.semillaInvalida"), "aviso"); } else ponerSemilla(n);
  });
  const bloqueSemilla = el("section", { clase: "panel" }, el("h2", { texto: t("editor.semilla") }),
    el("div", { clase: "campo-fila" }, entradaSemilla, boton(`🎲 ${t("editor.otraSemilla")}`, () => ponerSemilla(semillaAzar()))));

  // reacciones
  const soportadas = REACCIONES.filter((k) => modoCapas || info.manifiesto.reacciones?.[k] != null);
  const bloqueReacciones = el("section", { clase: "panel" }, el("h2", { texto: t("editor.reacciones") }),
    soportadas.map((k) => interruptor({ etiqueta: t(`reac.${k}`), ayuda: k === "sonido" ? t("reac.sonidoAyuda") : null, valor: !!config.reacciones?.[k], alCambiar: (v) => cambiarConfig({ reacciones: { [k]: v } }) })));
  if (!soportadas.length) bloqueReacciones.append(el("p", { clase: "ayuda", texto: t("editor.sinReacciones") }));

  // ---- barra de la vista previa ----
  const deslHora = deslizador({ etiqueta: t("editor.hora"), min: 0, max: 1439, paso: 5, valor: horaInicial, formato: horaATexto,
    alCambiar: (m) => { vista.hora(m); if (activo()) { simulandoHora = true; puente.llamar("hora.simular", { minutos: m }).catch(() => {}); } } });
  const interSonido = interruptor({ etiqueta: t("editor.probarSonido"), valor: false, alCambiar: (v) => vista.sonido(v) });
  const barraVista = el("div", { clase: "vp-barra-controles" }, deslHora, interSonido,
    boton(t("editor.recargar"), () => vista.recargar()));

  // ---- barra superior ----
  const nombreEl = propio
    ? el("input", { type: "text", clase: "editor-nombre", maxlength: 40, value: nombreFondo(info, ctx.idioma()), "aria-label": t("editor.nombre") })
    : el("h1", { clase: "editor-nombre", texto: nombreFondo(info, ctx.idioma()) });
  if (propio) nombreEl.addEventListener("change", async () => {
    const n = nombreValido(nombreEl.value);
    if (!n) { nombreEl.value = nombreFondo(ctx.estado().fondos.find((f) => f.id === id) ?? info, ctx.idioma()); aviso(t("error.nombre.invalido"), "error"); return; }
    try { await puente.llamar("fondo.renombrar", { fondo: id, nombre: n }); } catch (e) { aviso(ctx.errorMsg(e.codigo), "error"); }
  });
  const marcaSinGuardar = el("span", { clase: "sin-guardar", hidden: true, texto: "●", title: t("editor.sinGuardar"), role: "img", "aria-label": t("editor.sinGuardar") });
  function marcar() { marcaSinGuardar.hidden = !sinGuardar; }

  const botonDeshacer = boton("↶", () => aplicarHistorial(historial.deshacer()), "secundario", { clase: "boton secundario icono", "aria-label": t("editor.deshacer"), title: t("editor.deshacer") });
  const botonRehacer = boton("↷", () => aplicarHistorial(historial.rehacer()), "secundario", { clase: "boton secundario icono", "aria-label": t("editor.rehacer"), title: t("editor.rehacer") });
  function estadoHistorial() { botonDeshacer.disabled = !historial.puedeDeshacer; botonRehacer.disabled = !historial.puedeRehacer; }
  function aplicarHistorial(capas) {
    if (!capas) return;
    modelo.capas = capas; modelo.sel = Math.max(0, Math.min(modelo.sel, capas.length - 1));
    sinGuardar = true; marcar(); estadoHistorial();
    panelCapas.render(); panelProps.render(); vista.capas(docCapas());
  }
  estadoHistorial();

  async function guardar(aplicar) {
    try {
      await enviarConfig();
      if (modoCapas) {
        const r = await puente.llamar("capas.guardar", { fondo: id, capas: docCapas() });
        const norm = Array.isArray(r.capas) ? r.capas : r.capas?.capas;
        if (Array.isArray(norm)) { modelo.capas = copia(norm); modelo.sel = Math.max(0, Math.min(modelo.sel, norm.length - 1)); panelCapas.render(); panelProps.render(); vista.capas(docCapas()); }
        historial.reiniciar(modelo.capas); estadoHistorial();
      }
      sinGuardar = false; marcar();
      if (aplicar) await puente.llamar("fondo.aplicar", { monitor: ctx.pantalla() ?? "todos", fondo: id });
      aviso(t(aplicar ? "editor.guardadoAplicado" : "editor.guardado"), "ok");
      await capturarMiniatura();
    } catch (e) { aviso(e.codigo ? ctx.errorMsg(e.codigo) : t("error.guardar"), "error"); }
  }

  // Barra superior fija (C23): Volver, nombre, sin guardar | deshacer/rehacer o restaurar, Guardar, Guardar y aplicar.
  ctx.ponerBarra({
    titulo: [boton(`← ${t("editor.volver")}`, () => ctx.volver(), "secundario", { clase: "boton secundario volver" }), nombreEl, marcaSinGuardar],
    acciones: [
      ...(modoCapas ? [botonDeshacer, botonRehacer] : panelControles.hayControles ? [boton(t("editor.restaurar"), () => panelControles.restaurar())] : []),
      boton(t("editor.guardar"), () => guardar(false)),
      boton(t("editor.guardarAplicar"), () => guardar(true), "primario"),
    ],
  });

  const pie = el("div", { clase: "editor-pie" },
    info.origen === "fabrica"
      ? [el("p", { clase: "banner", texto: t("editor.fabrica") }), boton(t("fondos.duplicarEditar"), () => ctx.duplicarYEditar(id), "secundario")]
      : [boton(t("fondos.duplicar"), () => ctx.duplicarYEditar(id)),
        boton(t("editor.abrirCarpeta"), () => puente.llamar("carpeta.abrir", { fondo: id }).catch((e) => aviso(ctx.errorMsg(e.codigo), "error")))]);

  // Tres paneles de alto fijo; cada uno scrollea por dentro. Bajo 960 px, izquierda y derecha son dos pestañas (CSS).
  const izquierda = el("aside", { clase: "editor-col editor-izq", id: "editor-izq", role: "tabpanel" }, modoCapas ? panelCapas.el : panelControles.el);
  const centro = el("div", { clase: "editor-centro" }, vista.el, el("p", { clase: "ayuda", texto: t("editor.ayudaVista") }), barraVista, pie);
  const derecha = el("aside", { clase: "editor-col editor-der", id: "editor-der", role: "tabpanel" }, modoCapas ? panelProps.el : null,
    el("section", { clase: "panel" }, el("h2", { texto: t("color.titulo") }), circulo.el), bloqueSemilla, bloqueReacciones);
  const pestanas = el("div", { clase: "editor-pestanas segmentos", role: "tablist" },
    [["izq", modoCapas ? "editor.pestanaCapas" : "editor.pestanaAjustes"], ["der", modoCapas ? "editor.pestanaProps" : "editor.pestanaColor"]].map(([lado, clave]) =>
      el("button", { type: "button", clase: "segmento", role: "tab", "data-lado": lado, "aria-controls": `editor-${lado}`, texto: t(clave), title: t(clave), onClick: () => elegirPestana(lado) })));
  const raiz = el("div", { clase: "editor" }, pestanas, izquierda, centro, derecha);
  function elegirPestana(lado) {
    raiz.dataset.pestana = lado;
    for (const b of pestanas.children) b.setAttribute("aria-selected", String(b.dataset.lado === lado));
  }
  elegirPestana("izq");
  cont.replaceChildren(raiz);
  vista.iniciar();

  return {
    haySinGuardar: () => sinGuardar,
    idioma(nuevo) { vista.idioma(nuevo); },
    async destruir() {
      destruido = true;
      await enviarConfig();
      vista.destruir();
      if (simulandoHora) puente.llamar("hora.simular", { minutos: null }).catch(() => {});
    },
  };
}
