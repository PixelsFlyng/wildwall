// Lo animado del mapa: olitas de tinta, el barco con su estela, manchas del puntero, marcas de los clics,
// la costa que respira y la luz de vela. Nada de esto entra al núcleo de las islas (bajo los íconos): las olas y
// el barco van lejos de la costa, las manchas y las marcas que lo tocan no se dibujan y la vela se apaga con la
// máscara del núcleo (sin recortes rectangulares).
import { crearCapa, crearAzar, muestrear, enZona, enNucleo, mascaraNucleo } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";
import { hash01, NUCLEO } from "./tierras.js";
import { margenMarco, FUENTE } from "./carta.js";

const TAU = Math.PI * 2;
const VELA_ESCALA = 4; // la luz de vela se pinta a 1/4 y se estira: es un degradé

let olas = [], barco = null;
const manchas = [], marcas = [];
const vela = { x: 0, y: 0, capa: null, brillo: null, mascara: null, clave: null };
const sprites = { clave: "", ola: null, mancha: null, barco: null };

/** Distancia al agua libre con el campo vivo del SDK (en crecer, el interpolado). */
const libre = (e, x, y) => (e.campo && e.obstaculos.length ? muestrear(e.campo, x, y) : 1e6);

/** Progreso propio de cada cosa: escalonado de hasta 120 ms y una curva suave. */
function progreso(r, o, duracion) {
  const demora = (Math.abs(Math.sin(o.x * 12.9898 + o.y * 78.233)) * 120) / duracion;
  const k = Math.min(1, Math.max(0, (r.k - demora) / (1 - 120 / duracion)));
  return k * k * (3 - 2 * k);
}

/** Opacidad de algo animado según la etapa: lo que se va (`sale`) se apaga en salir y no está en crecer; lo nuevo aparece en volver. */
function alfa(e, o) {
  const r = e.reacomodo;
  if (r.etapa === "salir" && o.sale) return 1 - progreso(r, o, 450);
  if (r.etapa === "crecer" && o.sale) return 0;
  if (r.etapa === "volver" && o.nueva) return progreso(r, o, 600);
  return 1;
}

const cajaOla = (o, px) => ({ x: o.x - 16 * px, y: o.y - 8 * px, w: 32 * px, h: 16 * px });
const cajaBarco = (b, px) => ({ x: b.x - 24 * px, y: b.y - 34 * px, w: 48 * px, h: 44 * px });

/** Salir: marca lo animado que se va con el reacomodo (`queda(caja)` dice si se queda). */
export function marcarSalida(e, queda) {
  for (const o of olas) o.sale = !queda(cajaOla(o, e.px));
  if (barco) barco.sale = !queda(cajaBarco(barco, e.px));
}

export function reiniciarAnimado(e) {
  barco = null; olas = [];
  vela.x = e.ancho / 2; vela.y = e.alto / 2; vela.capa = null; vela.clave = null;
}

/**
 * Olitas por grilla con hash, en el agua abierta, lejos de la rosa y de los rótulos.
 * Con `r` (volver) conserva las que no salieron y suma las nuevas de adentro de las zonas.
 */
export function colocarOlas(e, cd, rosa, cajas, r = null) {
  const px = e.px, celda = 78 * px, m = margenMarco(px) + 10 * px;
  const quedan = r ? olas.filter((o) => !o.sale).map((o) => ({ ...o, nueva: false, sale: false })) : [];
  const ya = new Set(quedan.map((o) => `${o.x},${o.y}`));
  const nuevas = [];
  for (let j = 0; j * celda < e.alto; j++)
    for (let i = 0; i * celda < e.ancho; i++) {
      const x = (i + 0.15 + 0.7 * hash01(i, j, e.semilla + 50)) * celda, y = (j + 0.15 + 0.7 * hash01(i, j, e.semilla + 51)) * celda;
      if (r && (enZona(r, x, y, 0) === 0 || ya.has(`${x},${y}`))) continue;
      if (x < m || y < m || x > e.ancho - m || y > e.alto - m) continue;
      if (e.obstaculos.length && muestrear(cd, x, y) < 26 * px) continue;
      if (rosa && Math.hypot(x - rosa.x, y - rosa.y) < rosa.r * 1.35) continue;
      if (cajas.some((b) => x > b.x - 20 * px && x < b.x + b.w + 20 * px && y > b.y - 10 * px && y < b.y + b.h + 10 * px)) continue;
      nuevas.push({ x, y, fase: hash01(i, j, e.semilla + 52) * TAU, s: 0.75 + 0.5 * hash01(i, j, e.semilla + 53), nueva: !!r });
    }
  olas = quedan.concat(nuevas);
}

