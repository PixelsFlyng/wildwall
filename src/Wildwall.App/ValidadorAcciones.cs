using System.Text.Json;
using System.Text.RegularExpressions;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>Mensaje de la interfaz ya leído: id de respuesta, acción y datos (sin validar todavía).</summary>
public sealed record Peticion(long Id, string Accion, JsonElement Datos);

/// <summary>Resultado de leer un mensaje: la petición, o el código de error (con el id, si se pudo leer, para contestarle).</summary>
public sealed record Lectura(Peticion? Peticion, long? Id, string? Error);

/// <summary>Tamaño de la ventana de la interfaz en px CSS (innerWidth, innerHeight).</summary>
public readonly record struct Vista(int Ancho, int Alto);

public sealed record ParcialConfig(int? Semilla, IReadOnlyList<string>? Paleta, IReadOnlyDictionary<string, double>? Valores,
    bool? Puntero, bool? Clic, bool? Hora, bool? Sonido);

/// <summary>S3: validación de todo lo que llega de la interfaz de ajustes (F7). Pura y testeada.</summary>
public static partial class ValidadorAcciones
{
    public const int MaximoMensaje = 512 * 1024;

    public static readonly IReadOnlySet<string> Acciones = new HashSet<string>
    {
        "estado", "fondo.aplicar", "fondo.config", "fondo.nuevo", "fondo.duplicar", "fondo.renombrar", "fondo.borrar",
        "fondo.importar", "fondo.exportar", "capas.leer", "capas.guardar", "imagen.agregar", "miniatura.capturar",
        "general.guardar", "pausa.cambiar", "arranque.cambiar", "rotacion.guardar", "hora.simular", "plantilla.guardar", "carpeta.abrir",
    };

    [GeneratedRegex("^[a-z0-9-]{1,40}$")] private static partial Regex Id();
    [GeneratedRegex("^#[0-9a-fA-F]{6}$")] private static partial Regex Hex();
    [GeneratedRegex("^[a-zA-Z][a-zA-Z0-9]{0,31}$")] private static partial Regex Clave();

    /// <summary>Lee el sobre {id, accion, datos}. Acción desconocida → accion.invalida.</summary>
    public static Lectura Leer(string? json)
    {
        if (json is null || json.Length > MaximoMensaje) return new(null, null, Codigos.DatosInvalidos);
        try
        {
            using var doc = JsonDocument.Parse(json, new JsonDocumentOptions { MaxDepth = 16 });
            var raiz = doc.RootElement;
            if (raiz.ValueKind != JsonValueKind.Object) return new(null, null, Codigos.DatosInvalidos);
            if (!raiz.TryGetProperty("id", out var id) || id.ValueKind != JsonValueKind.Number || !id.TryGetInt64(out var n) || n < 0)
                return new(null, null, Codigos.DatosInvalidos);
            if (!raiz.TryGetProperty("accion", out var a) || a.ValueKind != JsonValueKind.String || a.GetString() is not { } accion
                || !Acciones.Contains(accion)) return new(null, n, Codigos.AccionInvalida);
            var datos = raiz.TryGetProperty("datos", out var d) ? d.Clone() : default;
            return new(new Peticion(n, accion, datos), n, null);
        }
        catch (JsonException) { return new(null, null, Codigos.DatosInvalidos); }
    }

    // ---- campos sueltos ----

    public static bool EsId(string? s) => s is not null && Id().IsMatch(s);

    public static bool TryId(JsonElement d, string campo, out string valor)
    {
        valor = "";
        if (!TryTexto(d, campo, out var t) || !EsId(t)) return false;
        valor = t;
        return true;
    }

    /// <summary>Nombre de usuario: 1 a 40 caracteres, sin controles. Se recorta; el contenido (comillas, &lt;script&gt;) es dato y se guarda tal cual.</summary>
    public static bool TryNombre(JsonElement d, string campo, out string valor)
    {
        valor = "";
        if (!TryTexto(d, campo, out var t)) return false;
        t = t.Trim();
        if (t.Length is < 1 or > 40 || t.Any(char.IsControl)) return false;
        valor = t;
        return true;
    }

