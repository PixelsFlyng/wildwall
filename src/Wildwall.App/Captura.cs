using System.Drawing;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>Cuentas de la captura de miniaturas y del tamaño de la ventana de ajustes. Puras.</summary>
public static class Captura
{
    /// <summary>Píxeles de la captura por cada px CSS: ancho de la captura / innerWidth de la interfaz (así sale bien a 100, 125 y 150 %).</summary>
    public static double Escala(int anchoCaptura, int vistaAncho) => anchoCaptura / (double)Math.Max(1, vistaAncho);

    /// <summary>El rectángulo (px CSS) llevado a píxeles de la captura y recortado a ella.</summary>
    public static Rectangle Origen(Rect rect, double escala, int anchoCaptura, int altoCaptura) =>
        Rectangle.Intersect(
            new Rectangle((int)Math.Round(rect.X * escala), (int)Math.Round(rect.Y * escala), (int)Math.Round(rect.W * escala), (int)Math.Round(rect.H * escala)),
            new Rectangle(0, 0, anchoCaptura, altoCaptura));
}

/// <summary>Medidas de la ventana de ajustes en px CSS (DISENO: mínimo 820×560, inicial 1100×720).</summary>
public static class TamanoVentana
{
    public const int MinAncho = 820, MinAlto = 560, InicialAncho = 1100, InicialAlto = 720;

    public static Size Px(int ancho, int alto, int dpi) =>
        new((int)Math.Round(ancho * dpi / 96.0), (int)Math.Round(alto * dpi / 96.0));

    public static Size MinimoCliente(int dpi) => Px(MinAncho, MinAlto, dpi);

    /// <summary>Tamaño inicial del área cliente: 1100×720 px CSS, sin pasar del 90 % del área de trabajo y sin bajar del mínimo.</summary>
    public static Size InicialCliente(int dpi, Rectangle areaTrabajo)
    {
        var deseado = Px(InicialAncho, InicialAlto, dpi);
        var minimo = MinimoCliente(dpi);
        return new Size(
            Math.Max(minimo.Width, Math.Min(deseado.Width, (int)(areaTrabajo.Width * 0.9))),
            Math.Max(minimo.Height, Math.Min(deseado.Height, (int)(areaTrabajo.Height * 0.9))));
    }
}