/** Distancia libre para el barco: al agua de la costa, al marco y a la rosa. */
function libreBarco(e, rosa, x, y) {
  const m = margenMarco(e.px) + 14 * e.px;
  let s = Math.min(libre(e, x, y) - 18 * e.px, x - m, e.ancho - m - x, y - m, e.alto - m - y);
  if (rosa) s = Math.min(s, Math.hypot(x - rosa.x, y - rosa.y) - rosa.r * 1.1);
  return s;
}

/** El barco sigue donde está si puede (si había salido, vuelve a aparecer); si no, se busca otro lugar (con `r`, en las zonas). */
export function ubicarBarco(e, rosa, r = null) {
  if (barco && libreBarco(e, rosa, barco.x, barco.y) > 0) { barco.nueva = !!r && !!barco.sale; barco.sale = false; return; }
  const azar = crearAzar(e.semilla + 900 + (r ? r.n * 31 : 0));
  let mejor = null, s = -Infinity;
  for (let i = 0; i < 160; i++) {
    const x = azar.entre(0, e.ancho), y = azar.entre(0, e.alto);
    if (r && enZona(r, x, y, 0) === 0) continue;
    const l = libreBarco(e, rosa, x, y);
    if (l > s) { s = l; mejor = { x, y }; }
  }
  barco = mejor && s > 0 ? { x: mejor.x, y: mejor.y, ang: azar.entre(0, TAU), estela: [], nueva: !!r } : null;
}

function moverBarco(e, rosa, t, dt) {
  const px = e.px, vel = 11 * px, mira = 34 * px;
  const probar = (a) => libreBarco(e, rosa, barco.x + Math.cos(a) * mira, barco.y + Math.sin(a) * mira);
  if (probar(barco.ang) < 10 * px) barco.ang += (probar(barco.ang - 0.6) > probar(barco.ang + 0.6) ? -1 : 1) * 1.3 * dt;
  else barco.ang += Math.sin(t * 0.13 + e.semilla) * 0.08 * dt;
  const nx = barco.x + Math.cos(barco.ang) * vel * dt, ny = barco.y + Math.sin(barco.ang) * vel * dt;
  if (libreBarco(e, rosa, nx, ny) > -6 * px) { barco.x = nx; barco.y = ny; }
  else barco.ang += 2 * dt;
  barco.estela.push({ x: barco.x, y: barco.y, t });
  while (barco.estela.length && t - barco.estela[0].t > 5) barco.estela.shift();
}

