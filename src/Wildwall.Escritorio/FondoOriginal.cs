using System.Text.Json;
using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>
/// El fondo de Windows de antes (C5). Wildwall no lo cambia: lo anota con una copia de cada imagen por si hace falta,
/// y al salir, en el modo clásico, vuelve a aplicar la misma imagen a cada monitor para borrar lo que quedó dibujado.
/// </summary>
internal static class FondoOriginal
{
    const long TopeCopia = 50L * 1024 * 1024;
    const string Archivo = "fondo-original.json";
    static readonly string[] Extensiones = [".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tif", ".tiff", ".webp", ".jxr", ".heic", ".avif"];

    sealed record MonitorFondo(string Id, int Indice, string Ruta, string? Copia);
    sealed record Anotado(int V, int Posicion, uint ColorFondo, bool Presentacion, IReadOnlyList<MonitorFondo> Monitores);

    /// <summary>Anota lo que muestra Windows. Las copias de imágenes van en un hilo aparte (pueden pesar). Hilo STA.</summary>
    public static void Guardar(string carpeta, IRegistro registro)
    {
        var fondo = (IDesktopWallpaper)ClasesCom.Crear(ClasesCom.DesktopWallpaper);
        Anotado datos;
        try
        {
            var monitores = new List<MonitorFondo>();
            var cantidad = fondo.GetMonitorDevicePathCount();
            for (uint i = 0; i < cantidad && i < 16; i++)
            {
                var rutaDispositivo = fondo.GetMonitorDevicePathAt(i);
                var ruta = LeerRuta(fondo, rutaDispositivo);
                var copia = CopiaPermitida(ruta) ? $"monitor-{i + 1}{Path.GetExtension(ruta).ToLowerInvariant()}" : null;
                monitores.Add(new MonitorFondo(IdMonitor.Calcular(rutaDispositivo, rutaDispositivo), (int)i, ruta, copia));
            }
            datos = new Anotado(1, fondo.GetPosition(), fondo.GetBackgroundColor(),
                (fondo.GetStatus() & ClasesCom.DSS_SLIDESHOW) != 0, monitores);
        }
        finally { ClasesCom.Soltar(fondo); }

        Directory.CreateDirectory(carpeta);
        EscribirAtomico(Path.Combine(carpeta, Archivo), JsonSerializer.SerializeToUtf8Bytes(datos, Opciones));
        _ = Task.Run(() =>
        {
            foreach (var m in datos.Monitores)
            {
                if (m.Copia == null) continue;
                try { Copiar(m.Ruta, Path.Combine(carpeta, m.Copia)); }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException)
                { registro.Error($"No se pudo copiar el fondo original del monitor {m.Indice + 1} ({e.GetType().Name})."); }
            }
        });
    }

    /// <summary>Vuelve a aplicar a cada monitor la imagen que ya tiene (no la cambia). No toca una presentación.</summary>
    public static void Reaplicar()
    {
        var fondo = (IDesktopWallpaper)ClasesCom.Crear(ClasesCom.DesktopWallpaper);
        try
        {
            if ((fondo.GetStatus() & ClasesCom.DSS_SLIDESHOW) != 0) return;
            var cantidad = fondo.GetMonitorDevicePathCount();
            bool alguna = false;
            for (uint i = 0; i < cantidad && i < 16; i++)
            {
                var monitor = fondo.GetMonitorDevicePathAt(i);
                var ruta = LeerRuta(fondo, monitor);
                if (string.IsNullOrEmpty(ruta) || !File.Exists(ruta)) continue;
                fondo.SetWallpaper(monitor, ruta);
                alguna = true;
            }
            if (!alguna) fondo.SetBackgroundColor(fondo.GetBackgroundColor());   // color liso: lo repinta
        }
        finally { ClasesCom.Soltar(fondo); }
    }

    static readonly JsonSerializerOptions Opciones = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true };

    /// <summary>La imagen de un monitor; vacía si es un monitor desconectado o no tiene.</summary>
    static string LeerRuta(IDesktopWallpaper fondo, string monitor)
    {
        try { return fondo.GetWallpaper(monitor) ?? ""; }
        catch (System.Runtime.InteropServices.COMException) { return ""; }
    }

    static bool CopiaPermitida(string ruta)
    {
        if (string.IsNullOrEmpty(ruta) || !Path.IsPathFullyQualified(ruta)) return false;
        if (!Extensiones.Contains(Path.GetExtension(ruta).ToLowerInvariant())) return false;
        var info = new FileInfo(ruta);
        return info.Exists && info.Length <= TopeCopia;
    }

    /// <summary>Copia a temporal y renombra; si la copia ya está igual (largo y fecha), no la repite.</summary>
    static void Copiar(string origen, string destino)
    {
        if (string.Equals(Path.GetFullPath(origen), Path.GetFullPath(destino), StringComparison.OrdinalIgnoreCase)) return;
        var o = new FileInfo(origen);
        var d = new FileInfo(destino);
        if (d.Exists && d.Length == o.Length && d.LastWriteTimeUtc == o.LastWriteTimeUtc) return;
        var temporal = destino + ".tmp";
        File.Copy(origen, temporal, overwrite: true);
        File.Move(temporal, destino, overwrite: true);
    }

    static void EscribirAtomico(string ruta, byte[] datos)
    {
        var temporal = ruta + ".tmp";
        File.WriteAllBytes(temporal, datos);
        File.Move(temporal, ruta, overwrite: true);
    }
}
