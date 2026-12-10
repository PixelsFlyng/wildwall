using System.Text;
using System.Text.Json;

namespace Wildwall.App;

public enum TipoMensaje { Descartado, Hola, Listo, Error }

public readonly record struct MensajeFondo(TipoMensaje Tipo, string? Texto = null);

/// <summary>S3: lo único que un fondo puede decirle al host. Uno por vista. Pura: el reloj entra por parámetro.</summary>
public sealed class ValidadorMensajes
{
    public const string OrigenFondos = "https://fondos.wildwall.example/";
    public const int MaximoLargo = 4096;
    private const int FichasPorSegundo = 20;
    private const int DescartadosParaAviso = 1000;
    private const long VentanaAvisoMs = 10_000;

    private readonly Func<long> _ahoraMs;
    private readonly Action<string>? _registro;
    private double _fichas = FichasPorSegundo;
    private long _ultimo;
    private long _inicioVentana;
    private int _descartados;
    private bool _avisado;

    public ValidadorMensajes(Func<long> ahoraMs, Action<string>? registro = null)
    {
        _ahoraMs = ahoraMs;
        _registro = registro;
        _ultimo = _inicioVentana = ahoraMs();
    }

    public MensajeFondo Validar(string? origen, string? json)
    {
        var ahora = _ahoraMs();
        _fichas = Math.Min(FichasPorSegundo, _fichas + (ahora - _ultimo) * FichasPorSegundo / 1000.0);
        _ultimo = ahora;
        if (ahora - _inicioVentana > VentanaAvisoMs) { _inicioVentana = ahora; _descartados = 0; _avisado = false; }

        if (_fichas < 1) return Descartar();
        _fichas -= 1;

        if (origen is null || !origen.StartsWith(OrigenFondos, StringComparison.Ordinal)) return Descartar();
        if (json is null || json.Length > MaximoLargo) return Descartar();
        try
        {
            using var doc = JsonDocument.Parse(json, new JsonDocumentOptions { MaxDepth = 8 });
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return Descartar();
            if (!doc.RootElement.TryGetProperty("tipo", out var tipo) || tipo.ValueKind != JsonValueKind.String) return Descartar();
            switch (tipo.GetString())
            {
                case "hola": return new(TipoMensaje.Hola);
                case "listo": return new(TipoMensaje.Listo);
                case "error":
                    var texto = doc.RootElement.TryGetProperty("texto", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : "";
                    return new(TipoMensaje.Error, Limpiar(texto ?? ""));
                default: return Descartar();
            }
        }
        catch (JsonException) { return Descartar(); }
    }

    /// <summary>Sin caracteres de control y de hasta 200 caracteres.</summary>
    public static string Limpiar(string texto)
    {
        var sb = new StringBuilder(Math.Min(texto.Length, 200));
        foreach (var c in texto)
        {
            if (sb.Length >= 200) break;
            if (!char.IsControl(c)) sb.Append(c);
        }
        return sb.ToString();
    }

    private MensajeFondo Descartar()
    {
        if (++_descartados > DescartadosParaAviso && !_avisado)
        {
            _avisado = true;
            _registro?.Invoke("Un fondo mandó demasiados mensajes inválidos; se descartan.");
        }
        return new(TipoMensaje.Descartado);
    }
}