// Sprites a pluma: se rehacen solo cuando cambia el color de la tinta (noche, paleta)
function actualizarSprites(e) {
  const [, papelC, tinta, lacre] = e.paletaActual, clave = e.paletaActual.join() + e.px;
  if (clave === sprites.clave) return;
  sprites.clave = clave;
  const px = e.px;
  const ola = crearCapa(30 * px, 12 * px), o = ola.ctx;
  o.strokeStyle = tinta; o.lineWidth = 1 * px; o.lineCap = "round";
  o.beginPath();
  o.moveTo(2 * px, 8 * px);
  o.quadraticCurveTo(8 * px, 1 * px, 14 * px, 7 * px);
  o.quadraticCurveTo(20 * px, 12 * px, 27 * px, 4 * px);
  o.stroke();
  sprites.ola = ola.canvas;

  const lado = 64 * px, man = crearCapa(lado, lado), mc = man.ctx, az = crearAzar(e.semilla + 3);
  mc.fillStyle = tinta;
  mc.beginPath();
  for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * TAU, rr = lado * (0.32 + 0.1 * az.sig());
    const x = lado / 2 + Math.cos(a) * rr, y = lado / 2 + Math.sin(a) * rr;
    k ? mc.lineTo(x, y) : mc.moveTo(x, y);
  }
  mc.fill();
  for (let k = 0; k < 7; k++) {
    const a = az.entre(0, TAU), rr = lado * az.entre(0.38, 0.47);
    mc.beginPath(); mc.arc(lado / 2 + Math.cos(a) * rr, lado / 2 + Math.sin(a) * rr, lado * az.entre(0.02, 0.05), 0, TAU); mc.fill();
  }
  sprites.mancha = man.canvas;

  const b = crearCapa(44 * px, 40 * px), bc = b.ctx;
  bc.lineWidth = 1 * px; bc.strokeStyle = tinta; bc.lineJoin = "round";
  bc.beginPath(); // casco
  bc.moveTo(5 * px, 27 * px); bc.lineTo(39 * px, 27 * px);
  bc.quadraticCurveTo(35 * px, 35 * px, 26 * px, 35 * px); bc.lineTo(14 * px, 35 * px);
  bc.quadraticCurveTo(7 * px, 34 * px, 5 * px, 27 * px);
  bc.fillStyle = papelC; bc.fill(); bc.stroke();
  bc.beginPath(); bc.moveTo(21 * px, 27 * px); bc.lineTo(21 * px, 4 * px); bc.stroke(); // mástil
  for (const [y0, y1, a] of [[6, 15, 10], [16, 25, 12]]) { // velas
    bc.beginPath();
    bc.moveTo(21 * px - a * px, y0 * px); bc.quadraticCurveTo(21 * px, (y0 + 2) * px, 21 * px + a * px, y0 * px);
    bc.quadraticCurveTo(21 * px + (a + 2) * px, ((y0 + y1) / 2) * px, 21 * px + a * px, y1 * px);
    bc.lineTo(21 * px - a * px, y1 * px);
    bc.quadraticCurveTo(21 * px - (a - 2) * px, ((y0 + y1) / 2) * px, 21 * px - a * px, y0 * px);
    bc.fillStyle = papelC; bc.fill(); bc.stroke();
  }
  bc.fillStyle = lacre; bc.beginPath(); bc.moveTo(21 * px, 4 * px); bc.lineTo(29 * px, 6 * px); bc.lineTo(21 * px, 8 * px); bc.fill();
  sprites.barco = b.canvas;
}

/** ¿Algún punto {x, y, m} (centro y margen) toca el núcleo? Lo que lo toca no se dibuja. */
const tocaNucleo = (e, puntos) => !!e.campo && puntos.some((p) => enNucleo(e, p.x, p.y, p.m, NUCLEO));

/** Una mancha de tinta del puntero o del clic (afuera del núcleo). */
export function sumarMancha(e, x, y, t, radio, giro) {
  const m = { x, y, t, r: radio, giro, puntos: [{ x, y, m: radio * 1.1 }] };
  if (tocaNucleo(e, m.puntos)) return;
  manchas.push(m);
  if (manchas.length > 14) manchas.shift();
}

/** Una ✕ de lacre con un nombre nuevo (afuera del núcleo). `medidor`: un contexto para medir el texto. */
export function sumarMarca(e, x, y, t, texto, medidor) {
  const px = e.px;
  medidor.font = `italic ${Math.round(14 * px)}px ${FUENTE}`;
  const w = medidor.measureText(texto).width, x0 = x + 12 * px;
  const m = { x, y, t, texto, puntos: [{ x, y, m: 9 * px }, ...[0, 0.5, 1].map((k) => ({ x: x0 + w * k, y, m: 9 * px }))] };
  if (tocaNucleo(e, m.puntos)) return;
  marcas.push(m);
  if (marcas.length > 5) marcas.shift();
}

/**
 * La luz de vela que sigue al puntero, a 1/4 de resolución. La penumbra de los bordes va pareja sobre todo (es
 * quieta con el puntero quieto); el brillo cálido, que titila, se apaga sobre el núcleo con su máscara. Si la
 * penumbra también tuviera el hueco, el núcleo quedaría más claro que la tierra de alrededor con un borde blando
 * a distancia fija del ícono: de noche se lee como un cuadrado.
 */
