// Nombres de lugares inventados: sílabas con la semilla, sin palabras ofensivas. Iguales en es y en.

const INICIOS = ["Ma", "Ve", "Lo", "Ca", "Sa", "Ta", "Mi", "Al", "Bel", "Cor", "Dor", "Fa", "Gal", "Is", "Lu", "Mor",
  "Nar", "Or", "Pe", "Quel", "Ro", "Sel", "Tor", "Ul", "Va", "Zer", "Ar", "Bri", "Ce", "El", "Ga", "Ni", "Ten", "Al"];
const MEDIOS = ["ra", "rru", "le", "lo", "ne", "ni", "ta", "ve", "ma", "ri", "sa", "do", "ga", "lia", "re", "ro", "va", "mi", "ce", "dre"];
const FINALES = ["a", "o", "ia", "ar", "el", "en", "is", "or", "ua", "eda", "ena", "ino", "ara", "ún", "ía", "ales", "ores"];
const ISLAS = ["Isla", "Isla", "Cabo", "Punta", "Bahía", "Tierra de", "Costa", "Monte", "Islas", "Península de"];
const MARES = ["Mar de", "Mar de", "Golfo de", "Aguas de", "Canal de"];
const FIJOS_TIERRA = ["Isla Marrúa", "Cabo de la Bruma", "Tierra Olvidada", "Bahía Cenizo", "Monte Alvareda", "Archipiélago de Calma"];
const FIJOS_MAR = ["Mar de los Susurros", "Golfo Perlado", "Mar de la Bruma", "Mar Cenizo", "Mar de Calma"];

// Lista corta de bloqueo (es y en), sobre el nombre sin tildes y en minúscula.
const BLOQUEO = ["puta", "puto", "culo", "mierda", "caca", "pija", "pene", "verga", "teta", "coño", "cono", "pedo", "mear",
  "nazi", "fuck", "shit", "cunt", "dick", "cock", "porn", "sex", "anal", "nigg", "fag", "rape", "kill", "muerte", "orto", "cago"];

const plano = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿El texto contiene alguna palabra de la lista de bloqueo? (exportada para probarla) */
export const bloqueado = (s) => BLOQUEO.some((b) => plano(s).includes(b));

/** Una palabra inventada de 2 a 3 sílabas. azar: crearAzar(...). */
export function palabra(azar) {
  for (let intento = 0; intento < 20; intento++) {
    let p = azar.elegir(INICIOS);
    if (azar.sig() < 0.6) p += azar.elegir(MEDIOS);
    p += azar.elegir(FINALES);
    if (!bloqueado(p) && p.length >= 4) return p;
  }
  return "Marrúa";
}

/** Generador de nombres sin repetir para una carta (`previos`: los que ya están en ella). */
export function crearNombres(azar, previos = []) {
  const usados = new Set(previos);
  const unico = (fn) => {
    for (let i = 0; i < 12; i++) {
      const n = fn();
      if (!usados.has(n)) { usados.add(n); return n; }
    }
    return fn();
  };
  return {
    tierra: () => unico(() => (azar.sig() < 0.15 ? azar.elegir(FIJOS_TIERRA) : `${azar.elegir(ISLAS)} ${palabra(azar)}`)),
    mar: () => unico(() => (azar.sig() < 0.4 ? azar.elegir(FIJOS_MAR) : `${azar.elegir(MARES)} ${palabra(azar)}`)),
  };
}
