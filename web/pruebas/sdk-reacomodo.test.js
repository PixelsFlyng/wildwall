// Reacomodo por etapas (V2) con un reloj de mentira: espera, arrastre, tandas, zonas e interpolación.
import test from "node:test";
import assert from "node:assert/strict";
import {
  TIEMPOS, CURVAS, cubicBezier, crearMaquina, calcularZonas, nodosEnZonas, interpolar, rangoMezcla, enZona, cajaDe,
} from "../fondos/_sdk/reacomodo.js";
import { campoDistancia, muestrear } from "../fondos/_sdk/geometria.js";
import { rectsCalma, aplicarCalma } from "../fondos/_sdk/calma.js";

/** Máquina con registro: cada `empezar` y cada etapa con su tiempo. */
function maquina(modo = "etapas") {
  const log = [];
  let reloj = 0;
  const m = crearMaquina({
    empezar: (t) => { log.push(["empezar", t]); return modo; },
    etapa: (nombre, salto) => log.push([nombre, reloj, salto]),
  });
  const paso = (t) => { reloj = t; return m.paso(t); };
  const correr = (desde, hasta, cada = 16) => { for (let t = desde; t <= hasta; t += cada) paso(t); };
  return { m, log, paso, correr, empiezos: () => log.filter((x) => x[0] === "empezar") };
}

test("espera 600 ms desde el último cambio y después recorre salir, crecer, volver y quieto", () => {
  const { m, log, paso, correr, empiezos } = maquina();
  m.cambio(0);
  paso(599);
  assert.equal(m.etapa, "quieto");
  paso(600);
  assert.equal(m.etapa, "salir");
  assert.deepEqual(empiezos(), [["empezar", 600]]);
  correr(616, 600 + 350 + 750 + 450 + 20);
  const etapas = log.filter((x) => x[0] !== "empezar").map((x) => x[0]);
  assert.deepEqual(etapas, ["salir", "crecer", "volver", "quieto"]);
  const fin = log.find((x) => x[0] === "quieto")[1];
  assert.ok(fin - 0 < 3000, `total ${fin} ms`);
  assert.equal(TIEMPOS.salir + TIEMPOS.crecer + TIEMPOS.volver, 1550);
  assert.equal(TIEMPOS.espera, 600);
  assert.ok(TIEMPOS.espera + 1550 <= 2400 - 200, "deja margen para lo que tarda Windows en avisar (W1)");
});

test("arrastrando retiene hasta soltar, y si queda en true más de 20 s se ignora", () => {
  const a = maquina();
  a.m.cambio(0, true);
  a.correr(0, 5000, 50);
  assert.equal(a.empiezos().length, 0);
  a.m.cambio(5000, false);
  a.paso(5599);
  assert.equal(a.empiezos().length, 0);
  a.paso(5600);
  assert.equal(a.empiezos().length, 1);

  const b = maquina();
  b.m.cambio(0, true);
  b.correr(0, 19990, 10);
  assert.equal(b.empiezos().length, 0);
  b.paso(20000);
  assert.equal(b.empiezos().length, 1);
});

test("los cambios dentro de la espera se juntan en una sola tanda", () => {
  const { m, correr, empiezos } = maquina();
  for (const t of [0, 200, 400, 550]) m.cambio(t);
  correr(550, 1149);
  assert.equal(empiezos().length, 0);
  correr(1150, 5000);
  assert.equal(empiezos().length, 1);
});

test("un cambio en medio no corta la tanda: va a la siguiente, después de la espera", () => {
  const { m, log, correr, empiezos } = maquina();
  m.cambio(0);
  correr(0, 1000);
  m.cambio(1000);
  correr(1000, 8000);
  assert.equal(empiezos().length, 2);
  const etapas = log.filter((x) => x[0] !== "empezar").map((x) => x[0]);
  assert.deepEqual(etapas, ["salir", "crecer", "volver", "quieto", "salir", "crecer", "volver", "quieto"]);
  const finPrimera = log.filter((x) => x[0] === "quieto")[0][1];
  assert.ok(empiezos()[1][1] >= finPrimera && empiezos()[1][1] >= 1600);
});