function dibujarVela(e, t, dt) {
  const c = e.ctx, f = VELA_ESCALA, w = Math.ceil(e.ancho / f), h = Math.ceil(e.alto / f);
  if (!vela.capa || vela.capa.canvas.width !== w || vela.capa.canvas.height !== h) {
    vela.capa = crearCapa(w, h); vela.brillo = crearCapa(w, h); vela.mascara = crearCapa(w, h); vela.clave = null;
  }
  // la máscara del núcleo cambia con el campo (en crecer, en cada cuadro) y con los íconos
  if (vela.clave !== e.campo || vela.version !== e.campo?.version || vela.calma !== e.calma) {
    vela.clave = e.campo; vela.version = e.campo?.version; vela.calma = e.calma;
    const m = vela.mascara.ctx;
    m.clearRect(0, 0, w, h);
    if (e.campo) m.drawImage(mascaraNucleo(e, NUCLEO), 0, 0, w, h);
  }
  const objetivo = e.puntero.dentro ? e.puntero : { x: e.ancho * 0.5, y: e.alto * 0.62 };
  const k = 1 - Math.exp(-dt / 0.6);
  vela.x += (objetivo.x - vela.x) * k; vela.y += (objetivo.y - vela.y) * k;
  const fl = 0.86 + 0.09 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.7 + 1);
  const x = vela.x / f, y = vela.y / f, r = Math.max(w, h) * 0.75;
  const b = vela.brillo.ctx, g = b.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255, 178, 102, ${0.16 * e.noche * fl})`);
  g.addColorStop(0.45, `rgba(255, 150, 80, ${0.05 * e.noche * fl})`);
  g.addColorStop(1, "rgba(255, 150, 80, 0)");
  b.globalCompositeOperation = "copy";
  b.fillStyle = g;
  b.fillRect(0, 0, w, h);
  b.globalCompositeOperation = "destination-out";
  b.drawImage(vela.mascara.canvas, 0, 0);
  b.globalCompositeOperation = "source-over";
  const v = vela.capa.ctx, p = v.createRadialGradient(x, y, r * 0.45, x, y, r);
  p.addColorStop(0, "rgba(0, 0, 0, 0)");
  p.addColorStop(1, `rgba(0, 0, 0, ${0.34 * e.noche})`);
  v.globalCompositeOperation = "copy";
  v.fillStyle = p;
  v.fillRect(0, 0, w, h);
  v.globalCompositeOperation = "source-over";
  v.drawImage(vela.brillo.canvas, 0, 0);
  c.drawImage(vela.capa.canvas, 0, 0, w * f, h * f);
}

/** Todo lo animado, encima de lo horneado. `costa`: el camino de la tierra, que respira cerca del puntero. */
export function dibujarAnimado(e, t, dt, rosa, costa) {
  const c = e.ctx, px = e.px, [, , tinta, lacre] = e.paletaActual, r = e.reacomodo;
  actualizarSprites(e);
  c.save();
  // Olitas de tinta que aparecen y se van; con sonido, más vivas
  const viva = 1 + 1.6 * e.sonido, ow = sprites.ola.width, oh = sprites.ola.height;
  for (const o of olas) {
    const a = alfa(e, o);
    if (a <= 0.01) continue;
    const k = 0.5 + 0.5 * Math.sin(t * 0.7 * (1 + e.sonido) + o.fase);
    c.globalAlpha = Math.min(1, (0.12 + 0.5 * k * k) * viva * 0.9) * a;
    const dx = Math.sin(t * 0.4 + o.fase) * 3 * px * viva, s = o.s * (1 + 0.25 * e.sonido * k) * (0.6 + 0.4 * a);
    c.drawImage(sprites.ola, o.x - (ow * s) / 2 + dx, o.y - (oh * s) / 2, ow * s, oh * s);
  }
  // Barco con su estela
  if (barco) {
    moverBarco(e, rosa, t, dt);
    const a = alfa(e, barco);
    c.fillStyle = tinta;
    for (const p of barco.estela) {
      const k = 1 - (t - p.t) / 5;
      if (k <= 0) continue;
      c.globalAlpha = k * 0.35 * a;
      c.fillRect(p.x - 0.6 * px, p.y + 6 * px, 1.2 * px, 1.2 * px);
    }
    if (a > 0.01) {
      c.globalAlpha = a;
      c.save();
      c.translate(barco.x, barco.y + Math.sin(t * 1.6) * 0.8 * px);
      if (Math.cos(barco.ang) < 0) c.scale(-1, 1);
      c.rotate(Math.sin(t * 1.1) * 0.04);
      const s = 0.6 + 0.4 * a;
      c.scale(s, s);
      c.drawImage(sprites.barco, -sprites.barco.width / 2, -sprites.barco.height * 0.8);
      c.restore();
    }
  }
  // Manchitas de tinta del puntero
  const mw = sprites.mancha.width;
  for (let i = manchas.length - 1; i >= 0; i--) {
    const m = manchas[i], edad = t - m.t;
    if (edad > 3.5 || edad < 0) { manchas.splice(i, 1); continue; }
    if (tocaNucleo(e, m.puntos)) continue; // un ícono llegó encima
    const crece = 1 - Math.pow(1 - Math.min(1, edad / 1.1), 3);
    const rr = m.r * (0.35 + 0.65 * crece);
    c.globalAlpha = 0.32 * (1 - edad / 3.5);
    c.save(); c.translate(m.x, m.y); c.rotate(m.giro);
    c.drawImage(sprites.mancha, -rr, -rr, rr * 2, rr * 2);
    c.restore();
  }
  c.globalAlpha = 1;
  // La costa respira cerca del puntero (con la carta quieta)
  if (e.reacciones.puntero && e.puntero.dentro && costa && r.etapa === "quieto") {
    const l = libre(e, e.puntero.x, e.puntero.y);
    if (l > -50 * px && l < 80 * px) {
      c.save();
      // sin la franja del borde de la pantalla (ahí el contorno cierra contra el borde y no es costa)
      const m = 1.5 * (e.campo?.celda ?? 6 * px);
      c.beginPath(); c.rect(m, m, e.ancho - 2 * m, e.alto - 2 * m); c.clip();
      c.beginPath(); c.arc(e.puntero.x, e.puntero.y, 140 * px, 0, TAU); c.clip();
      c.strokeStyle = conAlfa(tinta, 0.25 + 0.25 * Math.sin(t * 2.4));
      c.lineWidth = (1.2 + 0.8 * Math.sin(t * 2.4)) * px;
      c.stroke(costa);
      c.restore();
    }
  }
  // Marcas de los clics: una ✕ de lacre con un nombre nuevo
  for (let i = marcas.length - 1; i >= 0; i--) {
    const m = marcas[i], edad = t - m.t;
    if (edad > 6 || edad < 0) { marcas.splice(i, 1); continue; }
    if (tocaNucleo(e, m.puntos)) continue;
    c.globalAlpha = Math.min(1, edad / 0.3) * (edad > 4 ? 1 - (edad - 4) / 2 : 1);
    const s = 6 * px;
    c.strokeStyle = lacre; c.lineWidth = 2 * px; c.lineCap = "round";
    c.beginPath(); c.moveTo(m.x - s, m.y - s); c.lineTo(m.x + s, m.y + s); c.moveTo(m.x + s, m.y - s); c.lineTo(m.x - s, m.y + s); c.stroke();
    c.font = `italic ${Math.round(14 * px)}px ${FUENTE}`;
    c.lineWidth = 3 * px; c.strokeStyle = conAlfa(e.paletaActual[0], 0.8);
    c.strokeText(m.texto, m.x + 12 * px, m.y + 5 * px);
    c.fillStyle = tinta;
    c.fillText(m.texto, m.x + 12 * px, m.y + 5 * px);
  }
  c.globalAlpha = 1;
  c.restore();
  if (e.noche > 0.02) dibujarVela(e, t, dt);
}
