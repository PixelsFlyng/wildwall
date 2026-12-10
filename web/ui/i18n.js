import es from "./textos/es.json" with { type: "json" };
import en from "./textos/en.json" with { type: "json" };

export const TEXTOS = { es, en };

const valido = (x) => x === "es" || x === "en";

/** El idioma del navegador (o de Windows, en la WebView2): es o en. */
export function idiomaDelNavegador() {
  const n = typeof navigator === "object" && navigator ? String(navigator.language ?? "") : "";
  return n.toLowerCase().startsWith("es") ? "es" : "en";
}

/**
 * Traductor: t("clave", {nombre: "x"}) reemplaza {nombre}. Cae a es y, si no hay, a la clave.
 * Solo acepta "es" o "en"; cualquier otro valor usa el idioma del navegador.
 */
export function crearTraductor(idioma, textos = TEXTOS) {
  let actual = valido(idioma) ? idioma : idiomaDelNavegador();
  const t = (clave, vars) => {
    let s = textos[actual]?.[clave] ?? textos.es?.[clave] ?? clave;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
  t.idioma = () => actual;
  /** Cambia el idioma si es es/en. Devuelve true si cambió. */
  t.cambiar = (nuevo) => {
    if (!valido(nuevo) || nuevo === actual) return false;
    actual = nuevo;
    return true;
  };
  return t;
}
