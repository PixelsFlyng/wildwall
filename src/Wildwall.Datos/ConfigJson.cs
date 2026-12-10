using System.Security.Cryptography;
using System.Text.Json;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Normalización de la config de un fondo (F6) contra su manifiesto.</summary>
internal static class ConfigJson
{
    public static ConfigFondo Normalizar(Manifiesto m, ConfigFondo? c)
    {
        var semilla = c is null ? RandomNumberGenerator.GetInt32(int.MaxValue) : Math.Clamp(c.Semilla, 0, int.MaxValue);

        IReadOnlyList<string> paleta = m.Paletas.Count > 0 ? m.Paletas[0].Colores : ManifiestoJson.PaletaCapas;
        if (c?.Paleta is { Count: 5 } p && p.All(Reglas.EsHex)) paleta = p.Select(x => x.ToLowerInvariant()).ToList();

        var valores = new Dictionary<string, double>();
        foreach (var ctrl in m.Grupos.SelectMany(g => g.Controles))
        {
            var v = c?.Valores != null && c.Valores.TryGetValue(ctrl.Clave, out var x) && double.IsFinite(x) ? x : ctrl.Defecto;
            v = Math.Clamp(v, ctrl.Min, ctrl.Max);
            valores[ctrl.Clave] = ctrl.Tipo == "interruptor" ? (v >= 0.5 ? 1 : 0) : v;
        }

        var d = m.Reacciones;
        var r = c?.Reacciones;
        var rea = new Reacciones(
            d.Puntero is { } a && (r?.Puntero ?? a),
            d.Clic is { } b && (r?.Clic ?? b),
            d.Hora is { } h && (r?.Hora ?? h),
            d.Sonido is { } s && (r?.Sonido ?? s));
        return new ConfigFondo(semilla, paleta, valores, rea);
    }

    /// <summary>config.json de un zip: tiene que ser un objeto JSON con la forma de ConfigFondo.</summary>
    public static ConfigFondo? Leer(byte[] datos)
    {
        try
        {
            if (ManifiestoJson.Leer(datos) is not System.Text.Json.Nodes.JsonObject) return null;
            return JsonSerializer.Deserialize<ConfigFondo>(Archivos.SinBom(datos), Json.Opciones);
        }
        catch (JsonException) { return null; }
    }

    public static byte[] Escribir(ConfigFondo c) => JsonSerializer.SerializeToUtf8Bytes(c, new JsonSerializerOptions(Json.Opciones) { WriteIndented = true });
}
