// Ayudas de dibujo del SDK: capas aparte y el fundido genérico de un reacomodo.

/** Un canvas aparte (para hornear lo estático): {canvas, ctx}. */
export function crearCapa(ancho, alto) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(ancho));
  canvas.height = Math.max(1, Math.round(alto));
  return { canvas, ctx: canvas.getContext("2d") };
}

/** Fundido de un fondo sin etapas: la foto de antes se desvanece adentro de las zonas. */
export function dibujarFundido(ctx, r, foto) {
  ctx.save();
  ctx.beginPath();
  for (const z of r.zonas) ctx.rect(z.x, z.y, z.w, z.h);
  ctx.clip();
  ctx.globalAlpha = 1 - r.suave;
  ctx.drawImage(foto, 0, 0);
  ctx.restore();
}
