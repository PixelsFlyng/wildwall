// El cielo del cosmos: nebulosa con nudos y franjas de polvo oscuro (fbm deformado, a baja resolución),
// estrellas lejanas, dos cúmulos y una galaxia chica. No depende de los íconos: se repinta igual en cualquier zona.
import { crearCapa, crearAzar, crearRuido, muestrear } from "../_sdk/wildwall.js";
import { aRgb, conAlfa, mezclar } from "../../comun/color.js";

const TAU = Math.PI * 2, RED = 4; // la nebulosa se calcula a 1/4 y se agranda suavizada
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Nebulosa opaca (con el fondo) a baja resolución. Depende de la paleta, la semilla, el tamaño y "nebulosa". */
export function hornearNebulosa(e, v, pal) {
  const w = Math.ceil(e.ancho / RED) + 1, h = Math.ceil(e.alto / RED) + 1, capa = crearCapa(w, h);
  const img = capa.ctx.createImageData(w, h), k = v.nebulosa / 100;
  const r1 = crearRuido(e.semilla + 1), r2 = crearRuido(e.semilla + 2), r3 = crearRuido(e.semilla + 3), r4 = crearRuido(e.semilla + 4);
  const f = aRgb(pal[0]), a = aRgb(pal[1]), b = aRgb(pal[2]);
  const na = aRgb(mezclar(pal[1], pal[4], 0.45)), nb = aRgb(mezclar(pal[2], pal[4], 0.5)); // nudos de emisión
  const esc = (0.0021 * RED) / e.px;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i * esc, y = j * esc;
      const wx = r3.fbm(x * 0.6, y * 0.6, 3) * 1.4, wy = r3.fbm(x * 0.6 + 31, y * 0.6 - 17, 3) * 1.4;
      const n1 = suave(-0.35, 0.5, r1.fbm(x + wx, y + wy, 5)) * k;
      const n2 = suave(-0.3, 0.5, r2.fbm(x - wy + 9, y + wx - 4, 5)) * k;
      // Franjas de polvo: crestas del ruido que oscurecen la nebulosa
      const cresta = 1 - Math.abs(r4.fbm(x * 1.5 + wx * 0.5, y * 1.5, 4));
      const polvo = suave(0.72, 0.96, cresta) * 0.75;
      const nucleo = suave(0.35, 0.8, r1.fbm(x * 2.2 + 5, y * 2.2 + 5, 3)) * n1;
      const nucleo2 = suave(0.4, 0.85, r2.fbm(x * 2.5 - 3, y * 2.5 + 8, 3)) * n2;
      const o = (j * w + i) * 4;
      for (let q = 0; q < 3; q++) {
        const c = f[q] + (a[q] - f[q]) * n1 * 1.5 + (b[q] - f[q]) * n2 * 1.4 + (na[q] - f[q]) * nucleo * 0.75 + (nb[q] - f[q]) * nucleo2 * 0.6;
        img.data[o + q] = Math.max(0, Math.min(255, f[q] + (c - f[q]) * (1 - polvo * Math.min(1, n1 + n2))));
      }
      img.data[o + 3] = 255;
    }
  capa.ctx.putImageData(img, 0, 0);
  return capa;
}

/** Estrellas lejanas, cúmulos y galaxia: posiciones fijas por semilla y tamaño (px de canvas). */
export function prepararCielo(e, v) {
  const W = e.ancho, H = e.alto, px = e.px, azar = crearAzar(e.semilla + 41);
  const estrellas = [];
  const n = Math.round(((W * H) / (px * px)) * 0.0011 * (0.2 + v.estrellas / 60));
  const sumar = (x, y) => {
    const m = Math.pow(azar.sig(), 4);
    estrellas.push({ x, y, s: (0.5 + m * 1.6) * px, a: 0.25 + 0.75 * Math.pow(azar.sig(), 1.5), tinte: azar.entero(0, 2), gran: m > 0.8 });
  };
  for (let i = 0; i < n; i++) sumar(azar.sig() * W, azar.sig() * H);
  for (let c = 0; c < 2; c++) { // cúmulos: nubes de estrellas apretadas
    const cx = azar.entre(0.1, 0.9) * W, cy = azar.entre(0.1, 0.9) * H, rad = azar.entre(40, 90) * px;
    for (let i = 0; i < 50 + v.estrellas; i++) sumar(cx + azar.gauss() * rad * 0.5, cy + azar.gauss() * rad * 0.5);
  }
  // La galaxia va donde más lejos quede de los claros (entre 12 lugares al azar)
  let gx = W / 2, gy = H / 2, lejos = -Infinity;
  for (let i = 0; i < 12; i++) {
    const x = azar.entre(0.12, 0.88) * W, y = azar.entre(0.12, 0.88) * H, d = e.campo ? muestrear(e.campo, x, y) : 0;
    if (d > lejos) { lejos = d; gx = x; gy = y; }
  }
  const galaxia = { x: gx, y: gy, r: azar.entre(40, 64) * px, giro: azar.entre(0, TAU), incl: azar.entre(0.35, 0.6), semilla: azar.entero(1, 9999) };
  return { estrellas, galaxia };
}

