// Las tierras del mapa: costa con detalle fino, líneas de agua, rayado, punteado, montes y bosques.
// El campo del SDK tiene la costa en el nivel 0 (negativo = tierra); acá se le suma el detalle fino.
import { muestrear, crearRuido, enNucleo } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";
import { camino, toca, adentro, patronCortado } from "./etapas.js";

/** Azar fijo por celda: el mismo lugar da siempre lo mismo, así mover un ícono no revuelve todo el mapa. */
export function hash01(i, j, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const ATENUAR_CSS = 24; // el detalle se apaga al acercarse a la zona calma
// El núcleo (W2): la parte honda de la isla, de pergamino tostado bajo los nombres. Empieza a 24 px de la costa
// (lejos de los íconos; junto a ellos el SDK lo acerca al rect) y deja una franja de pergamino claro para los
// montes y los bosques. Va solo en las islas con íconos (fondo.js): las de las ventanas quedan claras.
export const NUCLEO = { k: 24, F: 20 };

/**
 * Detalle fino de la costa (varias octavas) por nodo, apagado cerca de la calma para no tocar su garantía.
 * Con `nodos` (índices) solo recalcula esos y copia el resto de `previo`.
 */
export function calcularDetalle(e, irr, islaCss, nodos = null, previo = null) {
  const campo = e.campo, { cols, filas, celda } = campo;
  const det = previo && nodos ? Float32Array.from(previo) : new Float32Array(cols * filas);
  const amp = Math.min(irr * 11, 0.3 * islaCss) * e.px;
  if (amp <= 0) { if (nodos) for (const i of nodos) det[i] = 0; return det; }
  const lista = nodos ?? Array.from({ length: cols * filas }, (_, i) => i);
  const r = crearRuido(e.semilla + 31), esc = 0.03 / e.px, lejos = ATENUAR_CSS * e.px;
  const factor = new Map(); // idx → 0..1, solo para los nodos cerca de la calma
  const pedidos = nodos ? new Set(nodos) : null;
  for (const R of e.calma) {
    const i0 = Math.max(0, Math.floor((R.x - lejos) / celda)), i1 = Math.min(cols - 1, Math.ceil((R.x + R.w + lejos) / celda));
    const j0 = Math.max(0, Math.floor((R.y - lejos) / celda)), j1 = Math.min(filas - 1, Math.ceil((R.y + R.h + lejos) / celda));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const idx = j * cols + i;
        if (pedidos && !pedidos.has(idx)) continue;
        const dx = Math.max(R.x - i * celda, 0, i * celda - R.x - R.w), dy = Math.max(R.y - j * celda, 0, j * celda - R.y - R.h);
        const f = Math.min(1, Math.hypot(dx, dy) / lejos);
        if (f < (factor.get(idx) ?? 1)) factor.set(idx, f);
      }
  }
  for (const idx of lista) {
    const i = idx % cols, j = (idx - i) / cols;
    det[idx] = campo.d[idx] < 1e5 ? amp * r.fbm(i * celda * esc, j * celda * esc, 3) * (factor.get(idx) ?? 1) : 0;
  }
  return det;
}

/** El campo que se dibuja: el del SDK más el detalle. */
export function campoDibujo(campo, det) {
  const d = new Float32Array(campo.d.length);
  for (let i = 0; i < d.length; i++) d[i] = campo.d[i] + det[i];
  return { cols: campo.cols, filas: campo.filas, celda: campo.celda, d };
}

/** Los caminos de la tierra (costa, costa interior, banda rayada y tres líneas de agua). */
export function caminosTierra(campo, px, ox = 0, oy = 0) {
  const sep = 7 * px;
  const tierra = camino(campo, 0, ox, oy);
  const banda = new Path2D();
  banda.addPath(camino(campo, 11 * px, ox, oy));
  banda.addPath(tierra);
  return {
    tierra, banda,
    costaInterior: camino(campo, -3 * px, ox, oy),
    aguas: [1, 2, 3].map((k) => camino(campo, sep * k + (k === 3 ? sep * 0.6 : 0), ox, oy)),
  };
}

