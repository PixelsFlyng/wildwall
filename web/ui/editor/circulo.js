// Círculo cromático: anillo de tono + cuadro de saturación y brillo, esquemas y 5 muestras editables.
import { aHsl, deHsl, esquema, esHex } from "../../comun/color.js";
import { el } from "../componentes.js";

const TAM = 168, R = 80, r = 62, MITAD = 42; // anillo exterior, interior y medio lado del cuadro
export const ESQUEMAS = ["complementario", "analogo", "triada", "monocromo"];
export const ROLES = ["fondo", "tierra", "borde", "acento", "detalle"];

export function hexAHsv(hex) {
  const [h, s, l] = aHsl(hex);
  const v = l + s * Math.min(l, 1 - l);
  return { h, s: v === 0 ? 0 : 2 * (1 - l / v), v };
}

export function hsvAHex({ h, s, v }) {
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return deHsl(h, sl, l);
}

const acotar = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * opciones: { t, paleta (5 hex), paletas ([{nombre:{es,en}, colores}] del manifiesto), idioma, alCambiar(paleta) }
 * Devuelve { el, poner(paleta) }
 */
export function crearCirculo({ t, paleta, paletas = [], idioma, alCambiar }) {
  let actual = paleta.slice();
  let hsv = hexAHsv(esHex(actual[3]) ? actual[3] : "#f0128e");
  let tipo = "complementario";
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = el("canvas", { clase: "circulo", width: TAM * dpr, height: TAM * dpr, tabindex: "0", role: "application", "aria-label": t("color.circulo"), "aria-describedby": "circulo-ayuda" });
  canvas.style.width = `${TAM}px`;
  canvas.style.height = `${TAM}px`;
  const ctx = canvas.getContext("2d");

  function dibujar() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, TAM, TAM);
    const c = TAM / 2;
    const g = ctx.createConicGradient(-Math.PI / 2, c, c);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, deHsl(i * 60, 1, 0.5));
    ctx.lineWidth = R - r; ctx.strokeStyle = g;
    ctx.beginPath(); ctx.arc(c, c, (R + r) / 2, 0, Math.PI * 2); ctx.stroke();
    const x0 = c - MITAD, y0 = c - MITAD, lado = MITAD * 2;
    ctx.fillStyle = deHsl(hsv.h, 1, 0.5); ctx.fillRect(x0, y0, lado, lado);
    const gb = ctx.createLinearGradient(x0, 0, x0 + lado, 0);
    gb.addColorStop(0, "#fff"); gb.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gb; ctx.fillRect(x0, y0, lado, lado);
    const gn = ctx.createLinearGradient(0, y0, 0, y0 + lado);
    gn.addColorStop(0, "rgba(0,0,0,0)"); gn.addColorStop(1, "#000");
    ctx.fillStyle = gn; ctx.fillRect(x0, y0, lado, lado);
    // los 5 colores de la paleta sobre el anillo
    actual.forEach((hex) => { if (esHex(hex)) punto(posAnillo(aHsl(hex)[0]), hex, 4, "#000"); });
    punto(posAnillo(hsv.h), deHsl(hsv.h, 1, 0.5), 7, "#fff");
    punto([x0 + hsv.s * lado, y0 + (1 - hsv.v) * lado], hsvAHex(hsv), 6, "#fff");
  }
  const posAnillo = (h) => {
    const a = (h * Math.PI) / 180 - Math.PI / 2, rm = (R + r) / 2;
    return [TAM / 2 + Math.cos(a) * rm, TAM / 2 + Math.sin(a) * rm];
  };
  function punto([x, y], color, radio, borde) {
    ctx.beginPath(); ctx.arc(x, y, radio, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = borde; ctx.stroke();
  }

  function aplicarEsquema() {
    actual = esquema(hsvAHex(hsv), tipo);
    refrescar(); alCambiar(actual.slice());
  }

  // ---- mouse y toque ----
  let zona = null;
  const local = (ev) => {
    const b = canvas.getBoundingClientRect();
    return [((ev.clientX - b.left) / b.width) * TAM, ((ev.clientY - b.top) / b.height) * TAM];
  };
  function mover(ev) {
    const [x, y] = local(ev), c = TAM / 2;
    if (zona === "anillo") hsv = { ...hsv, h: ((Math.atan2(y - c, x - c) * 180) / Math.PI + 90 + 360) % 360 };
    else hsv = { ...hsv, s: acotar((x - (c - MITAD)) / (MITAD * 2), 0, 1), v: acotar(1 - (y - (c - MITAD)) / (MITAD * 2), 0, 1) };
    aplicarEsquema();
  }
  canvas.addEventListener("pointerdown", (ev) => {
    const [x, y] = local(ev), c = TAM / 2, d = Math.hypot(x - c, y - c);
    if (d > R + 2) return;
    zona = d >= r - 2 ? "anillo" : "cuadro";
    canvas.setPointerCapture(ev.pointerId); canvas.focus(); mover(ev);
  });
  canvas.addEventListener("pointermove", (ev) => { if (zona) mover(ev); });
  const soltar = () => { zona = null; };
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  // ---- teclado: ←→ tono, ↑↓ brillo, Mayús+←→ saturación ----
  canvas.addEventListener("keydown", (ev) => {
    const paso = ev.ctrlKey ? 15 : 3;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      const s = ev.key === "ArrowLeft" ? -1 : 1;
      hsv = ev.shiftKey ? { ...hsv, s: acotar(hsv.s + s * 0.04, 0, 1) } : { ...hsv, h: (hsv.h + s * paso + 360) % 360 };
    } else if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
      hsv = { ...hsv, v: acotar(hsv.v + (ev.key === "ArrowUp" ? 0.04 : -0.04), 0, 1) };
    } else return;
    ev.preventDefault(); aplicarEsquema();
  });

  // ---- esquemas, muestras y paletas del fondo ----
  const botonesEsquema = ESQUEMAS.map((e) => el("button", {
    type: "button", clase: "boton secundario chico", texto: t(`color.${e}`), "aria-pressed": e === tipo ? "true" : "false",
    onClick: () => { tipo = e; botonesEsquema.forEach((b, i) => b.setAttribute("aria-pressed", String(ESQUEMAS[i] === tipo))); aplicarEsquema(); },
  }));
  const muestras = ROLES.map((rol, i) => {
    const input = el("input", { type: "color", value: esHex(actual[i]) ? actual[i] : "#000000", "aria-label": `${t("color.muestra")}: ${t(`color.rol.${rol}`)}` });
    input.addEventListener("input", () => {
      if (!esHex(input.value)) return;
      actual[i] = input.value;
      if (i === 3) hsv = hexAHsv(input.value);
      dibujar(); alCambiar(actual.slice());
    });
    return { input, caja: el("div", { clase: "muestra" }, input, el("span", { texto: t(`color.rol.${rol}`) })) };
  });
  const presets = el("div", { clase: "paletas-fondo" }, paletas.map((p) => el("button", {
    type: "button", clase: "paleta-fondo", title: p.nombre?.[idioma] ?? p.nombre?.es ?? "", "aria-label": p.nombre?.[idioma] ?? p.nombre?.es ?? "",
    onClick: () => { poner(p.colores); alCambiar(actual.slice()); },
  }, p.colores.map((c) => { const s = el("span", { clase: "mini" }); if (esHex(c)) s.style.background = c; return s; }))));

  function refrescar() {
    muestras.forEach((m, i) => { if (esHex(actual[i])) m.input.value = actual[i]; });
    dibujar();
  }
  function poner(nueva) {
    if (!Array.isArray(nueva) || nueva.length !== 5 || !nueva.every(esHex)) return;
    actual = nueva.slice(); hsv = hexAHsv(actual[3]); refrescar();
  }

  const raiz = el("div", { clase: "color-panel" },
    paletas.length ? presets : null,
    canvas,
    el("p", { id: "circulo-ayuda", clase: "ayuda", texto: t("color.ayuda") }),
    el("div", { clase: "esquemas", role: "group", "aria-label": t("color.esquema") }, botonesEsquema),
    el("div", { clase: "muestras" }, muestras.map((m) => m.caja)));
  refrescar();
  return { el: raiz, poner };
}
