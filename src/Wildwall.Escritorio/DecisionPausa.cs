using Wildwall.Contratos;

namespace Wildwall.Escritorio;

/// <summary>Qué monitores se pausan (C3). Pura.</summary>
internal static class DecisionPausa
{
    /// <param name="monitores">Límites de cada monitor en la pantalla virtual.</param>
    /// <param name="cubrientes">Ventanas visibles, no ocultas ni minimizadas, maximizadas o candidatas a pantalla completa.</param>
    /// <param name="sesionBloqueada">Sesión bloqueada o desconectada de la consola.</param>
    /// <param name="pantallaApagada">GUID_CONSOLE_DISPLAY_STATE = apagada.</param>
    /// <param name="pantallaCompletaDelSistema">SHQueryUserNotificationState dio D3D a pantalla completa o modo presentación.</param>
    public static bool[] Decidir(IReadOnlyList<Rect> monitores, IReadOnlyList<Cubriente> cubrientes,
        bool sesionBloqueada, bool pantallaApagada, bool pantallaCompletaDelSistema)
    {
        var res = new bool[monitores.Count];
        if (sesionBloqueada || pantallaApagada || pantallaCompletaDelSistema)
        {
            Array.Fill(res, true);
            return res;
        }
        foreach (var c in cubrientes)
        {
            if (c.Maximizada)
            {
                int i = Geometria.MonitorMayor(c.Marco, monitores);
                if (i >= 0) res[i] = true;
                continue;
            }
            for (int i = 0; i < monitores.Count; i++)
                if (Geometria.Cubre(c.Marco, monitores[i])) res[i] = true;
        }
        return res;
    }
}
