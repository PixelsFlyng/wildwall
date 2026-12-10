using System.Globalization;
using Timer = System.Windows.Forms.Timer;

namespace Wildwall.App;

/// <summary>Lo que viaja en el evento "rendimiento" de la interfaz.</summary>
public sealed record DatosRendimiento(int? Fps, bool EnAhorro, bool Pausado);

/// <summary>
/// Mide los fps reales de las vistas mientras la ventana de ajustes está abierta: cada 2 s lee de cada vista no pausada un
/// número que el SDK escribe en el DOM, y avisa solo si algo cambió. Lo que vuelve de la página es dato: se valida y, si no cierra, se ignora.
/// </summary>
public sealed class MedidorFps : IDisposable
{
    /// <summary>Script fijo: nada que venga de afuera se arma dentro de él.</summary>
    public const string Script = "document.documentElement.dataset.fps ?? \"\"";
    public const int TopeMs = 500;

    private readonly Orquestador _o;
    private readonly Timer _reloj = new() { Interval = 2000 };
    private DatosRendimiento? _enviado;
    private bool _midiendo, _liberado;

    public int? Fps { get; private set; }
    public event Action<DatosRendimiento>? Cambio;

    public MedidorFps(Orquestador o)
    {
        _o = o;
        _reloj.Tick += async (_, _) => await MedirAsync();
    }

    public void Iniciar()
    {
        if (_reloj.Enabled || _liberado) return;
        _enviado = null;
        _reloj.Start();
        _ = MedirAsync();
    }

    public void Detener() => _reloj.Stop();

    private async Task MedirAsync()
    {
        if (_midiendo || _liberado) return;
        _midiendo = true;
        try
        {
            var lecturas = new List<int?>();
            foreach (var v in _o.Vistas.ToList()) lecturas.Add(await v.LeerFpsAsync());
            if (_liberado || !_reloj.Enabled) return;
            Fps = Minimo(lecturas);
            var datos = _o.DatosDeRendimiento(Fps);
            if (datos == _enviado) return;
            _enviado = datos;
            Cambio?.Invoke(datos);
        }
        finally { _midiendo = false; }
    }

    /// <summary>El resultado de ExecuteScriptAsync (un texto JSON, con comillas): hasta 8 caracteres y un entero 0..240; si no, null.</summary>
    public static int? Parsear(string? resultado)
    {
        if (resultado is null || resultado.Length > 8) return null;
        var t = resultado.Length >= 2 && resultado[0] == '"' && resultado[^1] == '"' ? resultado[1..^1] : resultado;
        if (t.Length is < 1 or > 3 || !t.All(char.IsAsciiDigit)) return null;
        var n = int.Parse(t, NumberStyles.None, CultureInfo.InvariantCulture);
        return n <= 240 ? n : null;
    }

    /// <summary>El menor de los válidos, o null si no hay ninguno.</summary>
    public static int? Minimo(IEnumerable<int?> lecturas)
    {
        int? menor = null;
        foreach (var l in lecturas)
            if (l is { } n && (menor is null || n < menor)) menor = n;
        return menor;
    }

    public void Dispose()
    {
        _liberado = true;
        _reloj.Dispose();
    }
}