test("sin etapas o con movimiento reducido hace un fundido de 600 o 150 ms", () => {
  const f = maquina("fundido");
  f.m.cambio(0); f.correr(0, 2000);
  assert.deepEqual(f.log.filter((x) => x[0] !== "empezar").map((x) => x[0]), ["fundido", "quieto"]);
  assert.ok(f.log.find((x) => x[0] === "quieto")[1] - 600 >= 600);
  const c = maquina("corto");
  c.m.cambio(0); c.correr(0, 2000);
  const dur = c.log.find((x) => x[0] === "quieto")[1] - 600;
  assert.ok(dur >= 150 && dur < 200, `corto ${dur}`);
});

test("terminar (pausa) salta al final: volver con salto y quieto", () => {
  const { m, log, paso } = maquina();
  m.cambio(0);
  paso(600); paso(700);
  m.terminar();
  assert.equal(m.etapa, "quieto");
  assert.deepEqual(log.slice(-2).map((x) => [x[0], x[2]]), [["volver", true], ["quieto", true]]);
  m.terminar(); // quieto: no hace nada
  assert.equal(log.length, 4);
});

test("empezar sin nada que mostrar deja la máquina quieta", () => {
  const log = [];
  const m = crearMaquina({ empezar: () => null, etapa: (n) => log.push(n) });
  m.cambio(0); m.paso(1000);
  assert.equal(m.etapa, "quieto");
  assert.equal(m.pendiente, false);
  assert.deepEqual(log, []);
});

test("tormenta: 500 cambios seguidos dan una sola tanda y la máquina no guarda nada que crezca", () => {
  const { m, correr, empiezos } = maquina();
  for (let i = 0; i < 500; i++) { m.cambio(i * 10, i % 7 === 0); correr(i * 10, i * 10 + 9, 9); }
  m.cambio(5000, false);
  assert.equal(empiezos().length, 0);
  correr(5000, 9000);
  assert.equal(empiezos().length, 1);
  assert.equal(Object.keys(m).length, 7); // solo métodos y dos getters
});

test("retención por fuente: íconos y ventanas por separado, cada una con su tope de 20 s (W1)", () => {
  // solo íconos: arrastrando en `iconos` retiene; un `iconos` igual (retener) la suelta
  const a = maquina();
  a.m.cambio(0, true, "iconos");
  a.correr(0, 3000, 50);
  assert.equal(a.empiezos().length, 0);
  a.m.retener(3000, false, "iconos");
  a.paso(3000);
  assert.equal(a.empiezos().length, 1, "la espera ya pasó: arranca al soltar");

  // solo ventanas
  const b = maquina();
  b.m.cambio(0, true, "ventanas");
  b.correr(0, 2000, 50);
  assert.equal(b.empiezos().length, 0);
  b.m.cambio(2000, false, "ventanas");
  b.paso(2599);
  assert.equal(b.empiezos().length, 0);
  b.paso(2600);
  assert.equal(b.empiezos().length, 1);

  // las dos: soltar una no alcanza, hay que soltar las dos
  const c = maquina();
  c.m.cambio(0, true, "iconos");
  c.m.cambio(100, true, "ventanas");
  c.m.cambio(1000, false, "ventanas");
  c.correr(1000, 3000, 50);
  assert.equal(c.empiezos().length, 0, "los íconos siguen retenidos");
  c.m.retener(3000, false, "iconos");
  c.paso(3000);
  assert.equal(c.empiezos().length, 1);

  // tope de 20 s por fuente, contado desde que esa fuente empezó a retener
  const d = maquina();
  d.m.cambio(0, true, "iconos");
  d.m.cambio(15000, true, "ventanas");
  d.correr(15000, 20990, 10);
  assert.equal(d.empiezos().length, 0, "a los 20 s los íconos vencen, pero las ventanas siguen");
  d.correr(21000, 34990, 10);
  assert.equal(d.empiezos().length, 0);
  d.paso(35000);
  assert.equal(d.empiezos().length, 1, "las ventanas vencen a los 20 s de empezar");

  // retener con arrastrando undefined no cambia nada; true dos veces no reinicia el tope
  const e = maquina();
  e.m.cambio(0, true, "iconos");
  e.m.retener(10000, true, "iconos");
  e.m.retener(12000, undefined, "iconos");
  e.correr(12000, 19990, 10);
  assert.equal(e.empiezos().length, 0);
  e.paso(20000);
  assert.equal(e.empiezos().length, 1);
});

