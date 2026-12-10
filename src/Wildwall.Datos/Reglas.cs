using System.Globalization;
using System.Security.Cryptography;

namespace Wildwall.Datos;

/// <summary>Reglas de rutas relativas (F8), texto y archivos que comparten Biblioteca y los zips.</summary>
internal static class Reglas
{
    public const int MaxRuta = 160, MaxSegmento = 80, MaxProfundidad = 6;
    static readonly string[] Reservados = ["con", "prn", "aux", "nul", "conin$", "conout$"];
    static readonly char[] Prohibidos = ['<', '>', ':', '"', '|', '?', '*', '\\'];

    public static bool EsReservado(string segmento)
    {
        var b = segmento;
        var p = b.IndexOf('.');
        if (p >= 0) b = b[..p];
        b = b.TrimEnd(' ').ToLowerInvariant();
        if (Reservados.Contains(b)) return true;
        return b.Length == 4 && (b.StartsWith("com", StringComparison.Ordinal) || b.StartsWith("lpt", StringComparison.Ordinal))
            && (char.IsAsciiDigit(b[3]) || b[3] is '¹' or '²' or '³');
    }

    /// <summary>Ruta relativa con "/" sin nada raro: sin unidad, flujos, "..", reservados ni caracteres de control.</summary>
    public static bool RutaValida(string? ruta, out string[] segmentos)
    {
        segmentos = [];
        if (string.IsNullOrEmpty(ruta) || ruta.Length > MaxRuta || ruta[0] == '/') return false;
        foreach (var c in ruta) if (c < 32 || c == 127 || Array.IndexOf(Prohibidos, c) >= 0) return false;
        var seg = ruta.Split('/');
        if (seg.Length > MaxProfundidad) return false;
        foreach (var s in seg)
        {
            if (s.Length == 0 || s.Length > MaxSegmento || s is "." or ".." || s[^1] is '.' or ' ' || EsReservado(s)) return false;
        }
        segmentos = seg;
        return true;
    }

    /// <summary>Quita caracteres de control y de dirección de texto, recorta espacios y largo.</summary>
    public static string Limpiar(string? texto, int max)
    {
        if (texto is null) return "";
        var sb = new System.Text.StringBuilder(Math.Min(texto.Length, max));
        foreach (var c in texto)
        {
            if (char.IsControl(c) || c is >= '‪' and <= '‮' or >= '⁦' and <= '⁩') continue;
            sb.Append(c);
        }
        var s = sb.ToString().Trim();
        if (s.Length > max)
        {
            s = s[..max];
            if (char.IsHighSurrogate(s[^1])) s = s[..^1];
            s = s.TrimEnd();
        }
        return s;
    }

    public static string Hex8() => Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();

    public static bool EsHex(string? s) =>
        s is { Length: 7 } && s[0] == '#' && s.Skip(1).All(char.IsAsciiHexDigit);

    public static string Num(double d) => d.ToString("R", CultureInfo.InvariantCulture);
}

internal static class Archivos
{
    /// <summary>Escribe en un temporal al lado y renombra encima: nunca queda a medias.</summary>
    public static void EscribirAtomico(string destino, byte[] datos)
    {
        var tmp = destino + ".tmp-" + Reglas.Hex8();
        try
        {
            File.WriteAllBytes(tmp, datos);
            File.Move(tmp, destino, true);
        }
        catch
        {
            try { File.Delete(tmp); } catch (IOException) { }
            throw;
        }
    }

    public static bool EsReparse(string ruta)
    {
        try { return (File.GetAttributes(ruta) & FileAttributes.ReparsePoint) != 0; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return true; }
    }

    public static void BorrarCarpeta(string ruta)
    {
        try { if (Directory.Exists(ruta)) Directory.Delete(ruta, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    public static void BorrarArchivo(string ruta)
    {
        try { File.Delete(ruta); } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }

    /// <summary>Copia archivos regulares (sin enlaces) de una carpeta a otra nueva.</summary>
    public static void CopiarCarpeta(string origen, string destino)
    {
        Directory.CreateDirectory(destino);
        foreach (var f in Directory.EnumerateFiles(origen))
            if (!EsReparse(f) && !Path.GetFileName(f).Contains(".tmp-")) File.Copy(f, Path.Combine(destino, Path.GetFileName(f)));
        foreach (var d in Directory.EnumerateDirectories(origen))
            if (!EsReparse(d)) CopiarCarpeta(d, Path.Combine(destino, Path.GetFileName(d)));
    }

    public static byte[] SinBom(byte[] datos) =>
        datos.Length >= 3 && datos[0] == 0xEF && datos[1] == 0xBB && datos[2] == 0xBF ? datos[3..] : datos;
}
