// Reacomodo por etapas (V2, W1 de la v3): espera, retención por fuente, máquina de etapas, zonas e interpolación del campo.
// Puro: sin DOM ni reloj propio (el tiempo entra por parámetro), así se prueba con un reloj de mentira.

export const TIEMPOS = Object.freeze({
  espera: 600, salir: 350, crecer: 750, volver: 450, fundido: 600, fundidoCorto: 150, arrastreMax: 20000,
});
export const MAX_ZONAS = 32;

/** Curva cubic-bezier(x1, y1, x2, y2) como en CSS: x (0..1) → y. */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t;
  const Y = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (!(x > 0)) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 32; i++) {
      const v = X(t);
      if (Math.abs(v - x) < 1e-7) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return Y(t);
  };
}

export const CURVAS = Object.freeze({
  salir: cubicBezier(0.4, 0, 1, 1),
  crecer: cubicBezier(0.45, 0, 0.2, 1),
  volver: cubicBezier(0.2, 0.8, 0.2, 1),
  fundido: cubicBezier(0.42, 0, 0.58, 1), // parejo: el fundido cambia todo de una, sin un arranque brusco
});

const igual = (a, b, tol) =>
  a.tipo === b.tipo && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol && Math.abs(a.w - b.w) <= tol && Math.abs(a.h - b.h) <= tol;
const tocan = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
const unir = (a, b) => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** ¿Dos listas de rects son iguales, en el mismo orden, con ±tol en x, y, w, h? */
export function rectsIguales(a, b, tol = 1) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!igual({ ...a[i], tipo: 0 }, { ...b[i], tipo: 0 }, tol)) return false;
  return true;
}

/** Caja de todas las zonas (o null si no hay). */
export function cajaDe(zonas) {
  return zonas.length ? zonas.reduce(unir) : null;
}

/** Las cajas que se tocan, unidas en su caja (una lista nueva; las de entrada no cambian). */
export function juntarCajas(cajas) {
  const res = [];
  for (let z of cajas) {
    for (let i = 0; i < res.length; ) {
      if (tocan(res[i], z)) { z = unir(res[i], z); res.splice(i, 1); i = 0; } else i++;
    }
    res.push(z);
  }
  return res;
}

/**
 * Zonas que cambian entre dos listas de rects (con `tipo`). Un rect que se fue o llegó da una zona del
 * tamaño del rect agrandado `alcance`, recortada al lienzo; las que se tocan se unen en su caja; con más
 * de MAX_ZONAS, una sola del tamaño del lienzo. Dos rects son iguales si difieren ≤ tol en x, y, w, h.
 */
export function calcularZonas(antes, despues, alcance, ancho, alto, tol = 1) {
  const libres = antes.slice();
  const cambiados = [];
  for (const r of despues) {
    const i = libres.findIndex((a) => igual(a, r, tol));
    if (i >= 0) libres.splice(i, 1); else cambiados.push(r);
  }
  cambiados.push(...libres);
  const res = [];
  for (const r of cambiados) {
    const x0 = Math.max(0, r.x - alcance), y0 = Math.max(0, r.y - alcance);
    const x1 = Math.min(ancho, r.x + r.w + alcance), y1 = Math.min(alto, r.y + r.h + alcance);
    if (x1 <= x0 || y1 <= y0) continue;
    let z = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    for (let i = 0; i < res.length; ) {
      if (tocan(res[i], z)) { z = unir(res[i], z); res.splice(i, 1); i = 0; } else i++;
    }
    res.push(z);
  }
  return res.length > MAX_ZONAS ? [{ x: 0, y: 0, w: ancho, h: alto }] : res;
}

/**
 * Nodos del campo que usa cualquier punto de las zonas (los de cada celda de la grilla que las toca, también
 * la última columna y fila, que caen afuera del lienzo): {mascara: Uint8Array por nodo, nodos: Int32Array}.
 */
export function nodosEnZonas(campo, zonas) {
  const { cols, filas, celda } = campo;
  const mascara = new Uint8Array(cols * filas);
  let n = 0;
  for (const z of zonas) {
    const i0 = Math.max(0, Math.floor(z.x / celda)), i1 = Math.min(cols - 1, Math.ceil((z.x + z.w) / celda));
    const j0 = Math.max(0, Math.floor(z.y / celda)), j1 = Math.min(filas - 1, Math.ceil((z.y + z.h) / celda));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const idx = j * cols + i;
        if (!mascara[idx]) { mascara[idx] = 1; n++; }
      }
  }
  const nodos = new Int32Array(n);
  for (let idx = 0, k = 0; idx < mascara.length; idx++) if (mascara[idx]) nodos[k++] = idx;
  return { mascara, nodos };
}

/** La mayor diferencia entre a y b (con el agua acotada a +tope) en los nodos dados. */
export function rangoMezcla(a, b, nodos, tope) {
  let rango = 0;
  for (let k = 0; k < nodos.length; k++) {
    const i = nodos[k];
    const d = Math.abs((a[i] > tope ? tope : a[i]) - (b[i] > tope ? tope : b[i]));
    if (d > rango) rango = d;
  }
  return rango;
}

