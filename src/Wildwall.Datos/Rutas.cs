using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Carpetas de la app y de los datos del usuario (F1).</summary>
public sealed class Rutas : IRutas
{
    public string Datos { get; }
    public string Fondos { get; }
    public string Temporal { get; }
    public string Original { get; }
    public string WebView { get; }
    public string Registro { get; }
    public string App { get; }
    public string Web { get; }
    public string Assets { get; }

    public Rutas(string datos, string app)
    {
        Datos = Path.GetFullPath(datos);
        App = Path.GetFullPath(app);
        Fondos = Path.Combine(Datos, "fondos");
        Temporal = Path.Combine(Datos, "tmp");
        Original = Path.Combine(Datos, "original");
        WebView = Path.Combine(Datos, "webview");
        Registro = Path.Combine(Datos, "registro");
        Web = Path.Combine(App, "web");
        Assets = Path.Combine(App, "assets");
        foreach (var c in new[] { Datos, Fondos, Temporal, Original, WebView, Registro })
            Directory.CreateDirectory(c);
    }

    /// <summary>Base en %LOCALAPPDATA%\Wildwall o, solo para pruebas, la carpeta absoluta y local de WILDWALL_DATOS.</summary>
    public static Rutas Crear()
    {
        var env = Environment.GetEnvironmentVariable("WILDWALL_DATOS");
        var datos = EsCarpetaLocalValida(env)
            ? env!
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Wildwall");
        return new Rutas(datos, AppContext.BaseDirectory);
    }

    internal static bool EsCarpetaLocalValida(string? v)
    {
        if (string.IsNullOrWhiteSpace(v) || !Path.IsPathFullyQualified(v) || v.StartsWith(@"\\", StringComparison.Ordinal)) return false;
        if (v.Split('\\', '/').Any(s => s == "..")) return false;
        try { return new DriveInfo(Path.GetPathRoot(v)!).DriveType != DriveType.Network; }
        catch (ArgumentException) { return false; }
    }
}