    public static bool TryTexto(JsonElement d, string campo, out string valor)
    {
        valor = "";
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty(campo, out var v) || v.ValueKind != JsonValueKind.String) return false;
        var s = v.GetString();
        if (s is null || s.Length > 200) return false;
        valor = s;
        return true;
    }

    public static bool TryBool(JsonElement d, string campo, out bool valor)
    {
        valor = false;
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty(campo, out var v) || v.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
        valor = v.GetBoolean();
        return true;
    }

    /// <summary>minutos: entero 0..1439 o null (apagar la simulación). El campo tiene que existir.</summary>
    public static bool TryMinutos(JsonElement d, out int? minutos)
    {
        minutos = null;
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("minutos", out var v)) return false;
        if (v.ValueKind == JsonValueKind.Null) return true;
        if (v.ValueKind != JsonValueKind.Number || !v.TryGetInt32(out var m) || m is < 0 or > 1439) return false;
        minutos = m;
        return true;
    }

    // ---- config parcial (fondo.config) ----

    public static bool TryConfigParcial(JsonElement d, out ParcialConfig parcial)
    {
        parcial = new(null, null, null, null, null, null, null);
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("config", out var c) || c.ValueKind != JsonValueKind.Object) return false;
        int? semilla = null;
        IReadOnlyList<string>? paleta = null;
        Dictionary<string, double>? valores = null;
        bool? puntero = null, clic = null, hora = null, sonido = null;
        foreach (var p in c.EnumerateObject())
        {
            switch (p.Name)
            {
                case "semilla":
                    if (p.Value.ValueKind != JsonValueKind.Number || !p.Value.TryGetInt32(out var s) || s < 0) return false;
                    semilla = s;
                    break;
                case "paleta":
                    if (p.Value.ValueKind != JsonValueKind.Array || p.Value.GetArrayLength() != 5) return false;
                    var colores = new List<string>(5);
                    foreach (var e in p.Value.EnumerateArray())
                    {
                        if (e.ValueKind != JsonValueKind.String || e.GetString() is not { } hex || !Hex().IsMatch(hex)) return false;
                        colores.Add(hex.ToLowerInvariant());
                    }
                    paleta = colores;
                    break;
                case "valores":
                    if (p.Value.ValueKind != JsonValueKind.Object) return false;
                    valores = new();
                    foreach (var kv in p.Value.EnumerateObject())
                    {
                        if (valores.Count >= 32 || !Clave().IsMatch(kv.Name) || kv.Value.ValueKind != JsonValueKind.Number
                            || !kv.Value.TryGetDouble(out var x) || !double.IsFinite(x) || Math.Abs(x) > 1e6) return false;
                        valores[kv.Name] = x;
                    }
                    break;
                case "reacciones":
                    if (p.Value.ValueKind != JsonValueKind.Object) return false;
                    foreach (var kv in p.Value.EnumerateObject())
                    {
                        if (kv.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
                        var b = kv.Value.GetBoolean();
                        switch (kv.Name)
                        {
                            case "puntero": puntero = b; break;
                            case "clic": clic = b; break;
                            case "hora": hora = b; break;
                            case "sonido": sonido = b; break;
                        }
                    }
                    break;
            }
        }
        parcial = new(semilla, paleta, valores, puntero, clic, hora, sonido);
        return true;
    }

    /// <summary>Mezcla el parcial sobre la config actual (los valores se suman a los que ya había).</summary>
    public static ConfigFondo Aplicar(ConfigFondo actual, ParcialConfig p)
    {
        var valores = new Dictionary<string, double>(actual.Valores);
        if (p.Valores is not null) foreach (var (k, v) in p.Valores) valores[k] = v;
        var r = actual.Reacciones;
        return new ConfigFondo(p.Semilla ?? actual.Semilla, p.Paleta ?? actual.Paleta, valores,
            new Reacciones(p.Puntero ?? r.Puntero, p.Clic ?? r.Clic, p.Hora ?? r.Hora, p.Sonido ?? r.Sonido));
    }

    // ---- general, rotación, rectángulo ----

    public static bool TryGeneral(JsonElement d, General actual, out General general)
    {
        general = actual;
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("general", out var g) || g.ValueKind != JsonValueKind.Object) return false;
        var fps = actual.FpsMax; var calidad = actual.Calidad; var ahorro = actual.Ahorro; var bateria = actual.AhorroConBateria; var idioma = actual.Idioma;
        foreach (var p in g.EnumerateObject())
        {
            switch (p.Name)
            {
                case "fpsMax":
                    if (p.Value.ValueKind != JsonValueKind.Number || !p.Value.TryGetInt32(out fps)) return false;
                    break;
                case "calidad":
                    if (p.Value.ValueKind != JsonValueKind.Number || !p.Value.TryGetDouble(out calidad) || !double.IsFinite(calidad)) return false;
                    break;
                case "ahorro":
                    if (p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
                    ahorro = p.Value.GetBoolean();
                    break;
                case "ahorroConBateria":
                    if (p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
                    bateria = p.Value.GetBoolean();
                    break;
                case "idioma":
                    if (p.Value.ValueKind == JsonValueKind.Null) idioma = null;
                    else if (p.Value.ValueKind == JsonValueKind.String && p.Value.GetString() is "es" or "en") idioma = p.Value.GetString();
                    else return false;
                    break;
            }
        }
        general = new General(fps, calidad, ahorro, bateria, idioma);
        return true;
    }

    public static bool TryRotacion(JsonElement d, out Rotacion rotacion)
    {
        rotacion = new Rotacion(false, [], 15);
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("rotacion", out var r) || r.ValueKind != JsonValueKind.Object) return false;
        if (!TryBool(r, "activa", out var activa)) return false;
        if (!r.TryGetProperty("minutos", out var m) || m.ValueKind != JsonValueKind.Number || !m.TryGetInt32(out var minutos)) return false;
        if (!r.TryGetProperty("fondos", out var f) || f.ValueKind != JsonValueKind.Array || f.GetArrayLength() > 20) return false;
        var fondos = new List<string>();
        foreach (var e in f.EnumerateArray())
        {
            if (e.ValueKind != JsonValueKind.String || e.GetString() is not { } id || !EsId(id) || fondos.Contains(id)) return false;
            fondos.Add(id);
        }
        rotacion = new Rotacion(activa, fondos, minutos);
        return true;
    }

    /// <summary>Rectángulo en px CSS de la interfaz: enteros no negativos, con tope.</summary>
    public static bool TryRect(JsonElement d, out Rect rect)
    {
        rect = default;
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("rect", out var r) || r.ValueKind != JsonValueKind.Object) return false;
        if (!Entero(r, "x", 0, 20000, out var x) || !Entero(r, "y", 0, 20000, out var y)
            || !Entero(r, "w", 1, 8192, out var w) || !Entero(r, "h", 1, 8192, out var h)) return false;
        rect = new Rect(x, y, w, h);
        return true;
    }

    /// <summary>vista: {ancho, alto} enteros 200..10000 (obligatorio).</summary>
    public static bool TryVista(JsonElement d, out Vista vista)
    {
        vista = default;
        if (d.ValueKind != JsonValueKind.Object || !d.TryGetProperty("vista", out var v) || v.ValueKind != JsonValueKind.Object) return false;
        if (!Entero(v, "ancho", 200, 10000, out var ancho) || !Entero(v, "alto", 200, 10000, out var alto)) return false;
        vista = new Vista(ancho, alto);
        return true;
    }

    private static bool Entero(JsonElement o, string campo, int min, int max, out int valor)
    {
        valor = 0;
        if (!o.TryGetProperty(campo, out var v) || v.ValueKind != JsonValueKind.Number) return false;
        if (!v.TryGetDouble(out var x) || !double.IsFinite(x) || x < min || x > max) return false;
        valor = (int)Math.Round(x);
        return true;
    }
}
