using System.Diagnostics;
using System.Text.RegularExpressions;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>La biblioteca de fondos: los de fábrica (web\fondos) y los propios (datos\fondos\u-xxxxxxxx).</summary>
public sealed partial class Biblioteca : IBiblioteca
{
    const int MaxPropios = 500;
    static readonly string[] OrdenFabrica = ["mapa-antiguo", "carta-nautica", "archipielago-neon", "arena-zen", "pradera-acuarela", "cosmos",
        "retro", "multicolor", "playa", "rompecabezas", "planeta-rojo", "terminal", "circuito"];
    static readonly string[] ExtProgramado = [".html", ".js", ".css", ".json", ".png", ".webp", ".jpg", ".jpeg", ".svg", ".woff2", ".md", ".txt"];
    static readonly Manifiesto Vacio = new("capas", new("", ""), new("", ""), "", null, null, [], [], new(true, true, true, false));
    [GeneratedRegex("^u-[0-9a-f]{8}$")] private static partial Regex PropioRx();

    readonly IRutas _r;
    readonly IRegistro _log;
    readonly object _c = new();
    readonly Dictionary<string, (long Ticks, long Largo, Manifiesto? M)> _manifiestos = new();
    readonly Stopwatch _reloj = Stopwatch.StartNew();
    List<FondoInfo>? _lista;
    Dictionary<string, FondoInfo> _porId = new();
    long _sello;
    EsquemaCapas? _esquema;

    public Biblioteca(IRutas rutas, IRegistro registro) { _r = rutas; _log = registro; LimpiarTemporal(); }

