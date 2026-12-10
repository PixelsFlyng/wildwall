// Retro: dibujos de píxeles propios (arbolitos, monedas, nubes de bloques). Cada letra es un color del fondo.
export const SPRITES = {
  arbol: [
    [" GGg ", "GGggg", "Ggggo", " ggo ", "  t  ", "  t  "],
    ["  G  ", " Ggo ", " ggo ", "Gggoo", "  t  ", "  t  "],
  ],
  moneda: [[" aa ", "aLad", "aLad", "aLad", " dd "]],
  nube: [
    ["   nnnn     ", " nnnnnnnnn  ", "nnnnnnnnnnnn", " ssssssssss "],
    ["     nnn    ", "  nnnnnnnn  ", " nnnnnnnnnnn", "  sssssssss "],
  ],
};

/** Colores de cada letra, de los colores derivados de la paleta (coloresRetro). */
export function letras(col) {
  return { G: col.pastoLuz, g: col.pasto, o: col.pastoSombra, t: col.fondo, a: col.acento, L: col.acentoLuz, d: col.acentoSombra, n: col.nube, s: col.nubeSombra };
}

/** Dibuja el sprite centrado en (0, 0) con píxeles de `u` px, por tramos del mismo color. */
export function pintarSprite(c, filas, colores, u) {
  const w = filas[0].length * u, h = filas.length * u, x0 = -w / 2, y0 = -h / 2;
  filas.forEach((fila, j) => {
    let i = 0;
    while (i < fila.length) {
      const ch = fila[i];
      let k = i + 1;
      while (k < fila.length && fila[k] === ch) k++;
      if (ch !== " ") { c.fillStyle = colores[ch]; c.fillRect(x0 + i * u, y0 + j * u, (k - i) * u, u); }
      i = k;
    }
  });
}