test("lluvia: agarrar y soltar cinco íconos con 250 ms entre medio da una sola transición (C30)", () => {
  const { m, correr, empiezos } = maquina();
  let t = 0;
  for (let i = 0; i < 5; i++) {
    if (i) { correr(t, t + 250, 10); t += 250; }
    m.retener(t, true, "iconos");
    correr(t, t + 350, 10); t += 350;
    m.cambio(t, false, "iconos");
  }
  correr(t, t + 250, 10); t += 250;
  m.cambio(t, false, "iconos"); // crea uno
  correr(t, t + 300, 10); t += 300;
  m.cambio(t, false, "iconos"); // borra otro
  correr(t, t + 5000, 10);
  assert.equal(empiezos().length, 1);
  assert.ok(empiezos()[0][1] - t >= 600 && empiezos()[0][1] - t < 620);
});

test("curvas: empiezan en 0, terminan en 1 y no bajan", () => {
  for (const curva of Object.values(CURVAS)) {
    assert.equal(curva(0), 0); assert.equal(curva(1), 1);
    let previo = 0;
    for (let x = 0; x <= 1; x += 0.01) { const y = curva(x); assert.ok(y >= previo - 1e-9); previo = y; }
  }
  const lineal = cubicBezier(0, 0, 1, 1);
  assert.ok(Math.abs(lineal(0.3) - 0.3) < 1e-4);
});

const R = (x, y, w, h, tipo = "icono") => ({ x, y, w, h, tipo });

test("zonas: lo que se fue y lo que llegó, unidas si se tocan, iguales con ±1 px", () => {
  const a = [R(100, 100, 76, 94), R(600, 100, 76, 94)];
  assert.deepEqual(calcularZonas(a, [R(101, 99, 77, 94), R(600, 100, 76, 94)], 50, 1920, 1080), []);
  const lejos = calcularZonas(a, [R(1200, 700, 76, 94), R(600, 100, 76, 94)], 50, 1920, 1080);
  assert.equal(lejos.length, 2);
  assert.ok(lejos.some((z) => z.x === 50 && z.y === 50 && z.w === 176 && z.h === 194));
  const cerca = calcularZonas(a, [R(200, 100, 76, 94), R(600, 100, 76, 94)], 50, 1920, 1080);
  assert.equal(cerca.length, 1);
  assert.deepEqual(cerca[0], { x: 50, y: 50, w: 276, h: 194 });
  // una ventana y un ícono en el mismo lugar no son iguales
  assert.equal(calcularZonas([R(0, 0, 10, 10)], [R(0, 0, 10, 10, "ventana")], 5, 100, 100).length, 1);
  // recortadas al lienzo
  const borde = calcularZonas([], [R(-20, -20, 40, 40)], 10, 100, 100);
  assert.deepEqual(borde, [{ x: 0, y: 0, w: 30, h: 30 }]);
});

test("más de 32 zonas pasan a una sola del tamaño del lienzo, y las unidas no se tocan entre sí", () => {
  const muchos = Array.from({ length: 40 }, (_, i) => R((i % 8) * 240, Math.floor(i / 8) * 210, 20, 20));
  assert.deepEqual(calcularZonas([], muchos, 10, 1920, 1080), [{ x: 0, y: 0, w: 1920, h: 1080 }]);
  const cadena = Array.from({ length: 10 }, (_, i) => R(i * 60, (i % 2) * 300, 20, 20));
  const zonas = calcularZonas([], cadena, 25, 1920, 1080);
  for (let i = 0; i < zonas.length; i++)
    for (let j = i + 1; j < zonas.length; j++) {
      const p = zonas[i], q = zonas[j];
      assert.ok(!(p.x <= q.x + q.w && q.x <= p.x + p.w && p.y <= q.y + q.h && q.y <= p.y + p.h));
    }
  assert.deepEqual(cajaDe([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 5, h: 30 }]), { x: 0, y: 0, w: 25, h: 35 });
});

