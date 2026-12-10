using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

internal static class Energia
{
    /// <summary>Con batería (sin enchufe) o con el ahorro de energía de Windows prendido (C20).</summary>
    public static bool EnAhorro() =>
        Win32.GetSystemPowerStatus(out var e) && Decidir(e.ACLineStatus, e.SystemStatusFlag);

    /// <param name="corriente">ACLineStatus: 0 batería, 1 enchufada, 255 desconocido.</param>
    /// <param name="ahorro">SystemStatusFlag: 1 si el ahorro de batería está prendido.</param>
    public static bool Decidir(byte corriente, byte ahorro) => corriente == 0 || ahorro == 1;
}
