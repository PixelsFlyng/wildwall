using System.IO.Compression;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Un zip abierto con todas sus entradas ya revisadas (cantidad, tamaños, rutas, enlaces).</summary>
internal sealed class ZipLeido : IDisposable
{
    public required ZipArchive Zip { get; init; }
    public required List<(ZipArchiveEntry Entrada, string Ruta)> Archivos { get; init; }
    public void Dispose() => Zip.Dispose();
}

/// <summary>Lectura y extracción de zips ajenos (F8, S1): nada se escribe hasta que todo lo revisable está revisado.</summary>
internal static class ZipSeguro
{
    public const long MaxZip = 100L * 1024 * 1024, MaxTotal = MaxZip;
    public const int MaxEntradas = 300;

    public static Resultado<ZipLeido> Abrir(string rutaZip)
    {
        ZipArchive? zip = null;
        try
        {
            if (!File.Exists(rutaZip)) return Resultado<ZipLeido>.Mal(Codigos.ZipInvalido);
            if (new FileInfo(rutaZip).Length > MaxZip) return Resultado<ZipLeido>.Mal(Codigos.ZipMuyGrande);
            var fs = new FileStream(rutaZip, FileMode.Open, FileAccess.Read, FileShare.Read);
            try { zip = new ZipArchive(fs, ZipArchiveMode.Read); }
            catch { fs.Dispose(); throw; }
            var r = Revisar(zip);
            if (!r.Ok) { zip.Dispose(); return Resultado<ZipLeido>.Mal(r.Error!); }
            return Resultado<ZipLeido>.Bien(r.Valor!);
        }
        catch (Exception e) when (e is InvalidDataException or IOException or UnauthorizedAccessException or NotSupportedException)
        {
            zip?.Dispose();
            return Resultado<ZipLeido>.Mal(e is InvalidDataException or NotSupportedException ? Codigos.ZipInvalido : Codigos.DiscoError);
        }
    }

    static Resultado<ZipLeido> Revisar(ZipArchive zip)
    {
        if (zip.Entries.Count > MaxEntradas) return Resultado<ZipLeido>.Mal(Codigos.ZipDemasiadosArchivos);
        long suma = 0;
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var archivos = new List<(ZipArchiveEntry, string)>();
        foreach (var e in zip.Entries)
        {
            if (((e.ExternalAttributes >> 16) & 0xF000) == 0xA000) return Resultado<ZipLeido>.Mal(Codigos.ZipRutaInvalida);
            var nombre = e.FullName;
            var esCarpeta = nombre.EndsWith('/');
            if (esCarpeta) nombre = nombre[..^1];
            if (!Reglas.RutaValida(nombre, out _)) return Resultado<ZipLeido>.Mal(Codigos.ZipRutaInvalida);
            if (!vistos.Add(nombre)) return Resultado<ZipLeido>.Mal(Codigos.ZipInvalido);
            if (esCarpeta) continue;
            suma += e.Length;
            if (suma > MaxTotal) return Resultado<ZipLeido>.Mal(Codigos.ZipMuyGrande);
            archivos.Add((e, nombre));
        }
        return Resultado<ZipLeido>.Bien(new ZipLeido { Zip = zip, Archivos = SacarRaiz(archivos) });
    }

    /// <summary>Si todo viene dentro de una sola carpeta y no hay manifest.json en la raíz, se saca esa carpeta.</summary>
    static List<(ZipArchiveEntry, string)> SacarRaiz(List<(ZipArchiveEntry, string)> a)
    {
        if (a.Count == 0 || a.Any(x => x.Item2 == "manifest.json")) return a;
        var raiz = a[0].Item2.Split('/')[0];
        if (!a.All(x => x.Item2.Contains('/') && x.Item2.StartsWith(raiz + "/", StringComparison.Ordinal))) return a;
        return a.Select(x => (x.Item1, x.Item2[(raiz.Length + 1)..])).ToList();
    }

    /// <summary>Lee una entrada chica a memoria; null si pasa del tope (cuenta lo leído, no el encabezado).</summary>
    public static byte[]? LeerChico(ZipArchiveEntry e, int max)
    {
        if (e.Length > max) return null;
        using var s = e.Open();
        using var ms = new MemoryStream();
        var buf = new byte[8192];
        int n;
        while ((n = s.Read(buf, 0, buf.Length)) > 0)
        {
            if (ms.Length + n > max) return null;
            ms.Write(buf, 0, n);
        }
        return ms.ToArray();
    }

    /// <summary>Extrae todo a una carpeta nueva y propia; cuenta los bytes mientras escribe, sin creerle al encabezado.</summary>
    public static Resultado Extraer(ZipLeido z, string destino)
    {
        var raiz = Path.GetFullPath(destino).TrimEnd('\\') + "\\";
        long total = 0;
        try
        {
            foreach (var (e, ruta) in z.Archivos)
            {
                var archivo = Path.GetFullPath(Path.Combine(raiz, ruta.Replace('/', '\\')));
                if (!archivo.StartsWith(raiz, StringComparison.OrdinalIgnoreCase)) return Resultado.Mal(Codigos.ZipRutaInvalida);
                Directory.CreateDirectory(Path.GetDirectoryName(archivo)!);
                long deEsta = 0;
                using var origen = e.Open();
                using var salida = new FileStream(archivo, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                var buf = new byte[81920];
                int n;
                while ((n = origen.Read(buf, 0, buf.Length)) > 0)
                {
                    total += n; deEsta += n;
                    if (total > MaxTotal || deEsta > e.Length) return Resultado.Mal(Codigos.ZipMuyGrande);
                    salida.Write(buf, 0, n);
                }
            }
            return Resultado.Bien;
        }
        catch (InvalidDataException) { return Resultado.Mal(Codigos.ZipInvalido); }
        catch (IOException) { return Resultado.Mal(Codigos.DiscoError); }
        catch (UnauthorizedAccessException) { return Resultado.Mal(Codigos.DiscoError); }
    }

    /// <summary>Arma un zip en <paramref name="destino"/> con (ruta dentro del zip, archivo en disco).</summary>
    public static void Crear(string destino, IEnumerable<(string Ruta, string Archivo)> archivos, IEnumerable<(string Ruta, byte[] Datos)> datos)
    {
        using var zip = ZipFile.Open(destino, ZipArchiveMode.Create);
        foreach (var (ruta, datosArchivo) in datos)
        {
            using var s = zip.CreateEntry(ruta, CompressionLevel.Optimal).Open();
            s.Write(datosArchivo);
        }
        foreach (var (ruta, archivo) in archivos) zip.CreateEntryFromFile(archivo, ruta, CompressionLevel.Optimal);
    }
}
