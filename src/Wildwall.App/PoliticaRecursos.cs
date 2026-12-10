using System.Text.RegularExpressions;

namespace Wildwall.App;

/// <summary>Qué raíces de https://fondos.wildwall.example/ puede pedir una vista. La de ajustes (EsAjustes) puede pedir cualquier fondo que exista.</summary>
public sealed record PerfilVista(bool EsAjustes, IReadOnlySet<string> Raices);

/// <summary>Resultado: Estado 200 con Archivo, Mime y Csp, o el código de rechazo (sin cuerpo).</summary>
public sealed record DecisionRecurso(int Estado, string? Archivo = null, string? Mime = null, string? Csp = null)
{
    public bool Ok => Estado == 200;
}

/// <summary>Servidor de recursos (F1, S2): decide, sin tocar WebView2, qué archivo sirve cada URL. Pura y testeada.</summary>
public sealed partial class PoliticaRecursos
{
    public const string HostUi = "ui.wildwall.example";
    public const string HostFondos = "fondos.wildwall.example";

    public const string CspFondos = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors https://ui.wildwall.example";
    public const string CspUi = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://fondos.wildwall.example data: blob:; font-src 'self'; connect-src 'self'; frame-src https://fondos.wildwall.example; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    private static readonly Dictionary<string, string> _tipos = new(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8",
        [".js"] = "text/javascript; charset=utf-8",
        [".css"] = "text/css; charset=utf-8",
        [".json"] = "application/json; charset=utf-8",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".svg"] = "image/svg+xml",
        [".woff2"] = "font/woff2",
        [".md"] = "text/plain; charset=utf-8",
        [".txt"] = "text/plain; charset=utf-8",
    };

    [GeneratedRegex("^[a-z0-9-]{1,40}$")]
    private static partial Regex IdValido();

    private readonly string _web;
    private readonly string _assets;
    private readonly Func<string, string, string?> _rutaFondo;
    private readonly Func<string, bool> _existeFondo;

    /// <param name="rutaFondo">IBiblioteca.RutaArchivo (id, relativa → ruta canónica o null).</param>
    /// <param name="existeFondo">¿hay un fondo con ese id?</param>
    public PoliticaRecursos(string web, string assets, Func<string, string, string?> rutaFondo, Func<string, bool> existeFondo)
    {
        _web = Path.GetFullPath(web);
        _assets = Path.GetFullPath(assets);
        _rutaFondo = rutaFondo;
        _existeFondo = existeFondo;
    }

    /// <summary>Content-Type de una extensión permitida, o null.</summary>
    public static string? TipoDe(string extension) => _tipos.GetValueOrDefault(extension);

    public DecisionRecurso Decidir(string metodo, string url, bool conServiceWorker, PerfilVista perfil)
    {
        if (!string.Equals(metodo, "GET", StringComparison.OrdinalIgnoreCase)) return new(405);
        if (conServiceWorker) return new(403);
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort
            || !string.IsNullOrEmpty(uri.UserInfo)) return new(403);
        var esUi = uri.Host == HostUi;
        if (!esUi && uri.Host != HostFondos) return new(403);
        // Una vista de fondo nunca pide la interfaz.
        if (esUi && !perfil.EsAjustes) return new(403);

        var segmentos = SegmentosSeguros(url, esUi);
        if (segmentos is null) return new(404);

        var archivo = esUi ? ResolverUi(segmentos) : ResolverFondos(segmentos, perfil);
        if (archivo is null) return new(404);

        var tipo = TipoDe(Path.GetExtension(archivo));
        if (tipo is null || !File.Exists(archivo) || TieneReanalisis(archivo, segmentos.Length)) return new(404);
        return new(200, archivo, tipo, esUi ? CspUi : CspFondos);
    }

    /// <summary>La ruta cruda de la URL (sin query ni hash), decodificada una sola vez y sin nada raro.</summary>
    private static string[]? SegmentosSeguros(string url, bool esUi)
    {
        var inicio = url.IndexOf("://", StringComparison.Ordinal) + 3;
        var barra = url.IndexOf('/', inicio);
        if (barra < 0) return esUi ? ["index.html"] : null;
        var fin = url.IndexOfAny(['?', '#'], barra);
        var cruda = fin < 0 ? url[barra..] : url[barra..fin];
        string ruta;
        try { ruta = Uri.UnescapeDataString(cruda); } catch (UriFormatException) { return null; }
        if (ruta.Contains('\\') || ruta.Contains('%') || ruta.Contains(':') || ruta.Contains("..", StringComparison.Ordinal)) return null;
        foreach (var c in ruta) if (char.IsControl(c)) return null;
        if (ruta == "/") return esUi ? ["index.html"] : null;
        var partes = ruta[1..].Split('/');
        foreach (var p in partes)
            if (p.Length == 0 || p.Length > 80 || p == "." || p.EndsWith('.') || p.EndsWith(' ')) return null;
        return partes;
    }

    private string? ResolverUi(string[] s)
    {
        if (s[0] == "comun") return Dentro(_web + "/comun", s[1..]);
        if (s[0] == "assets") return Dentro(_assets, s[1..]);
        return Dentro(_web + "/ui", s);
    }

    private string? ResolverFondos(string[] s, PerfilVista perfil)
    {
        var raiz = s[0];
        if (raiz == "comun") return Dentro(_web + "/comun", s[1..]);
        if (raiz is "_sdk" or "_capas")
            return perfil.EsAjustes || perfil.Raices.Contains(raiz) ? Dentro(_web + "/fondos/" + raiz, s[1..]) : null;
        if (raiz.StartsWith('_') || !IdValido().IsMatch(raiz)) return null;
        if (perfil.EsAjustes ? !_existeFondo(raiz) : !perfil.Raices.Contains(raiz)) return null;
        if (s.Length < 2) return null;
        return _rutaFondo(raiz, string.Join('/', s[1..]));
    }

    /// <summary>Une carpeta + resto y comprueba que siga dentro de la carpeta.</summary>
    private static string? Dentro(string carpeta, string[] resto)
    {
        if (resto.Length == 0) return null;
        var baseDir = Path.GetFullPath(carpeta);
        var completa = Path.GetFullPath(Path.Combine(baseDir, string.Join('/', resto)));
        var prefijo = baseDir.EndsWith(Path.DirectorySeparatorChar) ? baseDir : baseDir + Path.DirectorySeparatorChar;
        return completa.StartsWith(prefijo, StringComparison.OrdinalIgnoreCase) ? completa : null;
    }

    /// <summary>¿El archivo, o alguna de las carpetas hasta la raíz del recurso, es un enlace o punto de reanálisis?</summary>
    private static bool TieneReanalisis(string archivo, int niveles)
    {
        try
        {
            FileSystemInfo? actual = new FileInfo(archivo);
            for (var i = 0; i < niveles && actual is not null; i++)
            {
                if (actual.Attributes.HasFlag(FileAttributes.ReparsePoint)) return true;
                actual = actual is FileInfo f ? f.Directory : (actual as DirectoryInfo)?.Parent;
            }
            return false;
        }
        catch (IOException) { return true; }
        catch (UnauthorizedAccessException) { return true; }
    }
}
