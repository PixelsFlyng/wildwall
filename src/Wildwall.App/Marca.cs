using System.Reflection;
using System.Drawing;

namespace Wildwall.App;

/// <summary>El ícono de la app (embebido en el exe).</summary>
public static class Marca
{
    public static Icon Icono(int lado)
    {
        using var flujo = Assembly.GetExecutingAssembly().GetManifestResourceStream("wildwall.ico")
            ?? throw new InvalidOperationException("Falta el ícono embebido.");
        return new Icon(flujo, new Size(lado, lado));
    }
}
