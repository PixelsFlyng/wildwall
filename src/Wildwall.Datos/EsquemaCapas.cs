using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Valida y acota capas.json (F5) leyendo web/comun/esquema-capas.json, la única fuente de rangos.</summary>
internal sealed partial class EsquemaCapas
{
    public const int TopeBytes = 256 * 1024, MaxProfundidad = 10;
    [GeneratedRegex(@"^img/[a-z0-9-]{1,40}\.(png|webp|jpg)$")] private static partial Regex ImagenRx();

    readonly JsonObject _tipos, _comunes;
    public int MaxCapas { get; }
    public int MaxImagenes { get; }

    EsquemaCapas(JsonObject tipos, JsonObject comunes, int maxCapas, int maxImagenes)
    {
        _tipos = tipos; _comunes = comunes; MaxCapas = maxCapas; MaxImagenes = maxImagenes;
    }

    public static EsquemaCapas? Cargar(string archivo)
    {
        try
        {
            if (!File.Exists(archivo) || new FileInfo(archivo).Length > 256 * 1024) return null;
            if (ManifiestoJson.Leer(File.ReadAllBytes(archivo)) is not JsonObject o) return null;
            if (o["tipos"] is not JsonObject tipos) return null;
            var comunes = o["comunes"] as JsonObject ?? new JsonObject();
            var maxC = ManifiestoJson.Num(o["maxCapas"], out var mc) ? (int)mc : 24;
            var maxI = ManifiestoJson.Num(o["maxImagenes"], out var mi) ? (int)mi : 12;
            return new EsquemaCapas(tipos, comunes, maxC, maxI);
        }
        catch (IOException) { return null; }
    }

    public static bool NombreImagenValido(string? s) => s != null && ImagenRx().IsMatch(s);

    /// <summary>Capas de un fondo nuevo: una de cada clase, todas con sus valores por defecto.</summary>
    public JsonObject PorDefecto()
    {
        var arr = new JsonArray();
        foreach (var t in new[] { "fondo", "terreno", "borde", "decoraciones", "particulas", "reacciones" })
            arr.Add(new JsonObject { ["tipo"] = t });
        return Normalizar(new JsonObject { ["formato"] = "wildwall-capas", ["v"] = 1, ["capas"] = arr }, _ => true).Valor!;
    }

    static int Profundidad(JsonNode? n, int actual)
    {
        if (actual > MaxProfundidad) return actual;
        var max = actual;
        if (n is JsonObject o) foreach (var kv in o) max = Math.Max(max, Profundidad(kv.Value, actual + 1));
        else if (n is JsonArray a) foreach (var x in a) max = Math.Max(max, Profundidad(x, actual + 1));
        return max;
    }

    /// <summary>Devuelve la versión normalizada o CapasInvalidas. <paramref name="existeImagen"/> recibe "img/xxx.png".</summary>
    public Resultado<JsonObject> Normalizar(JsonNode? capas, Func<string, bool> existeImagen)
    {
        var mal = Resultado<JsonObject>.Mal(Codigos.CapasInvalidas);
        if (capas is not JsonObject raiz || Profundidad(raiz, 1) > MaxProfundidad) return mal;
        if (ManifiestoJson.Cad(raiz["formato"]) != "wildwall-capas" || raiz["capas"] is not JsonArray lista || lista.Count > MaxCapas) return mal;
        if (System.Text.Encoding.UTF8.GetByteCount(raiz.ToJsonString()) > TopeBytes) return mal;

        var salida = new JsonArray();
        var cuenta = new Dictionary<string, int>();
        foreach (var item in lista)
        {
            if (item is not JsonObject co || ManifiestoJson.Cad(co["tipo"]) is not { } tipo || _tipos[tipo] is not JsonObject def) continue;
            var max = ManifiestoJson.Num(def["max"], out var m) ? (int)m : 1;
            cuenta[tipo] = cuenta.GetValueOrDefault(tipo) + 1;
            if (cuenta[tipo] > max) continue;
            var o = new JsonObject { ["tipo"] = tipo };
            foreach (var (clave, regla) in _comunes.Concat(def["props"] as JsonObject ?? new JsonObject()))
                if (regla is JsonObject r) o[clave] = Valor(r, co[clave], existeImagen);
            salida.Add(o);
        }
        return Resultado<JsonObject>.Bien(new JsonObject { ["formato"] = "wildwall-capas", ["v"] = 1, ["capas"] = salida });
    }

    static JsonNode? Valor(JsonObject r, JsonNode? v, Func<string, bool> existeImagen)
    {
        var t = ManifiestoJson.Cad(r["t"]);
        var defecto = r["defecto"];
        ManifiestoJson.Num(r["min"], out var min); ManifiestoJson.Num(r["max"], out var max);
        switch (t)
        {
            case "numero":
                return ManifiestoJson.Num(v, out var d) ? Math.Clamp(d, min, max) : Copia(defecto);
            case "entero":
                return ManifiestoJson.Num(v, out var e) ? (long)Math.Clamp(Math.Round(e), min, max) : Copia(defecto);
            case "color":
                return ManifiestoJson.Num(v, out var c) ? (long)Math.Clamp(Math.Round(c), 0, 4) : Copia(defecto);
            case "bool":
                return v is JsonValue bv && bv.TryGetValue<bool>(out var b) ? b : Copia(defecto);
            case "opcion":
                var s = ManifiestoJson.Cad(v);
                if (s != null && r["opciones"] is JsonArray ops && ops.Any(x => ManifiestoJson.Cad(x) == s)) return s;
                return Copia(defecto);
            case "imagen":
                var img = ManifiestoJson.Cad(v);
                return img != null && NombreImagenValido(img) && existeImagen(img) ? img : null;
            default:
                return Copia(defecto);
        }
    }

    static JsonNode? Copia(JsonNode? n) => n?.DeepClone();
}
