using Wildwall.Contratos;

namespace Wildwall.Escritorio;

internal enum TipoVentana { Ignorar, Ventana, Maximizada, SinMarco }

/// <summary>Una ventana tapa el escritorio: si está maximizada pausa su monitor; si no, lo pausa cuando lo cubre entero.</summary>
internal readonly record struct Cubriente(Rect Marco, bool Maximizada);

/// <summary>Lo que el filtro pregunta de una ventana. La implementación real lo lee recién cuando se lo piden.</summary>
internal interface IDatosVentana
{
    bool Visible { get; }
    bool Minimizada { get; }
    bool EsLienzo { get; }
    uint Estilo { get; }
    uint EstiloEx { get; }
    bool ClaseExcluida { get; }
    bool Oculta { get; }
    Rect Marco { get; }
    bool Maximizada { get; }
}

/// <summary>Decide qué ventanas cuentan. Pregunta lo barato primero; el título no se lee nunca.</summary>
internal static class FiltroVentanas
{
    public const uint WS_CAPTION = 0x00C00000, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000, WS_EX_LAYERED = 0x80000, WS_EX_TRANSPARENT = 0x20;
    public const int Minimo = 50;
    public static readonly string[] ClasesExcluidas = ["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"];

    public static bool EsHerramienta(uint ex) => (ex & WS_EX_TOOLWINDOW) != 0 && (ex & WS_EX_APPWINDOW) == 0;
    public static bool EsFantasma(uint ex) => (ex & (WS_EX_LAYERED | WS_EX_TRANSPARENT)) == (WS_EX_LAYERED | WS_EX_TRANSPARENT);
    public static bool TieneMarco(uint estilo, uint ex) => (estilo & WS_CAPTION) == WS_CAPTION || (ex & WS_EX_APPWINDOW) != 0;

    /// <summary>
    /// Ventana: no maximizada, con barra o de la barra de tareas, va al fondo como borde.
    /// SinMarco: sin barra (juegos, video a pantalla completa); no va al fondo, solo cuenta para la pausa.
    /// </summary>
    public static TipoVentana Clasificar<T>(ref T d) where T : struct, IDatosVentana
    {
        if (!d.Visible || d.Minimizada || d.EsLienzo) return TipoVentana.Ignorar;
        var ex = d.EstiloEx;
        if (EsHerramienta(ex) || EsFantasma(ex)) return TipoVentana.Ignorar;
        bool marco = TieneMarco(d.Estilo, ex);
        if (d.ClaseExcluida || d.Oculta) return TipoVentana.Ignorar;
        var r = d.Marco;
        if (r.W < Minimo || r.H < Minimo) return TipoVentana.Ignorar;
        if (d.Maximizada) return TipoVentana.Maximizada;
        return marco ? TipoVentana.Ventana : TipoVentana.SinMarco;
    }
}
