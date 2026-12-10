using System.Text.Json.Nodes;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Migración de ajustes.json v1 → v2 → v3 y limpieza del idioma (S6).</summary>
internal static class MigracionAjustes
{
    public static readonly IReadOnlySet<string> DeFabrica = new HashSet<string>
    {
        "mapa-antiguo", "carta-nautica", "archipielago-neon", "arena-zen", "pradera-acuarela", "cosmos",
    };

    /// <summary>De los fondos de fábrica queda solo la semilla y las reacciones: paleta y valores vuelven a los defectos (el resto, los normaliza el repositorio). Variantes y propios no se tocan.</summary>
    public static Ajustes DeV1(Ajustes a)
    {
        var fondos = new Dictionary<string, ConfigFondo>();
        foreach (var (id, c) in a.Fondos ?? new Dictionary<string, ConfigFondo>())
        {
            if (c is null) continue;
            fondos[id] = id is not null && DeFabrica.Contains(id) ? new ConfigFondo(c.Semilla, null!, null!, c.Reacciones) : c;
        }
        return a with { V = 2, Fondos = fondos };
    }

    /// <summary>v2 → v3: en los 6 fondos de antes, un tamaño de isla de 140 (el defecto viejo) pasa a 120. Lo demás no se toca.</summary>
    public static Ajustes DeV2(Ajustes a)
    {
        var fondos = new Dictionary<string, ConfigFondo>();
        foreach (var (id, c) in a.Fondos ?? new Dictionary<string, ConfigFondo>())
        {
            if (c is null || id is null) continue;
            if (DeFabrica.Contains(id) && c.Valores is not null
                && c.Valores.TryGetValue("isla", out var isla) && Math.Abs(isla - 140) <= 0.001)
            {
                var valores = new Dictionary<string, double>(c.Valores) { ["isla"] = 120 };
                fondos[id] = c with { Valores = valores };
            }
            else fondos[id] = c;
        }
        return a with { V = 3, Fondos = fondos };
    }

    /// <summary>Copia ajustes.json a ajustes.json.v1-&lt;fecha&gt; una sola vez (si ya hay una, no hace otra). Devuelve false si no pudo copiar.</summary>
    public static bool CopiarV1(string archivo) => Copiar(archivo, "v1");

    /// <summary>Lo mismo con ajustes.json.v2-&lt;fecha&gt;.</summary>
    public static bool CopiarV2(string archivo) => Copiar(archivo, "v2");

    static bool Copiar(string archivo, string version)
    {
        try
        {
            var carpeta = Path.GetDirectoryName(archivo)!;
            if (Directory.GetFiles(carpeta, Path.GetFileName(archivo) + "." + version + "-*").Length > 0) return true;
            File.Copy(archivo, archivo + "." + version + "-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"), false);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }

    /// <summary>"es" o "en"; cualquier otra cosa (otro código, número, objeto, texto enorme) es null.</summary>
    public static string? Idioma(string? valor) => valor is "es" or "en" ? valor : null;

    /// <summary>Antes de deserializar: un general.idioma que no es un texto "es"/"en" se borra, para que un tipo raro no tire todo el archivo.</summary>
    public static void LimpiarIdioma(JsonNode raiz)
    {
        if (raiz is not JsonObject o || o["general"] is not JsonObject g || !g.ContainsKey("idioma")) return;
        var texto = g["idioma"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
        g["idioma"] = Idioma(texto);
    }
}