const cajaMonte = (m) => ({ x: m.x - m.w * 0.66, y: m.y - m.h - 1, w: m.w * 1.32, h: m.h + 2 });
const cajaArbol = (a) => ({ x: a.x - a.r - 1, y: a.y - a.r * 2.6, w: a.r * 2 + 2, h: a.r * 2.6 + 1 });
const cajaPunto = (x, y, px) => ({ x, y, w: 1.1 * px, h: 1.1 * px });

/** Solo las decoraciones que tocan la caja (para pintar un pedazo más rápido). */
export function decoEn(deco, caja, px) {
  if (!deco || !caja) return deco;
  return separarDeco(deco, px, (b) => toca(b, [caja])).deco;
}

/** Las decoraciones que pasan el filtro `queda(caja)`, y las cajas de las que no (se van en salir). */
export function separarDeco(deco, px, queda) {
  const salida = { puntos: [], montes: [], arboles: [] }, cajas = [];
  for (const [lista, caja] of [["montes", cajaMonte], ["arboles", cajaArbol]])
    for (const d of deco[lista]) {
      const b = caja(d);
      if (queda(b)) salida[lista].push(d); else cajas.push(b);
    }
  for (let i = 0; i < deco.puntos.length; i += 2) {
    const b = cajaPunto(deco.puntos[i], deco.puntos[i + 1], px);
    if (queda(b)) salida.puntos.push(deco.puntos[i], deco.puntos[i + 1]); else cajas.push(b);
  }
  salida.puntos = Float32Array.from(salida.puntos);
  return { deco: salida, cajas };
}

/**
 * Punteado, montes y bosques sobre la tierra, fuera de la calma, del núcleo y de los obstáculos.
 * `conNucleo(x, y)`: si el punto cae en una isla que lleva núcleo (las de íconos).
 * Con `previo` y `r` (volver): conserva todo `previo` (lo que no se fue) y suma lo nuevo que cae en `region`
 * sin pisar lo que quedó.
 */
export function decorar(e, cd, montes, conNucleo, previo = null, r = null, region = null) {
  const px = e.px, rects = e.obstaculos, nuevos = !!(previo && r);
  const quedan = nuevos ? [...previo.montes.map(cajaMonte), ...previo.arboles.map(cajaArbol)] : [];
  const puntosPrevios = new Set();
  if (nuevos) for (let i = 0; i < previo.puntos.length; i += 2) puntosPrevios.add(`${previo.puntos[i]},${previo.puntos[i + 1]}`);
  const sirve = (b) => !nuevos || (toca(b, r.zonas) && adentro(b, region) && !toca(b, quedan));
  const deco = nuevos
    ? { puntos: Array.from(previo.puntos), montes: previo.montes.slice(), arboles: previo.arboles.slice() }
    : { puntos: [], montes: [], arboles: [] };
  const caja = nuevos ? r.recorte : { x: 0, y: 0, w: e.ancho, h: e.alto };
  if (!rects.length || !caja) return terminar(deco);

  // Punteado: más denso cerca de la costa
  const paso = 4.5 * px, banda = 30 * px;
  for (let j = Math.floor(caja.y / paso); j * paso < caja.y + caja.h; j++)
    for (let i = Math.floor(caja.x / paso); i * paso < caja.x + caja.w; i++) {
      const x = (i + hash01(i, j, e.semilla)) * paso, y = (j + hash01(j, i, e.semilla + 1)) * paso;
      const d = muestrear(cd, x, y);
      if (d > -1.5 * px || d < -banda) continue;
      const k = 1 + d / banda;
      if (hash01(i, j, e.semilla + 2) < 0.5 * k * k && !e.calma.some((c) => x > c.x - 10 * px && x < c.x + c.w + 10 * px && y > c.y - 10 * px && y < c.y + c.h + 10 * px)
        && !rects.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)
        && !puntosPrevios.has(`${Math.fround(x)},${Math.fround(y)}`) && sirve(cajaPunto(x, y, px))) deco.puntos.push(x, y);
    }

  // Montes y bosques: una celda por candidato; el ruido decide dónde hay cordilleras y dónde bosques
  const densidad = montes / 100;
  if (densidad > 0) {
    const rz = crearRuido(e.semilla + 77), celda = 30 * px, margen = 26 * px;
    const cabe = (x, y, radio) => muestrear(cd, x, y) < -(radio + 4 * px)
      && !rects.some((o) => x > o.x - radio && x < o.x + o.w + radio && y > o.y - radio && y < o.y + o.h + radio)
      && !e.calma.some((c) => x > c.x - radio - margen && x < c.x + c.w + radio + margen && y > c.y - radio - margen && y < c.y + c.h + radio + margen)
      && !(conNucleo(x, y) && enNucleo(e, x, y, radio, NUCLEO));
    for (let j = Math.max(0, Math.floor((caja.y - celda) / celda)); j * celda < caja.y + caja.h + celda; j++)
      for (let i = Math.max(0, Math.floor((caja.x - celda) / celda)); i * celda < caja.x + caja.w + celda; i++) {
        if (hash01(i, j, e.semilla + 3) > densidad * 0.95) continue;
        const x = (i + 0.2 + 0.6 * hash01(i, j, e.semilla + 4)) * celda, y = (j + 0.2 + 0.6 * hash01(i, j, e.semilla + 5)) * celda;
        if (rz.r2((x * 0.005) / px, (y * 0.005) / px) > -0.05) {
          const w = (15 + 11 * hash01(i, j, e.semilla + 6)) * px, h = w * (0.65 + 0.35 * hash01(i, j, e.semilla + 7));
          const m = { x, y, w, h, k: hash01(i, j, e.semilla + 8) };
          if (cabe(x, y - h / 2, w * 0.66) && sirve(cajaMonte(m))) deco.montes.push(m);
        } else {
          const cuantos = 2 + Math.floor(hash01(i, j, e.semilla + 9) * 5);
          for (let t = 0; t < cuantos; t++) {
            const tx = x + (hash01(i * 7 + t, j, e.semilla + 10) - 0.5) * celda * 0.9;
            const ty = y + (hash01(i, j * 7 + t, e.semilla + 11) - 0.5) * celda * 0.9;
            const a = { x: tx, y: ty, r: (3 + 2.2 * hash01(t, i + j, e.semilla + 12)) * px };
            if (cabe(tx, ty - a.r * 1.5, a.r * 1.6) && sirve(cajaArbol(a))) deco.arboles.push(a);
          }
        }
      }
  }
  return terminar(deco);
}