/** Campo de isla con calma, como lo arma el SDK. */
function campoIsla(obstaculos, opciones = {}, ancho = 960, alto = 540) {
  const calma = rectsCalma(obstaculos.filter((o) => o.tipo === "icono"), 12);
  const op = { isla: 40, amplitud: 20 };
  const campo = campoDistancia(ancho, alto, 6, obstaculos, { redondeo: 8, ruido: { semilla: 4, escala: 0.01, amplitud: op.amplitud }, isla: op.isla, ...opciones });
  return aplicarCalma(campo, calma, { mascara: opciones.mascara ?? null, isla: op.isla, amplitud: op.amplitud, radio: 8, calma: 12 });
}

test("afuera de las zonas el campo no cambia: ni el nuevo ni el interpolado", () => {
  const antesR = [R(100, 100, 76, 94), R(500, 300, 76, 94), R(700, 60, 200, 150, "ventana")];
  const despuesR = [R(260, 120, 76, 94), R(500, 300, 76, 94), R(700, 60, 200, 150, "ventana")];
  const antes = campoIsla(antesR);
  const zonas = calcularZonas(antesR, despuesR, 40 + 20 + 48, 960, 540);
  const { mascara, nodos } = nodosEnZonas(antes, zonas);
  const despues = campoIsla(despuesR, { base: antes, mascara });
  const mezcla = Float32Array.from(antes.d);
  interpolar(mezcla, antes.d, despues.d, nodos, 0.5, 40 + 20 + 12);
  let afuera = 0;
  for (let i = 0; i < mascara.length; i++) {
    if (mascara[i]) continue;
    afuera++;
    assert.equal(despues.d[i], antes.d[i]);
    assert.equal(mezcla[i], antes.d[i]);
  }
  assert.ok(afuera > mascara.length / 2);
  // y adentro de las zonas el campo nuevo es el mismo que calcularlo entero
  const entero = campoIsla(despuesR);
  for (const i of nodos) assert.ok(Math.abs(entero.d[i] - despues.d[i]) < 1e-3);
});

test("un ícono que llega pegado al borde queda en su isla también después de un reacomodo", () => {
  const W = 957, H = 538; // no son múltiplos de la celda: la última columna y fila de nodos caen afuera
  const antesR = [R(100, 100, 76, 94)];
  const despuesR = [R(100, 100, 76, 94), R(W - 76, H - 94, 76, 94), R(0, H - 94, 76, 94)];
  const antes = campoIsla(antesR, {}, W, H);
  for (const zonas of [calcularZonas(antesR, despuesR, 108, W, H), [{ x: 0, y: 0, w: W, h: H }]]) {
    const { mascara } = nodosEnZonas(antes, zonas);
    const despues = campoIsla(despuesR, { base: antes, mascara }, W, H);
    for (const r of rectsCalma(despuesR, 12)) {
      for (let y = Math.max(0, r.y); y <= Math.min(H, r.y + r.h); y += 1)
        for (let x = Math.max(0, r.x); x <= Math.min(W, r.x + r.w); x += 1)
          if (!(muestrear(despues, x, y) < 0)) assert.fail(`(${x}, ${y}) quedó en el agua`);
    }
  }
});

