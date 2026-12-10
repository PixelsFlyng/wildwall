// Vista previa del editor: el fondo en un iframe del tamaño del monitor (px CSS) escalado con transform,
// más una capa con íconos y una ventana de prueba arrastrables. Habla el protocolo F2/V1 (modo "vista-previa").
// Como en el escritorio (C15, C51): al agarrar un ícono se manda `iconos` con arrastrando:true y al soltarlo, los rects nuevos con false; la ventana avisa `arrastrando` mientras se mueve.
import { el } from "../componentes.js";
import {
  mensajeIniciar, mensajeRects, mensajeVentanas, mensajeIdioma, mensajePuntero, mensajeClic, mensajeHora, mensajeSonido, mensajeConfig, mensajeCapas,
  mensajeDelFondo, rectAFisico, puntoAFisico, acotarRect, iconosDePrueba, ventanaDePrueba, nivelDePrueba,
} from "../logica.js";

const MAX_HZ = 30;

/**
 * opciones: { t, urlFondos, fondo (de Estado), monitor, idioma, config, capas, hora, alListo(), alError(texto) }
 * Devuelve { el, config(c), capas(c), hora(min), idioma(es|en), sonido(on), ocultarPrueba(bool), rectEnPantalla(), recargar(), destruir() }
 */