function terminar(deco) {
  deco.puntos = Float32Array.from(deco.puntos);
  deco.montes.sort((a, b) => a.y - b.y || a.x - b.x);
  deco.arboles.sort((a, b) => a.y - b.y || a.x - b.x);
  return deco;
}

function monte(c, m, tinta, relleno, px) {
  const { x, y, w, h } = m;
  const pico = x + (m.k - 0.5) * w * 0.25;
  c.beginPath();
  c.moveTo(x - w / 2, y);
  c.quadraticCurveTo(x - w * 0.18, y - h * 0.6, pico, y - h);
  c.quadraticCurveTo(x + w * 0.2, y - h * 0.55, x + w / 2, y);
  c.fillStyle = relleno;
  c.fill();
  c.strokeStyle = tinta;
  c.lineWidth = 1.1 * px;
  c.stroke();
  // Sombra a pluma del lado derecho: rayitas paralelas
  c.lineWidth = 0.7 * px;
  c.beginPath();
  for (let t = 0.18; t < 0.9; t += 0.14) {
    const sx = pico + (x + w / 2 - pico) * t, sy = y - h + h * t;
    c.moveTo(sx - 0.8 * px, sy + 0.6 * px);
    c.lineTo(sx - w * 0.16 * (1 - t * 0.4), Math.min(y - 0.5 * px, sy + h * 0.24));
  }
  c.stroke();
  // Línea de suelo cortita
  c.beginPath();
  c.moveTo(x - w * 0.62, y + 0.5 * px);
  c.lineTo(x - w * 0.42, y + 0.5 * px);
  c.moveTo(x + w * 0.42, y + 0.5 * px);
  c.lineTo(x + w * 0.66, y + 0.5 * px);
  c.stroke();
}

