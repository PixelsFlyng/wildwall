// Azar determinista: el mismo número de semilla da siempre lo mismo.

/** Generador mulberry32. */
export function crearAzar(semilla) {
  let s = (semilla | 0) >>> 0;
  const sig = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    sig,
    entre: (a, b) => a + (b - a) * sig(),
    entero: (a, b) => a + Math.floor(sig() * (b - a + 1)), // incluye a y b
    elegir: (arr) => arr[Math.floor(sig() * arr.length)],
    gauss: () => {
      const u = Math.max(sig(), 1e-12), v = sig();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
}

function aleatorioReticula(ix, iy, semilla) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(semilla, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

const suave = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Ruido de valor 2D: r2 en [-1, 1], fbm suma octavas y queda en [-1, 1]. */
export function crearRuido(semilla) {
  const s = semilla | 0;
  const r2 = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = suave(x - ix), fy = suave(y - iy);
    const a = aleatorioReticula(ix, iy, s), b = aleatorioReticula(ix + 1, iy, s);
    const c = aleatorioReticula(ix, iy + 1, s), d = aleatorioReticula(ix + 1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (x, y, octavas = 4) => {
    let suma = 0, amp = 1, norma = 0, f = 1;
    for (let i = 0; i < octavas; i++) {
      suma += amp * r2(x * f, y * f);
      norma += amp;
      amp *= 0.5;
      f *= 2;
    }
    return suma / norma;
  };
  return { r2, fbm };
}
