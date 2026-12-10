using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Lee, valida y escribe el manifest.json de un fondo (F4).</summary>
internal static partial class ManifiestoJson
{
    public const int Tope = 64 * 1024;
    public static readonly string[] PaletaCapas = ["#0b0712", "#1c1030", "#f0128e", "#18e0ff", "#f5f0ff"];

    [GeneratedRegex("^[a-zA-Z][a-zA-Z0-9]{0,31}$")] private static partial Regex ClaveRx();
    [GeneratedRegex("^[a-z0-9-]{1,40}$")] private static partial Regex IdRx();

    public static bool IdValido(string? id) => id != null && IdRx().IsMatch(id);

    /// <summary>JSON acotado en profundidad; null si no se puede leer.</summary>
    public static JsonNode? Leer(byte[] datos, int profundidad = 16)
    {
        try { return JsonNode.Parse(Archivos.SinBom(datos), null, new JsonDocumentOptions { MaxDepth = profundidad }); }
        catch (Exception e) when (e is JsonException or ArgumentException or InvalidOperationException) { return null; }
    }

    internal static string? Cad(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
    internal static bool Num(JsonNode? n, out double d)
    {
        d = 0;
        return n is JsonValue v && v.TryGetValue<double>(out d) && double.IsFinite(d);
    }

    static bool? Bool(JsonNode? n, out bool valido)
    {
        valido = true;
        if (n is null) return null;
        if (n is JsonValue v && v.TryGetValue<bool>(out var b)) return b;
        valido = false;
        return null;
    }

    static TextoBilingue? Texto(JsonNode? n, int max)
    {
        string? es, en;
        if (Cad(n) is { } s) es = en = s;
        else if (n is JsonObject o) { es = Cad(o["es"]); en = Cad(o["en"]); }
        else return null;
        var e1 = Reglas.Limpiar(es ?? en, max);
        var e2 = Reglas.Limpiar(en ?? es, max);
        if (e1.Length == 0) e1 = e2;
        if (e2.Length == 0) e2 = e1;
        return new TextoBilingue(e1, e2);
    }

    static IReadOnlyList<string>? Colores(JsonNode? n)
    {
        if (n is not JsonArray a || a.Count != 5) return null;
        var l = new List<string>(5);
        foreach (var x in a)
        {
            var s = Cad(x);
            if (!Reglas.EsHex(s)) return null;
            l.Add(s!.ToLowerInvariant());
        }
        return l;
    }

    public static Resultado<Manifiesto> Parsear(JsonNode? nodo)
    {
        var mal = Resultado<Manifiesto>.Mal(Codigos.ManifiestoInvalido);
        if (nodo is not JsonObject o) return mal;
        if (Cad(o["formato"]) != "wildwall-fondo" || !Num(o["v"], out var ver) || ver != 1) return mal;
        var tipo = Cad(o["tipo"]);
        if (tipo is not ("programado" or "capas" or "variante")) return mal;
        var nombre = Texto(o["nombre"], 60);
        if (nombre is null || nombre.Es.Length == 0) return mal;
        var desc = o["descripcion"] is null ? new TextoBilingue("", "") : Texto(o["descripcion"], 300);
        if (desc is null) return mal;
        var autor = o["autor"] is null ? "" : Cad(o["autor"]);
        if (autor is null) return mal;
        autor = Reglas.Limpiar(autor, 60);

        string? entrada = null, bas = null;
        if (tipo == "programado")
        {
            entrada = Cad(o["entrada"]);
            if (!Reglas.RutaValida(entrada, out _) || !entrada!.EndsWith(".html", StringComparison.OrdinalIgnoreCase)) return mal;
        }
        else if (tipo == "variante")
        {
            bas = Cad(o["base"]);
            if (!IdValido(bas)) return mal;
            return Resultado<Manifiesto>.Bien(new Manifiesto(tipo, nombre, desc, autor, null, bas, [], [], new ReaccionesManifiesto(null, null, null, null)));
        }

        var paletas = new List<Paleta>();
        if (o["paletas"] is { } pn)
        {
            if (pn is not JsonArray pa || pa.Count > 8) return mal;
            foreach (var p in pa)
            {
                if (p is not JsonObject po) return mal;
                var c = Colores(po["colores"]);
                var pnom = Texto(po["nombre"], 60);
                if (c is null || pnom is null) return mal;
                IReadOnlyList<string>? noche = null;
                if (po["noche"] is { } nn) { noche = Colores(nn); if (noche is null) return mal; }
                paletas.Add(new Paleta(pnom, c, noche));
            }
        }

        var grupos = new List<Grupo>();
        var claves = new HashSet<string>();
        if (o["grupos"] is { } gn)
        {
            if (gn is not JsonArray ga || ga.Count > 8) return mal;
            foreach (var g in ga)
            {
                if (g is not JsonObject go) return mal;
                var controles = new List<Control>();
                if (go["controles"] is { } cn)
                {
                    if (cn is not JsonArray ca) return mal;
                    foreach (var c in ca)
                    {
                        var ctrl = ParsearControl(c);
                        if (ctrl is null || !claves.Add(ctrl.Clave) || claves.Count > 32) return mal;
                        controles.Add(ctrl);
                    }
                }
                grupos.Add(new Grupo(Texto(go["nombre"], 60) ?? new TextoBilingue("", ""), controles));
            }
        }

        var rea = new ReaccionesManifiesto(null, null, null, null);
        if (o["reacciones"] is { } rn)
        {
            if (rn is not JsonObject ro) return mal;
            var p = Bool(ro["puntero"], out var v1); var c2 = Bool(ro["clic"], out var v2);
            var h = Bool(ro["hora"], out var v3); var s2 = Bool(ro["sonido"], out var v4);
            if (!(v1 && v2 && v3 && v4)) return mal;
            rea = new ReaccionesManifiesto(p, c2, h, s2);
        }
        if (tipo == "capas") rea = new ReaccionesManifiesto(rea.Puntero ?? true, rea.Clic ?? true, rea.Hora ?? true, rea.Sonido ?? false);
        return Resultado<Manifiesto>.Bien(new Manifiesto(tipo, nombre, desc, autor, entrada, bas, paletas, grupos, rea));
    }

    static Control? ParsearControl(JsonNode? n)
    {
        if (n is not JsonObject c) return null;
        var clave = Cad(c["clave"]);
        var nombre = Texto(c["nombre"], 60);
        var tipo = Cad(c["tipo"]);
        if (clave is null || !ClaveRx().IsMatch(clave) || nombre is null || nombre.Es.Length == 0) return null;
        if (tipo == "interruptor")
        {
            var d = Num(c["defecto"], out var dv) && dv >= 0.5 ? 1 : 0;
            return new Control(clave, nombre, tipo, 0, 1, 1, d);
        }
        if (tipo != "deslizador" || !Num(c["min"], out var min) || !Num(c["max"], out var max) || !Num(c["paso"], out var paso)) return null;
        if (!(min < max) || Math.Abs(min) > 1e6 || Math.Abs(max) > 1e6 || !(paso > 0) || paso > max - min) return null;
        var def = Num(c["defecto"], out var dd) ? Math.Clamp(dd, min, max) : min;
        return new Control(clave, nombre, tipo, min, max, paso, def);
    }

    /// <summary>La variante toma de su base la entrada, las paletas, los grupos y las reacciones.</summary>
    public static Manifiesto Combinar(Manifiesto variante, Manifiesto baseM) =>
        variante with { Entrada = baseM.Entrada, Paletas = baseM.Paletas, Grupos = baseM.Grupos, Reacciones = baseM.Reacciones };

    static JsonObject Bil(TextoBilingue t) => new() { ["es"] = t.Es, ["en"] = t.En };
    static JsonArray Hexes(IEnumerable<string> l) => new(l.Select(x => (JsonNode?)JsonValue.Create(x)).ToArray());

    /// <summary>manifest.json normalizado. La variante guarda solo lo suyo.</summary>
    public static JsonObject Escribir(Manifiesto m)
    {
        var o = new JsonObject
        {
            ["formato"] = "wildwall-fondo", ["v"] = 1, ["tipo"] = m.Tipo,
            ["nombre"] = Bil(m.Nombre), ["descripcion"] = Bil(m.Descripcion), ["autor"] = m.Autor,
        };
        if (m.Tipo == "variante") { o["base"] = m.Base; return o; }
        if (m.Tipo == "programado") o["entrada"] = m.Entrada;
        var paletas = new JsonArray();
        foreach (var p in m.Paletas)
        {
            var po = new JsonObject { ["nombre"] = Bil(p.Nombre), ["colores"] = Hexes(p.Colores) };
            if (p.Noche != null) po["noche"] = Hexes(p.Noche);
            paletas.Add(po);
        }
        o["paletas"] = paletas;
        var grupos = new JsonArray();
        foreach (var g in m.Grupos)
        {
            var controles = new JsonArray();
            foreach (var c in g.Controles)
                controles.Add(new JsonObject
                {
                    ["clave"] = c.Clave, ["nombre"] = Bil(c.Nombre), ["tipo"] = c.Tipo,
                    ["min"] = c.Min, ["max"] = c.Max, ["paso"] = c.Paso, ["defecto"] = c.Defecto,
                });
            grupos.Add(new JsonObject { ["nombre"] = Bil(g.Nombre), ["controles"] = controles });
        }
        o["grupos"] = grupos;
        var r = new JsonObject();
        if (m.Reacciones.Puntero is { } a) r["puntero"] = a;
        if (m.Reacciones.Clic is { } b) r["clic"] = b;
        if (m.Reacciones.Hora is { } c3) r["hora"] = c3;
        if (m.Reacciones.Sonido is { } d) r["sonido"] = d;
        o["reacciones"] = r;
        return o;
    }

    public static byte[] ABytes(JsonNode n) => System.Text.Encoding.UTF8.GetBytes(n.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
}
