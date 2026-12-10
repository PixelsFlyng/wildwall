// Puente con el host (F7, V4). El transporte se inyecta: el real usa chrome.webview, el simulado vive en memoria.

const EVENTOS = new Set(["estado", "rendimiento"]);

/**
 * transporte: { enviar(mensaje), alRecibir(fn) }
 * llamar(accion, datos) → Promise con los datos; si falla, rechaza con Error cuyo .codigo es el código F8.
 * alEvento(nombre, fn) escucha los eventos del host ("estado", "rendimiento"); devuelve la función para dejar de escuchar.
 */
export function crearPuente(transporte) {
  let siguiente = 1;
  const pendientes = new Map();
  const oyentes = new Map([...EVENTOS].map((e) => [e, new Set()]));

  transporte.alRecibir((m) => {
    if (!m || typeof m !== "object") return;
    if (typeof m.evento === "string") {
      if (EVENTOS.has(m.evento)) for (const fn of oyentes.get(m.evento)) fn(m.datos);
      return;
    }
    if (!Number.isInteger(m.id)) return;
    const p = pendientes.get(m.id);
    if (!p) return; // respuesta de un id desconocido: se descarta
    pendientes.delete(m.id);
    if (m.ok === true) p.resolver(m.datos);
    else {
      const e = new Error(typeof m.error === "string" ? m.error : "datos.invalidos");
      e.codigo = e.message;
      p.rechazar(e);
    }
  });

  const alEvento = (nombre, fn) => {
    const s = oyentes.get(nombre);
    if (!s) return () => {};
    s.add(fn);
    return () => s.delete(fn);
  };

  return {
    llamar(accion, datos) {
      const id = siguiente++;
      return new Promise((resolver, rechazar) => {
        pendientes.set(id, { resolver, rechazar });
        transporte.enviar(datos === undefined ? { id, accion } : { id, accion, datos });
      });
    },
    alEvento,
    alEstado: (fn) => alEvento("estado", fn),
    get pendientes() { return pendientes.size; },
  };
}

/** Transporte real: la WebView2 de ajustes. */
export function transporteReal() {
  const wv = window.chrome.webview;
  return {
    enviar: (m) => wv.postMessage(m),
    alRecibir: (fn) => wv.addEventListener("message", (e) => fn(e.data)),
  };
}

export const hayHost = () => window.parent === window && Boolean(window.chrome?.webview);