export function crearVistaPrevia(op) {
  const { monitor, fondo } = op;
  const escala = monitor.escala > 0 ? monitor.escala : 1;
  const ancho = Math.round(monitor.ancho / escala), alto = Math.round(monitor.alto / escala); // px CSS de la escena
  const url = new URL(op.urlFondos + fondo.entrada, location.href);
  let config = op.config, capas = op.capas ?? null, hora = op.hora, idioma = op.idioma;
  let listo = false, sonidoTimer = 0;

  const iframe = el("iframe", { sandbox: "allow-scripts allow-same-origin", title: op.t("vp.titulo"), tabindex: "-1" });
  const iconos = iconosDePrueba(8).map((r) => acotarRect(r, ancho, alto));
  const ventana = [acotarRect(ventanaDePrueba(ancho, alto), ancho, alto, 200, 120)];
  const nodosIconos = iconos.map((_, i) => nodoIcono(i));
  const nodoVentana = el("div", { clase: "vp-ventana", tabindex: "0", role: "group", "aria-label": op.t("vp.ventana") },
    el("div", { clase: "vp-barra" }, el("span", { clase: "vp-punto" }), el("span", { clase: "vp-punto" }), el("span", { clase: "vp-punto" })),
    el("div", { clase: "vp-asa" }));
  const capa = el("div", { clase: "vp-capa" }, nodosIconos, nodoVentana);
  const escena = el("div", { clase: "vp-escena" }, iframe, capa);
  const marco = el("div", { clase: "vp-marco" }, escena);
  escena.style.width = `${ancho}px`;
  escena.style.height = `${alto}px`;

  const fisicos = (rs) => rs.map((r) => rectAFisico(r, escala));
  const enviar = (m) => { if (listo) iframe.contentWindow?.postMessage(m, url.origin); };

  // ---- envío: íconos al soltar; la ventana, con tope de 30/s mientras se arrastra y el rect final al soltar ----
  let ultimo = 0, timer = 0;
  const enviarIconos = (arrastrando = false) => enviar({ ...mensajeRects("iconos", fisicos(iconos)), arrastrando });
  function enviarVentanas(arrastrando) {
    clearTimeout(timer); timer = 0;
    ultimo = performance.now();
    enviar(mensajeVentanas(fisicos(ventana), arrastrando));
  }
  function ventanaMoviendo() {
    if (timer) return;
    timer = setTimeout(() => enviarVentanas(true), Math.max(0, 1000 / MAX_HZ - (performance.now() - ultimo)));
  }
  const soltar = (clave) => (clave === "iconos" ? enviarIconos(false) : enviarVentanas(false));
  const moviendo = (clave) => { if (clave === "ventanas") ventanaMoviendo(); };

  function pintar() {
    iconos.forEach((r, i) => ponerRect(nodosIconos[i], r));
    ponerRect(nodoVentana, ventana[0]);
  }
  pintar();

  function nodoIcono(i) {
    return el("div", { clase: "vp-icono", tabindex: "0", role: "button", "aria-label": op.t("vp.icono", { n: i + 1 }) }, el("span", { clase: "vp-icono-marca" }));
  }

  // ---- arrastrar ----
  function arrastrable(nodo, rect, { clave, asa, redimensiona }) {
    nodo.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const esAsa = redimensiona && ev.target === redimensiona;
      const barra = asa ? ev.target.closest(asa) : true;
      if (!esAsa && !barra) return;
      ev.preventDefault(); ev.stopPropagation();
      nodo.setPointerCapture(ev.pointerId);
      if (clave === "iconos") enviarIconos(true);
      const k = escena.getBoundingClientRect().width / ancho || 1;
      const x0 = ev.clientX, y0 = ev.clientY, base = { ...rect };
      const mover = (e) => {
        const dx = (e.clientX - x0) / k, dy = (e.clientY - y0) / k;
        if (esAsa) {
          rect.w = Math.max(200, Math.min(base.w + dx, ancho - base.x));
          rect.h = Math.max(120, Math.min(base.h + dy, alto - base.y));
        } else {
          const n = acotarRect({ ...base, x: base.x + dx, y: base.y + dy }, ancho, alto);
          rect.x = n.x; rect.y = n.y;
        }
        ponerRect(nodo, rect); moviendo(clave);
      };
      const fin = () => {
        nodo.removeEventListener("pointermove", mover); nodo.removeEventListener("pointerup", fin); nodo.removeEventListener("pointercancel", fin);
        soltar(clave);
      };
      nodo.addEventListener("pointermove", mover); nodo.addEventListener("pointerup", fin); nodo.addEventListener("pointercancel", fin);
    });
    nodo.addEventListener("keydown", (ev) => {
      const paso = ev.shiftKey ? 40 : 10;
      const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      Object.assign(rect, acotarRect({ ...rect, x: rect.x + d[0], y: rect.y + d[1] }, ancho, alto));
      ponerRect(nodo, rect); moviendo(clave);
    });
    // Con el teclado, soltar la flecha es soltar el ícono o la ventana.
    nodo.addEventListener("keyup", (ev) => { if (ev.key.startsWith("Arrow")) soltar(clave); });
  }
  nodosIconos.forEach((n, i) => arrastrable(n, iconos[i], { clave: "iconos" }));
  const asa = nodoVentana.querySelector(".vp-asa");
  arrastrable(nodoVentana, ventana[0], { clave: "ventanas", asa: ".vp-barra", redimensiona: asa });

  // ---- puntero y clic sobre la parte vacía ----
  let ultimoPuntero = 0;
  const punto = (ev) => puntoAFisico(ev.clientX, ev.clientY, escena.getBoundingClientRect(), ancho, escala);
  capa.addEventListener("pointermove", (ev) => {
    const ahora = performance.now();
    if (ahora - ultimoPuntero < 1000 / MAX_HZ) return;
    ultimoPuntero = ahora;
    const p = punto(ev); enviar(mensajePuntero(p.x, p.y, true));
  });
  capa.addEventListener("pointerleave", () => enviar(mensajePuntero(0, 0, false)));
  capa.addEventListener("click", (ev) => {
    if (ev.target !== capa) return;
    const p = punto(ev); enviar(mensajeClic(p.x, p.y));
  });

  // ---- mensajes del fondo ----
  const alMensaje = (ev) => {
    if (ev.source !== iframe.contentWindow || ev.origin !== url.origin) return;
    const m = mensajeDelFondo(ev.data);
    if (!m) return;
    if (m.tipo === "hola") {
      listo = true;
      iframe.contentWindow.postMessage(mensajeIniciar({
        idioma, pantalla: { ancho: monitor.ancho, alto: monitor.alto, escala }, config, hora,
        iconos: fisicos(iconos), ventanas: fisicos(ventana), capas, recursos: fondo.recursos,
      }), url.origin);
    } else if (m.tipo === "listo") op.alListo?.();
    else op.alError?.(m.texto);
  };
  window.addEventListener("message", alMensaje);

  // ---- escala ----
  function ajustar() {
    const k = Math.min(1, marco.clientWidth / ancho) || 0.1;
    escena.style.transform = `scale(${k})`;
    marco.style.height = `${Math.round(alto * k)}px`;
  }
  const obs = new ResizeObserver(() => requestAnimationFrame(ajustar)); // en el próximo cuadro: evita el aviso de bucle del observer
  obs.observe(marco);

  function cargar() { listo = false; iframe.removeAttribute("src"); iframe.setAttribute("src", url.href); }

  return {
    el: marco,
    iniciar: cargar,
    config(c) { config = c; enviar(mensajeConfig(c)); },
    capas(c) { capas = c; enviar(mensajeCapas(c)); },
    hora(min) { hora = min; enviar(mensajeHora(min)); },
    idioma(nuevo) { const m = mensajeIdioma(nuevo); if (m) { idioma = nuevo; enviar(m); } },
    sonido(activo) {
      clearInterval(sonidoTimer); sonidoTimer = 0;
      if (activo) sonidoTimer = setInterval(() => enviar(mensajeSonido(nivelDePrueba(performance.now()))), 1000 / MAX_HZ);
      else enviar(mensajeSonido(0));
    },
    ocultarPrueba(oculta) { capa.classList.toggle("oculta", oculta); },
    rectEnPantalla() { const r = iframe.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; },
    recargar: cargar,
    destruir() {
      clearInterval(sonidoTimer); clearTimeout(timer); obs.disconnect();
      window.removeEventListener("message", alMensaje);
      iframe.removeAttribute("src"); marco.remove();
    },
  };
}

function ponerRect(nodo, r) {
  nodo.style.left = `${r.x}px`; nodo.style.top = `${r.y}px`;
  nodo.style.width = `${r.w}px`; nodo.style.height = `${r.h}px`;
}