    /// <summary>Al arrancar, borra lo que dejó una importación o exportación cortada.</summary>
    void LimpiarTemporal()
    {
        try
        {
            if (!Directory.Exists(_r.Temporal)) return;
            foreach (var d in Directory.EnumerateDirectories(_r.Temporal)) Archivos.BorrarCarpeta(d);
            foreach (var z in Directory.EnumerateFiles(_r.Temporal, "*.zip")) Archivos.BorrarArchivo(z);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public string IdPorDefecto => "mapa-antiguo";

    void Invalidar() => _lista = null;

    string CarpetaDe(FondoInfo f) => f.Origen == "fabrica" ? Path.Combine(_r.Web, "fondos", f.Id) : Path.Combine(_r.Fondos, f.Id);

    EsquemaCapas? Esquema() => _esquema ??= EsquemaCapas.Cargar(Path.Combine(_r.Web, "comun", "esquema-capas.json"));

    // ---- Lectura ----

    public IReadOnlyList<FondoInfo> Listar()
    {
        lock (_c)
        {
            // Se rearma como mucho una vez por segundo: el servidor de recursos pregunta por cada archivo.
            if (_lista is null || _reloj.ElapsedMilliseconds - _sello > 1000) Reconstruir();
            return _lista!;
        }
    }

    public FondoInfo? Buscar(string id)
    {
        lock (_c)
        {
            Listar();
            return _porId.GetValueOrDefault(id);
        }
    }

    Manifiesto? LeerManifiesto(string carpeta)
    {
        var ruta = Path.Combine(carpeta, "manifest.json");
        try
        {
            var fi = new FileInfo(ruta);
            if (!fi.Exists) return null;
            if (_manifiestos.TryGetValue(ruta, out var c) && c.Ticks == fi.LastWriteTimeUtc.Ticks && c.Largo == fi.Length) return c.M;
            Manifiesto? m = null;
            if (fi.Length <= ManifiestoJson.Tope && !Archivos.EsReparse(ruta))
            {
                var r = ManifiestoJson.Parsear(ManifiestoJson.Leer(File.ReadAllBytes(ruta)));
                if (r.Ok) m = r.Valor;
                else _log.Error("Manifiesto inválido en el fondo " + Path.GetFileName(carpeta));
            }
            _manifiestos[ruta] = (fi.LastWriteTimeUtc.Ticks, fi.Length, m);
            return m;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    static bool EntradaExiste(string carpeta, Manifiesto m) =>
        m.Entrada != null && File.Exists(Path.Combine(carpeta, m.Entrada.Replace('/', '\\')));

    void Reconstruir()
    {
        var fabrica = new List<(string Id, string Carpeta, Manifiesto M)>();
        var web = Path.Combine(_r.Web, "fondos");
        if (Directory.Exists(web))
            foreach (var d in Directory.EnumerateDirectories(web))
            {
                var id = Path.GetFileName(d);
                if (id.StartsWith('_') || !ManifiestoJson.IdValido(id) || Archivos.EsReparse(d)) continue;
                var m = LeerManifiesto(d);
                if (m is null || m.Tipo != "programado" || !EntradaExiste(d, m)) continue;
                fabrica.Add((id, d, m));
            }
        fabrica = fabrica.OrderBy(f => { var i = Array.IndexOf(OrdenFabrica, f.Id); return i < 0 ? int.MaxValue : i; })
            .ThenBy(f => f.Id, StringComparer.Ordinal).ToList();

        var lista = new List<FondoInfo>();
        foreach (var f in fabrica) lista.Add(Armar(f.Id, "fabrica", f.Carpeta, f.M));
        var porId = fabrica.ToDictionary(f => f.Id, f => f.M);

        if (Directory.Exists(_r.Fondos))
            foreach (var d in Directory.EnumerateDirectories(_r.Fondos, "u-*").OrderBy(Directory.GetCreationTimeUtc))
            {
                var id = Path.GetFileName(d);
                if (!PropioRx().IsMatch(id) || Archivos.EsReparse(d)) continue;
                var m = LeerManifiesto(d);
                if (m is null) continue;
                if (m.Tipo == "variante")
                {
                    if (!porId.TryGetValue(m.Base!, out var b)) { _log.Error("Variante sin base en el fondo " + id); continue; }
                    m = ManifiestoJson.Combinar(m, b);
                }
                else if (m.Tipo == "programado" && !EntradaExiste(d, m)) continue;
                lista.Add(Armar(id, "propio", d, m));
            }

        _lista = lista;
        _porId = lista.ToDictionary(f => f.Id);
        _sello = _reloj.ElapsedMilliseconds;
    }

    static long Modificado(string ruta) => File.Exists(ruta) ? File.GetLastWriteTimeUtc(ruta).Ticks : 0;

    FondoInfo Armar(string id, string origen, string carpeta, Manifiesto m)
    {
        var (entrada, raices) = m.Tipo switch
        {
            "capas" => ("_capas/index.html", new[] { "_capas", id }),
            "variante" => ($"{m.Base}/{m.Entrada}", new[] { m.Base! }),
            _ => ($"{id}/{m.Entrada}", new[] { id }),
        };
        var propia = Path.Combine(carpeta, "miniatura.png");
        string? miniatura = null;
        if (File.Exists(propia) && !Archivos.EsReparse(propia)) miniatura = $"{id}/miniatura.png?v={Modificado(propia)}";
        else if (m.Tipo == "variante")
        {
            var deBase = Path.Combine(_r.Web, "fondos", m.Base!, "miniatura.png");
            if (File.Exists(deBase)) miniatura = $"{m.Base}/miniatura.png?v={Modificado(deBase)}";
        }
        var version = Math.Max(Modificado(Path.Combine(carpeta, "manifest.json")), Math.Max(Modificado(Path.Combine(carpeta, "capas.json")), Modificado(propia)));
        return new FondoInfo(id, origen, m, entrada, raices, m.Tipo == "capas" ? $"../{id}/" : null, miniatura, version);
    }

    // ---- Archivos que sirve el host ----

    public string? RutaArchivo(string id, string relativa)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null || !Reglas.RutaValida(relativa, out var seg) || !ExtensionPermitida(info.Manifiesto.Tipo, relativa)) return null;
            var carpeta = Path.GetFullPath(CarpetaDe(info));
            if (Archivos.EsReparse(carpeta)) return null;
            var actual = carpeta;
            foreach (var s in seg)
            {
                actual = Path.Combine(actual, s);
                if (!File.Exists(actual) && !Directory.Exists(actual)) return null;
                if (Archivos.EsReparse(actual)) return null;
            }
            var completa = Path.GetFullPath(actual);
            if (!completa.StartsWith(carpeta + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) return null;
            return File.Exists(completa) ? completa : null;
        }
    }

    static bool ExtensionPermitida(string tipo, string rel)
    {
        if (rel == "miniatura.png") return true;
        var ext = Path.GetExtension(rel).ToLowerInvariant();
        return tipo switch
        {
            "programado" => ExtProgramado.Contains(ext),
            "capas" => rel is "manifest.json" or "config.json" or "capas.json" || EsImagenDeCapas(rel),
            "variante" => rel is "manifest.json" or "config.json",
            _ => false,
        };
    }

    static bool EsImagenDeCapas(string rel) => EsquemaCapas.NombreImagenValido(rel);

    // ---- Config ----

    Manifiesto ManifiestoDe(string id) => Buscar(id)?.Manifiesto ?? Vacio;

    public ConfigFondo ConfigPorDefecto(string id) => ConfigJson.Normalizar(ManifiestoDe(id), null);

    public ConfigFondo NormalizarConfig(string id, ConfigFondo? config) => ConfigJson.Normalizar(ManifiestoDe(id), config);

    // ---- Altas y bajas ----

    int ContarPropios() => Directory.Exists(_r.Fondos) ? Directory.EnumerateDirectories(_r.Fondos, "u-*").Count() : 0;

    /// <summary>Arma la carpeta en Temporal y la mueve entera a Fondos con un id nuevo.</summary>
    Resultado<string> NuevaCarpeta(Func<string, string?> llenar)
    {
        var tmp = Path.Combine(_r.Temporal, Guid.NewGuid().ToString("N"));
        try
        {
            Directory.CreateDirectory(tmp);
            var error = llenar(tmp);
            if (error != null) { Archivos.BorrarCarpeta(tmp); return Resultado<string>.Mal(error); }
            string id, destino;
            do { id = "u-" + Reglas.Hex8(); destino = Path.Combine(_r.Fondos, id); } while (Directory.Exists(destino));
            Directory.Move(tmp, destino);
            Invalidar();
            return Resultado<string>.Bien(id);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            Archivos.BorrarCarpeta(tmp);
            _log.Error("No se pudo crear la carpeta de un fondo (" + e.GetType().Name + ")");
            return Resultado<string>.Mal(Codigos.DiscoError);
        }
    }

    public Resultado<string> Nuevo(string nombre)
    {
        lock (_c)
        {
            var n = Reglas.Limpiar(nombre, 60);
            if (n.Length == 0) return Resultado<string>.Mal(Codigos.NombreInvalido);
            if (ContarPropios() >= MaxPropios) return Resultado<string>.Mal(Codigos.FondoLimite);
            var esquema = Esquema();
            if (esquema is null) return Resultado<string>.Mal(Codigos.DiscoError);
            var m = new Manifiesto("capas", new(n, n), new("", ""), "", null, null,
                [new Paleta(new("Neón", "Neon"), ManifiestoJson.PaletaCapas, null)], [], new(true, true, true, false));
            return NuevaCarpeta(dir =>
            {
                File.WriteAllBytes(Path.Combine(dir, "manifest.json"), ManifiestoJson.ABytes(ManifiestoJson.Escribir(m)));
                File.WriteAllBytes(Path.Combine(dir, "capas.json"), ManifiestoJson.ABytes(esquema.PorDefecto()));
                return null;
            });
        }
    }

    static string ConSufijo(string nombre, string sufijo) =>
        nombre.Length + sufijo.Length <= 60 ? nombre + sufijo : nombre[..(60 - sufijo.Length)].TrimEnd() + sufijo;

    public Resultado<string> Duplicar(string id, ConfigFondo config)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null) return Resultado<string>.Mal(Codigos.FondoNoExiste);
            if (ContarPropios() >= MaxPropios) return Resultado<string>.Mal(Codigos.FondoLimite);
            var copia = new TextoBilingue(ConSufijo(info.Manifiesto.Nombre.Es, " (copia)"), ConSufijo(info.Manifiesto.Nombre.En, " (copy)"));
            if (info.Origen == "fabrica")
            {
                var v = new Manifiesto("variante", copia, info.Manifiesto.Descripcion, info.Manifiesto.Autor, null, id, [], [], new(null, null, null, null));
                return NuevaCarpeta(dir =>
                {
                    File.WriteAllBytes(Path.Combine(dir, "manifest.json"), ManifiestoJson.ABytes(ManifiestoJson.Escribir(v)));
                    return null;
                });
            }
            var origen = CarpetaDe(info);
            var crudo = LeerManifiesto(origen);
            if (crudo is null) return Resultado<string>.Mal(Codigos.ManifiestoInvalido);
            return NuevaCarpeta(dir =>
            {
                Directory.Delete(dir);
                Archivos.CopiarCarpeta(origen, dir);
                File.WriteAllBytes(Path.Combine(dir, "manifest.json"), ManifiestoJson.ABytes(ManifiestoJson.Escribir(crudo with { Nombre = copia })));
                return null;
            });
        }
    }

    public Resultado Renombrar(string id, string nombre)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null) return Resultado.Mal(Codigos.FondoNoExiste);
            if (info.Origen != "propio") return Resultado.Mal(Codigos.FondoNoEditable);
            var n = Reglas.Limpiar(nombre, 60);
            if (n.Length == 0) return Resultado.Mal(Codigos.NombreInvalido);
            var carpeta = CarpetaDe(info);
            var crudo = LeerManifiesto(carpeta);
            if (crudo is null) return Resultado.Mal(Codigos.ManifiestoInvalido);
            try
            {
                Archivos.EscribirAtomico(Path.Combine(carpeta, "manifest.json"), ManifiestoJson.ABytes(ManifiestoJson.Escribir(crudo with { Nombre = new(n, n) })));
                Invalidar();
                return Resultado.Bien;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado.Mal(Codigos.DiscoError); }
        }
    }

    public Resultado Borrar(string id)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null) return Resultado.Mal(Codigos.FondoNoExiste);
            if (info.Origen != "propio" || !PropioRx().IsMatch(id)) return Resultado.Mal(Codigos.FondoNoEditable);
            var carpeta = Path.Combine(_r.Fondos, id);
            try
            {
                Directory.Delete(carpeta, true);
                Invalidar();
                _log.Info("Fondo borrado " + id);
                return Resultado.Bien;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado.Mal(Codigos.DiscoError); }
        }
    }
}