test("la interpolación crece de forma pareja, sin saltos, y una isla nueva brota desde su centro", () => {
  const antesR = [R(100, 100, 76, 94)];
  const despuesR = [R(100, 100, 76, 94), R(600, 250, 76, 94)];
  const tope = 40 + 20 + 12;
  const antes = campoIsla(antesR);
  const zonas = calcularZonas(antesR, despuesR, 108, 960, 540);
  const { mascara, nodos } = nodosEnZonas(antes, zonas);
  const despues = campoIsla(despuesR, { base: antes, mascara });
  const mezcla = { ...antes, d: Float32Array.from(antes.d) };
  const rango = rangoMezcla(antes.d, despues.d, nodos, tope);
  let previo = Float32Array.from(antes.d).map((v) => Math.max(-tope, Math.min(tope, v)));
  let saltoMax = 0, tierraPrevia = 0, centroEnTierra = null;
  for (let ms = 0; ms <= TIEMPOS.crecer + 33; ms += 33) {
    const s = CURVAS.crecer(Math.min(1, ms / TIEMPOS.crecer));
    interpolar(mezcla.d, antes.d, despues.d, nodos, s, tope, rango);
    let tierra = 0;
    for (const i of nodos) {
      saltoMax = Math.max(saltoMax, Math.abs(mezcla.d[i] - previo[i]));
      if (mezcla.d[i] < 0) tierra++;
    }
    assert.ok(tierra >= tierraPrevia, "la isla nueva no se achica mientras crece");
    if (centroEnTierra === null && muestrear(mezcla, 638, 297) < 0) centroEnTierra = ms;
    tierraPrevia = tierra;
    previo = Float32Array.from(mezcla.d);
  }
  // A 30 fps, un cuadro es el 4,4 % de crecer (750 ms); con la pendiente máxima de la curva da ~12,5 %.
  assert.ok(saltoMax <= 0.14 * rango, `salto máximo ${saltoMax.toFixed(2)} de ${rango.toFixed(2)}`);
  for (const i of nodos) assert.ok(Math.abs(mezcla.d[i] - Math.min(despues.d[i], tope)) < 1e-4, "termina en el campo nuevo");
  assert.ok(centroEnTierra > 0 && centroEnTierra < TIEMPOS.crecer * 0.75, `el centro brota a los ${centroEnTierra} ms`);
  assert.ok(muestrear(mezcla, 600 - 10, 250 - 10) < 0, "al final, todo el rect de calma es tierra");
});

test("la isla de una ventana nueva brota de a poco (no aparece entera en un cuadro) y la que se va se encoge", () => {
  const tope = 40 + 20 + 12;
  for (const [antesR, despuesR] of [
    [[R(100, 100, 76, 94)], [R(100, 100, 76, 94), R(500, 200, 360, 240, "ventana")]],
    [[R(100, 100, 76, 94), R(500, 200, 360, 240, "ventana")], [R(100, 100, 76, 94)]],
  ]) {
    const antes = campoIsla(antesR);
    const { mascara, nodos } = nodosEnZonas(antes, calcularZonas(antesR, despuesR, 108, 960, 540));
    const despues = campoIsla(despuesR, { base: antes, mascara });
    const mezcla = Float32Array.from(antes.d);
    const signo = (d) => Array.from(nodos, (i) => d[i] < 0);
    let previo = signo(antes.d), cambiosMax = 0, total = 0;
    for (let ms = 33; ms <= TIEMPOS.crecer + 33; ms += 33) {
      interpolar(mezcla, antes.d, despues.d, nodos, CURVAS.crecer(Math.min(1, ms / TIEMPOS.crecer)), tope);
      const ahora = signo(mezcla);
      const cambios = ahora.filter((v, k) => v !== previo[k]).length;
      cambiosMax = Math.max(cambiosMax, cambios); total += cambios;
      previo = ahora;
    }
    assert.ok(total > 100);
    assert.ok(cambiosMax <= total * 0.2, `en un cuadro cambió ${cambiosMax} de ${total} nodos`);
  }
});

test("enZona: 1 adentro, baja a 0 en el borde y no cuenta los bordes del lienzo", () => {
  const r = { zonas: [{ x: 100, y: 100, w: 200, h: 200 }], px: 1, ancho: 1000, alto: 1000 };
  assert.equal(enZona(r, 200, 200), 1);
  assert.equal(enZona(r, 50, 50), 0);
  assert.ok(Math.abs(enZona(r, 112, 200) - 0.5) < 1e-9);
  assert.equal(enZona(r, 112, 200, 0), 1);
  const todo = { zonas: [{ x: 0, y: 0, w: 1000, h: 1000 }], px: 1, ancho: 1000, alto: 1000 };
  assert.equal(enZona(todo, 1, 1), 1);
  assert.equal(enZona({ zonas: [] }, 1, 1), 0);
});
