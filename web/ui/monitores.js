// Pantallas: selector de pantalla, rotación de fondos y la vista "Monitores".
import { el, vaciar, boton, interruptor } from "./componentes.js";
import { nombreFondo } from "./logica.js";

/** Selector "Pantalla 1 | Pantalla 2 | Todas". Con una sola pantalla no se muestra. */
export function selectorPantalla(ctx, alCambiar) {
  const { t } = ctx;
  const monitores = ctx.estado().monitores;
  if (monitores.length < 2) return null;
  const opciones = [...monitores.map((m) => ({ valor: m.id, texto: t("pantalla.n", { n: m.numero }) })), { valor: "todos", texto: t("pantalla.todas") }];
  return el("div", { clase: "segmentos", role: "group", "aria-label": t("pantalla.titulo") },
    opciones.map((o) => el("button", {
      type: "button", clase: "segmento", texto: o.texto, "aria-pressed": String(ctx.pantalla() === o.valor),
      onClick: () => { ctx.ponerPantalla(o.valor); alCambiar(); },
    })));
}

/** Rotación de una pantalla: interruptor, minutos y fondos tildados (máx. 20). */
export function panelRotacion(ctx, monitor) {
  const { t, puente, aviso } = ctx;
  const rot = { ...monitor.rotacion, fondos: [...monitor.rotacion.fondos] };
  const guardar = async () => {
    try { await puente.llamar("rotacion.guardar", { monitor: monitor.id, rotacion: rot }); } catch (e) { aviso(ctx.errorMsg(e.codigo), "error"); }
  };
  const lista = el("div", { clase: "rotacion-fondos", role: "group", "aria-label": t("rotacion.fondos") });
  for (const f of ctx.estado().fondos) {
    const id = `rot-${monitor.id}-${f.id}`;
    const marca = el("input", { type: "checkbox", id, checked: rot.fondos.includes(f.id) });
    marca.addEventListener("change", () => {
      if (marca.checked && rot.fondos.length >= 20) { marca.checked = false; aviso(t("rotacion.maximo"), "aviso"); return; }
      rot.fondos = marca.checked ? [...rot.fondos, f.id] : rot.fondos.filter((x) => x !== f.id);
      guardar();
    });
    lista.append(el("label", { for: id, clase: "chip-marca" }, marca, el("span", { texto: nombreFondo(f, ctx.idioma()) })));
  }
  const minutos = el("input", { type: "number", min: 1, max: 1440, step: 1, value: rot.minutos, "aria-label": t("rotacion.cada") });
  minutos.addEventListener("change", () => {
    const n = Math.round(Number(minutos.value));
    if (!(n >= 1 && n <= 1440)) { minutos.value = rot.minutos; aviso(t("rotacion.minutosInvalidos"), "aviso"); return; }
    rot.minutos = n; guardar();
  });
  return el("section", { clase: "panel rotacion" },
    el("h3", { texto: `${t("rotacion.titulo")} · ${t("pantalla.n", { n: monitor.numero })}` }),
    interruptor({ etiqueta: t("rotacion.activar"), valor: rot.activa, alCambiar: (v) => { rot.activa = v; guardar(); } }),
    el("div", { clase: "campo-fila" }, el("span", { texto: t("rotacion.cada") }), minutos, el("span", { texto: t("rotacion.minutos") })),
    el("p", { clase: "ayuda", texto: t("rotacion.ayuda") }),
    lista);
}

export function montarMonitores(ctx, cont) {
  const { t } = ctx;
  let sel = 0;
  function render() {
    const est = ctx.estado();
    const monitores = est.monitores;
    sel = Math.min(sel, monitores.length - 1);
    // Rectángulos proporcionales entre sí, en % del ancho disponible: nada depende de los px del monitor.
    const total = monitores.reduce((a, m) => a + m.ancho, 0) || 1;
    const esquema = el("div", { clase: "monitores-esquema", role: "group", "aria-label": t("nav.monitores") }, monitores.map((m, i) => {
      const b = el("button", { type: "button", clase: "monitor-rect", "aria-pressed": String(i === sel), onClick: () => { sel = i; render(); cont.querySelectorAll(".monitor-rect")[i]?.focus(); } },
        el("strong", { texto: t("pantalla.n", { n: m.numero }) }), el("span", { texto: `${m.ancho}×${m.alto}` }));
      b.style.flexGrow = String(m.ancho / total);
      b.style.aspectRatio = `${m.ancho} / ${m.alto}`;
      return b;
    }));
    const m = monitores[sel];
    ctx.ponerBarra({ titulo: el("h1", { texto: t("nav.monitores") }) });
    const hijos = [esquema];
    if (monitores.length === 1) hijos.push(el("p", { clase: "ayuda", texto: t("monitores.unaSola") }));
    if (m) {
      hijos.push(el("h2", { texto: t("monitores.fondoDe", { n: m.numero }) }),
        el("div", { clase: "chips-fondos" }, est.fondos.map((f) => boton(nombreFondo(f, ctx.idioma()), async () => {
          try { await ctx.puente.llamar("fondo.aplicar", { monitor: m.id, fondo: f.id }); ctx.aviso(t("fondos.aplicado"), "ok"); } catch (e) { ctx.aviso(ctx.errorMsg(e.codigo), "error"); }
        }, "secundario", { "aria-pressed": String(m.fondo === f.id) }))),
        panelRotacion(ctx, m));
    }
    vaciar(cont).append(...hijos);
  }
  render();
  return { alEstado: render };
}
