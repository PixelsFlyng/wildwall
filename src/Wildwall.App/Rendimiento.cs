using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>C20: topes de fps y calidad según el modo ahorro y la batería.</summary>
public static class Rendimiento
{
    /// <summary>¿Está en modo ahorro? (el que el usuario pidió, o el de la batería o de Windows si lo dejó prendido).</summary>
    public static bool EnAhorro(General general, bool enAhorroSistema) =>
        general.Ahorro || (general.AhorroConBateria && enAhorroSistema);

    public static (int FpsMax, double Calidad) Calcular(General general, bool enAhorroSistema)
    {
        var fps = Math.Clamp(general.FpsMax, 10, 30);
        var calidad = Math.Clamp(general.Calidad, 0.5, 1.0);
        if (EnAhorro(general, enAhorroSistema))
            return (Math.Min(20, fps), Math.Min(0.75, calidad));
        return (fps, calidad);
    }
}
