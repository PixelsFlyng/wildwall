// Lo vivo de Terminal: la lluvia de caracteres (pasa por detrás de las islas: nunca se dibuja sobre la
// tierra), las líneas de código decorativo que escribe el clic y el aviso con el cursor en una esquina libre.
// Todo el texto es inventado y genérico.
import { muestrear, factorCalma } from "../_sdk/wildwall.js";
import { FUENTE, glifo } from "./glifos.js";

const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);

const CODIGO = [
  { es: "isla.crecer(0.6);", en: "island.grow(0.6);" },
  { es: "for (const r of raices) r.brotar();", en: "for (const r of roots) r.sprout();" },
  { es: "if (marea > 3) calma.esperar(600);", en: "if (tide > 3) calm.wait(600);" },
  { es: "mapa.sembrar(semilla, 42);", en: "map.seed(seed, 42);" },
  { es: "orilla.ondular({ suave: true });", en: "shore.ripple({ soft: true });" },
  { es: "listo: 0 errores, 13 islas", en: "done: 0 errors, 13 islands" },
];
const AVISO = [
  { es: "wildwall:~$ mareas --suave", en: "wildwall:~$ tides --gentle" },
  { es: "  orilla ........ viva", en: "  shore ......... alive" },
  { es: "  raices ........ 100%", en: "  roots ......... 100%" },
  { es: "wildwall:~$ ", en: "wildwall:~$ " },
];
const PROMPT = "wildwall:~$";
const ESCRIBIR = 28; // caracteres por segundo