const colorEstrella = (pal, tinte) => (tinte === 0 ? pal[4] : mezclar(pal[4], pal[tinte], 0.35));

function dibujarGalaxia(c, g, pal, px) {
  const azar = crearAzar(g.semilla);
  c.save();
  c.translate(g.x, g.y); c.rotate(g.giro); c.scale(1, g.incl);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, g.r * 1.3);
  halo.addColorStop(0, conAlfa(mezclar(pal[4], pal[1], 0.3), 0.7));
  halo.addColorStop(0.25, conAlfa(mezclar(pal[1], pal[4], 0.2), 0.3)); halo.addColorStop(1, conAlfa(pal[1], 0));
  c.fillStyle = halo; c.beginPath(); c.arc(0, 0, g.r * 1.3, 0, TAU); c.fill();
  // Dos brazos en espiral de puntitos
  for (let brazo = 0; brazo < 2; brazo++)
    for (let i = 0; i < 70; i++) {
      const t = i / 70, ang = brazo * Math.PI + t * 3.4, rad = g.r * (0.12 + 0.95 * t);
      const x = Math.cos(ang) * rad + azar.entre(-3, 3) * px, y = Math.sin(ang) * rad + azar.entre(-3, 3) * px;
      c.fillStyle = conAlfa(t < 0.3 ? pal[4] : mezclar(pal[4], pal[2], 0.4), 0.5 * (1 - t) + 0.12);
      c.fillRect(x, y, 1.2 * px, 1.2 * px);
    }
  c.fillStyle = conAlfa(pal[4], 0.85); c.beginPath(); c.arc(0, 0, 1.8 * px, 0, TAU); c.fill();
  c.restore();
}

/** Pinta el cielo (nebulosa, estrellas y galaxia). Con `zona`, solo lo que cae en ella (el que llama recorta). */
export function pintarCielo(c, e, neb, cielo, pal, zona = null) {
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  c.drawImage(neb.canvas, 0, 0, neb.canvas.width * RED, neb.canvas.height * RED);
  const px = e.px, afuera = (x, y, m) => zona && (x < zona.x - m || x > zona.x + zona.w + m || y < zona.y - m || y > zona.y + zona.h + m);
  for (const s of cielo.estrellas) {
    if (afuera(s.x, s.y, 12 * px)) continue;
    const col = colorEstrella(pal, s.tinte);
    if (s.gran) { // las grandes, con un brillo suave y cuatro puntas
      const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.s * 5);
      g.addColorStop(0, conAlfa(col, 0.35 * s.a)); g.addColorStop(1, conAlfa(col, 0));
      c.fillStyle = g; c.fillRect(s.x - s.s * 5, s.y - s.s * 5, s.s * 10, s.s * 10);
      c.fillStyle = conAlfa(col, 0.22 * s.a);
      c.fillRect(s.x - s.s * 4, s.y - 0.35 * px, s.s * 8, 0.7 * px);
      c.fillRect(s.x - 0.35 * px, s.y - s.s * 4, 0.7 * px, s.s * 8);
    }
    c.fillStyle = conAlfa(col, s.a);
    c.fillRect(s.x - s.s / 2, s.y - s.s / 2, s.s, s.s);
  }
  const g = cielo.galaxia;
  if (!afuera(g.x, g.y, g.r * 1.4)) dibujarGalaxia(c, g, pal, px);
}
