using System.Runtime.InteropServices;
using System.Text;
using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>Un monitor con lo que hace falta para leerlo. <c>Dispositivo</c> es "\\.\DISPLAYn": no sale del módulo.</summary>
internal sealed record MonitorNativo(InfoMonitor Info, nint Handle, string Dispositivo);

internal static class Monitores
{
    /// <summary>Los monitores, numerados de izquierda a derecha, en píxeles físicos (el proceso es PerMonitorV2).</summary>
    public static List<MonitorNativo> Listar()
    {
        var crudos = new List<(nint h, MONITORINFOEX info)>();
        Win32.EnumDisplayMonitors(0, 0, (nint h, nint _, ref RECT _, nint _) =>
        {
            var info = new MONITORINFOEX { cbSize = Marshal.SizeOf<MONITORINFOEX>() };
            if (Win32.GetMonitorInfoW(h, ref info)) crudos.Add((h, info));
            return true;
        }, 0);

        var orden = crudos
            .Select(c => (c.h, c.info, lim: Limites(c.info.rcMonitor)))
            .OrderBy(c => c.lim.X).ThenBy(c => c.lim.Y).ToList();
        var res = new List<MonitorNativo>(orden.Count);
        var usados = new HashSet<string>(StringComparer.Ordinal);
        for (int i = 0; i < orden.Count; i++)
        {
            var (h, info, lim) = orden[i];
            var id = IdMonitor.Calcular(IdDispositivo(info.szDevice), info.szDevice);
            if (!usados.Add(id)) id = IdMonitor.Calcular(null, info.szDevice + "#" + i);
            var principal = (info.dwFlags & Win32.MONITORINFOF_PRIMARY) != 0;
            res.Add(new MonitorNativo(new InfoMonitor(id, i + 1, lim, Escala(h), principal), h, info.szDevice));
        }
        return res;
    }

    /// <summary>Firma barata de la configuración (dispositivos, límites y DPI) para notar cambios sin rehacer todo.</summary>
    public static string Firma()
    {
        var sb = new StringBuilder();
        Win32.EnumDisplayMonitors(0, 0, (nint h, nint _, ref RECT r, nint _) =>
        {
            var info = new MONITORINFOEX { cbSize = Marshal.SizeOf<MONITORINFOEX>() };
            Win32.GetMonitorInfoW(h, ref info);
            sb.Append(info.szDevice).Append(':').Append(r.Left).Append(',').Append(r.Top).Append(',')
              .Append(r.Right).Append(',').Append(r.Bottom).Append('@').Append(Escala(h)).Append(';');
            return true;
        }, 0);
        return sb.ToString();
    }

    public static Rect Limites(RECT r) => Geometria.DesdeBordes(r.Left, r.Top, r.Right, r.Bottom);

    static double Escala(nint monitor) =>
        Win32.GetDpiForMonitor(monitor, 0, out var dpi, out _) == 0 && dpi > 0 ? dpi / 96.0 : 1.0;

    /// <summary>La ruta de interfaz del monitor (estable entre reinicios), o null.</summary>
    static string? IdDispositivo(string dispositivo)
    {
        var d = new DISPLAY_DEVICE { cb = Marshal.SizeOf<DISPLAY_DEVICE>() };
        return Win32.EnumDisplayDevicesW(dispositivo, 0, ref d, Win32.EDD_GET_DEVICE_INTERFACE_NAME) && !string.IsNullOrEmpty(d.DeviceID)
            ? d.DeviceID : null;
    }
}