function arbol(c, a, tinta, copa, px) {
  const { x, y, r } = a;
  c.strokeStyle = tinta;
  c.lineWidth = 0.8 * px;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - r * 0.9); c.stroke();
  c.beginPath(); c.arc(x, y - r * 1.55, r, 0, Math.PI * 2);
  c.fillStyle = copa; c.fill(); c.stroke();
  c.beginPath(); c.arc(x, y - r * 1.55, r * 0.6, -0.3, Math.PI * 0.6); c.stroke();
}

/**
 * Recorte que deja afuera una franja de `borde` px junto al borde de la pantalla: ahí los contornos cierran
 * contra el borde (el campo termina) y esa línea no es costa; pasaría sobre la calma de los íconos pegados al borde.
 */
export function sinBorde(c, borde) {
  c.beginPath();
  c.rect(borde, borde, c.canvas.width - 2 * borde, c.canvas.height - 2 * borde);
  c.clip();
}

/**
 * Mar con rayado y líneas de agua, y la tierra de pergamino con su lavado. pal = [mar, tierra, tinta, lacre, bosque].
 * `caja`: si se pinta solo un pedazo (reacomodo), el rayado se limita a él. Sin `conAguas`, sin las líneas de agua.
 */
export function dibujarAguaYTierra(c, g, pal, px, borde, caja = null, conAguas = true) {
  const [, tierra, tinta, , bosque] = pal;
  // Rayado horizontal del agua pegada a la costa
  c.save();
  c.clip(g.banda, "evenodd");
  c.strokeStyle = conAlfa(tinta, 0.3);
  c.lineWidth = 0.6 * px;
  c.beginPath();
  const paso = 2.8 * px, x0 = caja ? caja.x : 0, x1 = caja ? caja.x + caja.w : c.canvas.width;
  const y1 = caja ? caja.y + caja.h : c.canvas.height;
  for (let y = caja ? Math.floor(caja.y / paso) * paso : 0; y < y1; y += paso) { c.moveTo(x0, y); c.lineTo(x1, y); }
  c.stroke();
  c.restore();
  // Líneas de agua paralelas que se desvanecen (la última, cortada); con la orilla viva van aparte (orilla.js)
  if (conAguas) g.aguas.forEach((p, i) => {
    c.strokeStyle = i === 2 ? patronCortado(c, conAlfa(tinta, 0.3), 3.5 * px) : conAlfa(tinta, [0.55, 0.36][i]);
    c.lineWidth = (0.9 - i * 0.15) * px;
    c.stroke(p);
  });
  // Relleno de pergamino y un lavado de color a lo largo de la costa, por dentro
  c.fillStyle = tierra;
  c.fill(g.tierra, "evenodd");
  c.save();
  c.clip(g.tierra, "evenodd");
  sinBorde(c, borde);
  c.strokeStyle = conAlfa(bosque, 0.28);
  c.lineWidth = 14 * px;
  c.stroke(g.tierra);
  c.restore();
}

/** Costa a pluma: línea principal y una fina por dentro (sin la franja del borde de la pantalla). */
export function dibujarCosta(c, g, tinta, px, borde) {
  c.save();
  sinBorde(c, borde);
  c.lineJoin = "round";
  c.strokeStyle = tinta;
  c.lineWidth = 1.7 * px;
  c.stroke(g.tierra);
  c.strokeStyle = conAlfa(tinta, 0.55);
  c.lineWidth = 0.6 * px;
  c.stroke(g.costaInterior);
  c.restore();
}

/** Punteado de la tierra (va antes del núcleo, que lo tapa). */
export function dibujarPunteado(c, deco, tinta, px) {
  c.fillStyle = conAlfa(tinta, 0.45);
  const t = 1.1 * px, p = deco.puntos;
  for (let i = 0; i < p.length; i += 2) c.fillRect(p[i], p[i + 1], t, t);
}

/** Montes y bosques mezclados por altura, de atrás hacia adelante. */
export function dibujarRelieve(c, deco, pal, px) {
  const [, tierra, tinta, , bosque] = pal, copa = conAlfa(bosque, 0.55);
  let i = 0, j = 0;
  while (i < deco.montes.length || j < deco.arboles.length) {
    if (j >= deco.arboles.length || (i < deco.montes.length && deco.montes[i].y <= deco.arboles[j].y)) monte(c, deco.montes[i++], tinta, tierra, px);
    else arbol(c, deco.arboles[j++], tinta, copa, px);
  }
}
