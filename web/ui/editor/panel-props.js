// Formulario de la capa elegida, armado desde esquema-capas.json (tipos, rangos, opciones y defectos).
import { el, vaciar, deslizador, interruptor, selector, boton } from "../componentes.js";
import { ROLES } from "./circulo.js";

const IMAGEN_OK = /^img\/[a-z0-9-]{1,40}\.(png|webp|jpg)$/;

/** opciones: { t, esquema, modelo, fondoId, puente, soloLectura, alEditar(confirmar), aviso, codigoAMensaje } */
export function crearPanelProps({ t, esquema, modelo, fondoId, puente, soloLectura, alEditar, aviso, codigoAMensaje }) {
  const cuerpo = el("div", { clase: "props-cuerpo" });
  const raiz = el("section", { clase: "panel" }, el("h2", { texto: t("editor.propiedades") }), cuerpo);

  function campo(capa, clave, def, tipo) {
    const etiqueta = t(`capas.${tipo}.${clave}`);
    const poner = (v, confirmar = true) => { capa[clave] = v; alEditar(confirmar); };
    switch (def.t) {
      case "numero": case "entero":
        return deslizador({ etiqueta, min: def.min, max: def.max, paso: def.paso ?? 1, valor: capa[clave],
          alCambiar: (v) => poner(v, false), alConfirmar: (v) => poner(v, true) });
      case "bool":
        return interruptor({ etiqueta, valor: capa[clave], alCambiar: (v) => poner(v) });
      case "opcion":
        return selector({ etiqueta, opciones: def.opciones.map((o) => ({ valor: o, texto: t(`capas.opcion.${o}`) })), valor: capa[clave], alCambiar: (v) => poner(v) });
      case "color":
        return selector({ etiqueta, opciones: ROLES.map((rol, i) => ({ valor: i, texto: `${i + 1} · ${t(`color.rol.${rol}`)}` })), valor: capa[clave], alCambiar: (v) => poner(Number(v)) });
      case "imagen": {
        const nombre = el("span", { clase: "imagen-nombre" });
        const pintar = () => { nombre.textContent = IMAGEN_OK.test(capa[clave] ?? "") ? capa[clave] : t("editor.sinImagen"); };
        pintar();
        const elegir = boton(t("editor.elegirImagen"), async () => {
          try {
            const r = await puente.llamar("imagen.agregar", { fondo: fondoId });
            if (IMAGEN_OK.test(r?.imagen ?? "")) { poner(r.imagen); pintar(); }
          } catch (e) { if (e.codigo !== "cancelado") aviso(codigoAMensaje(e.codigo), "error"); }
        });
        return el("div", { clase: "campo" }, el("span", { clase: "etiqueta", texto: etiqueta }), el("div", { clase: "campo-fila" }, nombre, elegir));
      }
      default: return null;
    }
  }

  function render() {
    vaciar(cuerpo);
    const capa = modelo.capas[modelo.sel];
    if (!capa || !esquema.tipos[capa.tipo]) { cuerpo.append(el("p", { clase: "ayuda", texto: t("editor.elegirCapa") })); return; }
    const campos = [interruptor({ etiqueta: t("capas.visible"), valor: capa.visible, alCambiar: (v) => { capa.visible = v; alEditar(true); } })];
    for (const [clave, def] of Object.entries(esquema.tipos[capa.tipo].props)) campos.push(campo(capa, clave, def, capa.tipo));
    cuerpo.append(el("h3", { texto: t(`capas.tipo.${capa.tipo}`) }), ...campos.filter(Boolean));
    if (soloLectura) cuerpo.querySelectorAll("input,select,button").forEach((e) => { e.disabled = true; });
  }
  render();
  return { el: raiz, render };
}
