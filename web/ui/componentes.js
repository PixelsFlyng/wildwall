// Componentes de la interfaz. Todo con la API del DOM: el texto entra siempre por textContent.

/** el("div", {clase:"x", texto:"hola", onClick: fn, "aria-label": "..."}, ...hijos) */
export function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "clase") e.className = v;
    else if (k === "texto") e.textContent = v;
    else if (k === "value" || k === "checked" || k === "disabled" || k === "hidden") e[k] = v;
    else if (/^on[A-Z]/.test(k)) { if (typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v); }
    else if (!/^on/i.test(k) && k !== "style") e.setAttribute(k, v === true ? "" : String(v));
  }
  agregar(e, hijos);
  return e;
}

function agregar(padre, hijos) {
  for (const h of hijos.flat(Infinity)) {
    if (h == null || h === false) continue;
    padre.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
}

export function vaciar(nodo) { nodo.replaceChildren(); return nodo; }

let contadorId = 0;
export const idUnico = (prefijo = "ww") => `${prefijo}-${++contadorId}`;

let modalAbierto = false;

/** Modal de confirmación o con un campo de texto. Resuelve {boton: índice, valor}. Esc = botón con `cancelar`.
 *  Hay uno solo a la vez: si ya hay uno abierto, resuelve enseguida con {boton: -1} (como cancelar). */
export function modal({ titulo, texto, campo, botones }) {
  if (modalAbierto) return Promise.resolve({ boton: -1, valor: null });
  modalAbierto = true;
  return new Promise((resolver) => {
    const previo = document.activeElement;
    const idTitulo = idUnico("modal");
    const entrada = campo ? el("input", { type: "text", maxlength: campo.max ?? 40, value: campo.valor ?? "", "aria-label": campo.etiqueta ?? titulo, autocomplete: "off" }) : null;
    const cerrar = (boton) => {
      document.removeEventListener("keydown", teclas, true);
      fondo.remove();
      modalAbierto = false;
      if (previo instanceof HTMLElement && previo.isConnected) previo.focus();
      resolver({ boton, valor: entrada ? entrada.value : null });
    };
    const botonesEl = botones.map((b, i) => el("button", {
      type: "button", clase: `boton ${b.tipo ?? "secundario"}`, texto: b.texto, onClick: () => cerrar(i),
    }));
    const caja = el("div", { clase: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": idTitulo },
      el("h2", { id: idTitulo, texto: titulo }),
      texto ? el("p", { texto }) : null,
      entrada,
      el("div", { clase: "modal-botones" }, botonesEl));
    const fondo = el("div", { clase: "modal-fondo" }, caja);
    const iCancelar = botones.findIndex((b) => b.cancelar);
    const iPred = Math.max(0, botones.findIndex((b) => b.predeterminado));
    function teclas(ev) {
      if (ev.key === "Escape") { ev.preventDefault(); cerrar(iCancelar); return; }
      if (ev.key === "Enter" && entrada && ev.target === entrada) { ev.preventDefault(); cerrar(iPred); return; }
      if (ev.key !== "Tab") return;
      const foco = [...caja.querySelectorAll("input,button")];
      const i = foco.indexOf(document.activeElement);
      ev.preventDefault();
      foco[(i + (ev.shiftKey ? -1 : 1) + foco.length) % foco.length].focus();
    }
    document.addEventListener("keydown", teclas, true);
    document.body.append(fondo);
    (entrada ?? botonesEl[iPred]).focus();
    if (entrada) entrada.select();
  });
}

const MAX_AVISOS = 3;

/** Aviso corto abajo a la derecha (4 s). tipo: ok | error | aviso. Como mucho 3 a la vista: el más viejo se va. */
export function aviso(texto, tipo = "ok") {
  let caja = document.getElementById("avisos");
  if (!caja) { caja = el("div", { id: "avisos", role: "status", "aria-live": "polite" }); document.body.append(caja); }
  const a = el("div", { clase: `aviso aviso-${tipo}`, texto });
  caja.append(a);
  while (caja.children.length > MAX_AVISOS) caja.firstElementChild.remove();
  setTimeout(() => a.remove(), 4000);
}

/** Banda roja con el motivo y un botón para cerrarla (`alCerrar` opcional). Devuelve el elemento. */
export function banda(texto, textoBoton, alCerrar) {
  const b = el("div", { clase: "banda-error", role: "alert" }, el("span", { texto }),
    boton(textoBoton, () => { b.remove(); alCerrar?.(); }));
  return b;
}

function pintarRiel(input) {
  const min = Number(input.min), max = Number(input.max);
  input.style.setProperty("--p", `${max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0}%`);
}

/** Deslizador con nombre y valor. alCambiar mientras se arrastra; alConfirmar al soltar. */
export function deslizador({ etiqueta, min, max, paso, valor, alCambiar, alConfirmar, formato }) {
  const id = idUnico("desl");
  const fmt = formato ?? ((v) => String(Math.round(v * 1000) / 1000));
  const salida = el("output", { for: id, texto: fmt(valor) });
  const input = el("input", { id, type: "range", min, max, step: paso, value: valor });
  pintarRiel(input);
  input.addEventListener("input", () => {
    const v = Number(input.value);
    salida.textContent = fmt(v);
    pintarRiel(input);
    alCambiar?.(v);
  });
  input.addEventListener("change", () => alConfirmar?.(Number(input.value)));
  const raiz = el("div", { clase: "campo deslizador" },
    el("div", { clase: "campo-fila" }, el("label", { for: id, texto: etiqueta }), salida), input);
  raiz.poner = (v) => { input.value = v; salida.textContent = fmt(Number(input.value)); pintarRiel(input); };
  return raiz;
}

/** Interruptor con nombre. Si alCambiar devuelve una promesa (espera al host), queda deshabilitado hasta que termina. */
export function interruptor({ etiqueta, ayuda, valor, alCambiar, id: idPedido, titulo }) {
  const id = idPedido ?? idUnico("int");
  // aria-label: el texto visible puede esconderse (lateral compacto) y el interruptor no puede quedar sin nombre.
  const input = el("input", { id, type: "checkbox", role: "switch", checked: !!valor, "aria-label": etiqueta });
  input.addEventListener("change", () => {
    const r = alCambiar?.(input.checked);
    if (!r || typeof r.then !== "function") return;
    input.disabled = true;
    const listo = () => { input.disabled = false; };
    r.then(listo, listo);
  });
  const raiz = el("div", { clase: "campo interruptor", title: titulo },
    el("label", { for: id }, input, el("span", { clase: "riel", "aria-hidden": "true" }), el("span", { clase: "interruptor-texto", texto: etiqueta })),
    ayuda ? el("p", { clase: "ayuda", texto: ayuda }) : null);
  raiz.poner = (v) => { input.checked = !!v; };
  return raiz;
}

/** opciones: [{valor, texto}] */
export function selector({ etiqueta, opciones, valor, alCambiar }) {
  const id = idUnico("sel");
  const sel = el("select", { id }, opciones.map((o) => el("option", { value: String(o.valor), texto: o.texto })));
  sel.value = String(valor);
  sel.addEventListener("change", () => alCambiar?.(sel.value));
  const raiz = el("div", { clase: "campo selector" }, el("label", { for: id, texto: etiqueta }), sel);
  raiz.poner = (v) => { sel.value = String(v); };
  return raiz;
}

/**
 * Llama a fn y, si devuelve una promesa (espera al host), deja `nodo` deshabilitado hasta que termine:
 * así no hay dobles envíos. Mientras espera, los clics se ignoran.
 */
export function conEspera(nodo, fn) {
  return (ev) => {
    if (nodo.disabled || nodo.dataset.esperando) return;
    const r = fn(ev);
    if (!r || typeof r.then !== "function") return;
    nodo.dataset.esperando = "1";
    nodo.disabled = true;
    const listo = () => { delete nodo.dataset.esperando; nodo.disabled = false; };
    r.then(listo, listo);
  };
}

/** Botón común. tipo: primario | secundario | destructivo. Si onClick devuelve una promesa, se deshabilita hasta que termina. */
export function boton(texto, onClick, tipo = "secundario", extra = {}) {
  const b = el("button", { type: "button", clase: `boton ${tipo}`, texto, ...extra });
  if (typeof onClick === "function") b.addEventListener("click", conEspera(b, onClick));
  return b;
}

/**
 * Control segmentado: opciones [{valor, texto, lang?}], marcado el de `valor` (aria-pressed).
 * alElegir(valor) puede devolver una promesa: mientras espera, todos los botones quedan deshabilitados.
 */
export function segmentado({ etiqueta, opciones, valor, alElegir, id }) {
  const grupo = el("div", { clase: "segmentos", role: "group", "aria-label": etiqueta, id });
  const botones = opciones.map((o) => el("button", {
    type: "button", clase: "segmento", texto: o.texto, lang: o.lang, "data-valor": String(o.valor), "aria-pressed": String(o.valor === valor),
  }));
  for (const [i, b] of botones.entries()) {
    b.addEventListener("click", () => {
      if (grupo.dataset.esperando || b.getAttribute("aria-pressed") === "true") return;
      const r = alElegir?.(opciones[i].valor);
      if (!r || typeof r.then !== "function") return;
      grupo.dataset.esperando = "1";
      for (const x of botones) x.disabled = true;
      const listo = () => { delete grupo.dataset.esperando; for (const x of botones) x.disabled = false; };
      r.then(listo, listo);
    });
  }
  grupo.append(...botones);
  grupo.poner = (v) => { opciones.forEach((o, i) => botones[i].setAttribute("aria-pressed", String(o.valor === v))); };
  return grupo;
}