export function crearLluvia() {
  const lineas = []; // {x, y, t0, n}
  let pendientes = [], cuenta = 0;

  /** La lluvia: columnas que caen a saltos de una celda, con su estela que se apaga. */
  function dibujarLluvia(c, e, v, t, A, brillo, lugar) {
    const px = e.px, colW = 16 * px, filaH = A.tam * 1.05, cols = Math.ceil(e.ancho / colW), filas = Math.ceil(e.alto / filaH);
    const velocidad = (v.lluvia ?? 50) / 50, sonido = 1 + 1.2 * e.sonido, lejos = 10 * px;
    const pt = e.reacciones.puntero && e.puntero.dentro ? e.puntero : null, radio = 110 * px;
    const base = 0.18 * brillo * sonido;
    for (let i = 0; i < cols; i++) {
      const h1 = hash(i, 1.3 + e.semilla * 0.001), h2 = hash(i, 7.1), h3 = hash(i, 3.7);
      const largo = 6 + Math.floor(10 * h2), ciclo = filas + largo + Math.floor(filas * (0.3 + 0.6 * h3));
      const cabeza = Math.floor(fract(h1 + (t * (3 + 9 * h3) * velocidad) / ciclo) * ciclo);
      const x = i * colW + colW / 2;
      for (let k = 0; k < largo; k++) {
        const fila = cabeza - k;
        if (fila < 0 || fila >= filas) continue;
        const y = fila * filaH + filaH / 2;
        if (muestrear(e.campo, x, y) < lejos || (lugar && x > lugar.x - colW && x < lugar.x + 240 * px && y > lugar.y - filaH && y < lugar.y + 4 * A.tam * 1.45)) continue;
        let a = base * (k === 0 ? 1.8 : 1 - k / largo);
        if (pt) { const d = Math.hypot(x - pt.x, y - pt.y); if (d < radio) a *= 1 + 2.2 * (1 - d / radio); }
        const cambia = Math.floor(t * 1.5 + hash(i, fila) * 5);
        c.globalAlpha = Math.min(1, a);
        glifo(c, A, Math.floor(hash(i * 31 + fila, cambia) * A.n), x, y, k === 0 ? 1 : 0);
      }
    }
    c.globalAlpha = 1;
  }

  /** Las líneas que escribe el clic: aparecen de a un caracter, quedan y se apagan; nunca sobre un ícono. */
  function dibujarLineas(c, e, t, color, brillo) {
    for (const l of pendientes) l.t0 = t;
    lineas.push(...pendientes);
    pendientes = [];
    if (!lineas.length) return;
    const tam = Math.round(12 * e.px), ancho = tam * 0.55;
    c.font = `${tam}px ${FUENTE}`;
    c.textBaseline = "middle";
    c.fillStyle = color;
    for (let i = lineas.length - 1; i >= 0; i--) {
      const l = lineas[i], texto = e.t(CODIGO[l.n % CODIGO.length]), edad = t - l.t0;
      const visibles = Math.min(texto.length, Math.floor(edad * ESCRIBIR)), escrita = texto.length / ESCRIBIR;
      const a = edad < escrita + 2.5 ? 1 : 1 - (edad - escrita - 2.5);
      if (a <= 0 || edad < 0) { lineas.splice(i, 1); continue; }
      for (let k = 0; k <= visibles; k++) {
        const x = l.x + k * ancho, ch = k === visibles ? (Math.floor(edad * 3) % 2 ? "" : "_") : texto[k];
        const f = factorCalma(e, x + ancho / 2, l.y);
        if (!ch || f <= 0.01) continue;
        c.globalAlpha = Math.min(1, 0.85 * a * f * brillo);
        c.fillText(ch, x, l.y);
      }
    }
    c.globalAlpha = 1;
  }

  /** El aviso de la esquina libre, con el cursor "_" que parpadea. */
  function dibujarAviso(c, e, t, lugar, color, acento, brillo) {
    if (!lugar) return;
    const tam = Math.round(12 * e.px), alto = tam * 1.45;
    // en un reacomodo puede crecer una isla debajo: nunca sobre un ícono
    let f = 1;
    for (let j = 0; j < 4; j++) for (let i = 0; i <= 4; i++) f = Math.min(f, factorCalma(e, lugar.x + (240 * e.px * i) / 4, lugar.y + j * alto));
    if (f <= 0.02) return;
    c.font = `${tam}px ${FUENTE}`;
    c.textBaseline = "middle";
    c.globalAlpha = Math.min(1, 0.5 * brillo) * f;
    AVISO.forEach((l, i) => {
      const texto = e.t(l), y = lugar.y + i * alto;
      if (texto.startsWith(PROMPT)) {
        c.fillStyle = acento;
        c.fillText(PROMPT, lugar.x, y);
        c.fillStyle = color;
        c.fillText(texto.slice(PROMPT.length), lugar.x + c.measureText(PROMPT).width, y);
      } else { c.fillStyle = color; c.fillText(texto, lugar.x, y); }
    });
    c.fillStyle = color;
    if (Math.floor(t / 0.53) % 2 === 0) {
      const ultima = e.t(AVISO[AVISO.length - 1]);
      c.globalAlpha = Math.min(1, 0.85 * brillo) * f;
      c.fillText("_", lugar.x + c.measureText(ultima).width, lugar.y + (AVISO.length - 1) * alto);
    }
    c.globalAlpha = 1;
  }

  return {
    dibujarLluvia, dibujarLineas, dibujarAviso,
    clic(x, y) { if (lineas.length + pendientes.length < 6) pendientes.push({ x, y, n: cuenta++ }); },
  };
}

/** Una esquina (o un lugar) libre de islas para el aviso, del tamaño del texto; null si no hay. */
export function ubicarAviso(e) {
  if (!e.campo) return null;
  const px = e.px, w = 240 * px, h = 4 * 12 * 1.45 * px, m = 28 * px;
  const libre = (x, y) => {
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 6; i++) if (muestrear(e.campo, x + (w * i) / 6, y - 10 * px + ((h + 10 * px) * j) / 4) < 14 * px) return false;
    return true;
  };
  const lugares = [[e.ancho - w - m, e.alto - h - m], [e.ancho - w - m, m + 8 * px], [m, e.alto - h - m], [m, m + 8 * px]];
  for (let j = 1; j < 6; j++) for (let i = 1; i < 6; i++) lugares.push([(e.ancho - w) * (i / 6), (e.alto - h) * (j / 6)]);
  for (const [x, y] of lugares) if (libre(x, y)) return { x, y };
  return null;
}