/**
 * destino[i] = el campo en el punto s (0..1) del paso de a hacia b, solo en los nodos dados. El agua se
 * acota a +tope para que el mar lejano no demore la isla nueva. Es un cambio por niveles, no una mezcla
 * lineal: la tierra nueva aparece donde b + rango·(1 − s) < 0 y la que se va se pierde donde
 * a + rango·s ≥ 0, así brota desde su centro (o se encoge hacia él) con un frente que avanza parejo,
 * sin que medio interior cruce el 0 en un solo cuadro. Vale a con s = 0 y b con s = 1.
 */
export function interpolar(destino, a, b, nodos, s, tope, rango = rangoMezcla(a, b, nodos, tope)) {
  const sube = rango * (1 - s), baja = rango * s;
  for (let k = 0; k < nodos.length; k++) {
    const i = nodos[k];
    const x = a[i] > tope ? tope : a[i], y = b[i] > tope ? tope : b[i];
    let m = y + sube;
    if (x + baja < m) m = x + baja;
    const alto = x > y ? x : y;
    destino[i] = alto < m ? alto : m;
  }
  return destino;
}

/**
 * 0..1: 1 adentro de una zona y baja a 0 en su borde (en `borde` px). Los bordes que coinciden con el
 * del lienzo no cuentan, así una zona del tamaño del lienzo vale 1 en todos lados.
 */
export function enZona(r, x, y, borde) {
  const b = Number.isFinite(borde) ? borde : 24 * (r?.px ?? 1);
  const ancho = r?.ancho ?? Infinity, alto = r?.alto ?? Infinity;
  let mejor = 0;
  for (const z of r?.zonas ?? []) {
    if (x < z.x || x > z.x + z.w || y < z.y || y > z.y + z.h) continue;
    const d = Math.min(
      z.x > 0 ? x - z.x : Infinity, z.x + z.w < ancho ? z.x + z.w - x : Infinity,
      z.y > 0 ? y - z.y : Infinity, z.y + z.h < alto ? z.y + z.h - y : Infinity,
    );
    const v = b > 0 ? Math.min(1, d / b) : 1;
    if (v > mejor) mejor = v;
  }
  return mejor;
}

const SIGUIENTE = { salir: "crecer", crecer: "volver", volver: "quieto", fundido: "quieto" };

/**
 * La máquina de etapas. `empezar()` arma la tanda y devuelve "etapas", "fundido", "corto" o null
 * (null = no hay nada que mostrar). `etapa(nombre, salto)` avisa cada etapa nueva; salto = true si se
 * llegó saltando al final (pausa o cambio de config). La retención va por fuente ("iconos" o "ventanas"),
 * cada una con su tope de `arrastreMax`: la máquina espera si cualquiera está retenida. Guarda solo
 * números y banderas: nada crece con la cantidad de mensajes, y hay como mucho una tanda en curso y una pendiente.
 */
export function crearMaquina({ empezar, etapa, tiempos = TIEMPOS }) {
  let estado = "quieto", inicio = 0, duracion = 0, pendiente = false, ultimo = 0;
  const reten = { iconos: { activa: false, desde: 0 }, ventanas: { activa: false, desde: 0 } };

  const durDe = (nombre, corto) => (nombre === "fundido" ? (corto ? tiempos.fundidoCorto : tiempos.fundido) : tiempos[nombre] ?? 0);
  const retenida = (ahora) => Object.values(reten).some((f) => f.activa && ahora - f.desde < tiempos.arrastreMax);

  function intentar(ahora) {
    if (!pendiente || ahora - ultimo < tiempos.espera || retenida(ahora)) return;
    pendiente = false;
    const modo = empezar(ahora);
    if (!modo) return;
    estado = modo === "etapas" ? "salir" : "fundido";
    inicio = ahora;
    duracion = durDe(estado, modo === "corto");
    etapa(estado, false);
  }

  /** Solo la retención: arr undefined no la cambia. Una fuente desconocida cuenta como "ventanas". */
  function retener(ahora, arr, fuente = "ventanas") {
    if (arr === undefined) return;
    const f = reten[fuente === "iconos" ? "iconos" : "ventanas"];
    if (arr === true && !f.activa) f.desde = ahora;
    f.activa = arr === true;
  }

  return {
    get etapa() { return estado; },
    get pendiente() { return pendiente; },
    /** Llegó un cambio de `iconos` o de `ventanas` (con su `arrastrando`): reinicia la espera. */
    cambio(ahora, arr, fuente) {
      pendiente = true;
      ultimo = ahora;
      retener(ahora, arr, fuente);
    },
    /** Llegó un mensaje sin cambio de geometría: solo cambia la retención de esa fuente. */
    retener,
    /** Avanza al tiempo `ahora`; devuelve {etapa, k} con k el progreso lineal de la etapa. */
    paso(ahora) {
      while (estado !== "quieto" && ahora - inicio >= duracion) {
        inicio += duracion;
        estado = SIGUIENTE[estado];
        duracion = durDe(estado, false);
        etapa(estado, false);
      }
      if (estado === "quieto") intentar(ahora);
      return { etapa: estado, k: estado === "quieto" ? 1 : Math.min(1, Math.max(0, (ahora - inicio) / duracion)) };
    },
    /** Salta al final de la tanda en curso (pausa, redimensionar, cambio de semilla o valores). */
    terminar() {
      if (estado === "salir" || estado === "crecer") { estado = "volver"; etapa("volver", true); }
      if (estado === "volver" || estado === "fundido") { estado = "quieto"; etapa("quieto", true); }
    },
    /** Olvida los cambios pendientes (ya se aplicaron de una). */
    descartar() { pendiente = false; },
  };
}
