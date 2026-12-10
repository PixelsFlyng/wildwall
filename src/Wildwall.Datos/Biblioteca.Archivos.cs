using System.IO.Compression;
using System.Text.Json.Nodes;
using Wildwall.Contratos;

namespace Wildwall.Datos;

// Capas, imágenes, miniaturas, plantilla y zips de la biblioteca.
public sealed partial class Biblioteca
{
    const int TopeConfig = 64 * 1024;

    // ---- Capas ----

    /// <summary>Un fondo propio de tipo capas, o el código de error.</summary>
    (FondoInfo? Info, string? Error) CapasEditable(string id)
    {
        var info = Buscar(id);
        if (info is null) return (null, Codigos.FondoNoExiste);
        return info.Origen == "propio" && info.Manifiesto.Tipo == "capas" ? (info, null) : (null, Codigos.FondoNoEditable);
    }

    Resultado<JsonObject> NormalizarCapas(string carpeta, JsonNode? capas)
    {
        var esquema = Esquema();
        if (esquema is null) return Resultado<JsonObject>.Mal(Codigos.DiscoError);
        return esquema.Normalizar(capas, rel => File.Exists(Path.Combine(carpeta, rel.Replace('/', '\\'))) && !Archivos.EsReparse(Path.Combine(carpeta, rel.Replace('/', '\\'))));
    }

    public Resultado<JsonObject> LeerCapas(string id)
    {
        lock (_c)
        {
            var (info, error) = CapasEditable(id);
            if (info is null) return Resultado<JsonObject>.Mal(error!);
            var carpeta = CarpetaDe(info);
            var archivo = Path.Combine(carpeta, "capas.json");
            try
            {
                if (!File.Exists(archivo)) return NormalizarCapas(carpeta, Esquema()?.PorDefecto());
                if (Archivos.EsReparse(archivo) || new FileInfo(archivo).Length > EsquemaCapas.TopeBytes) return Resultado<JsonObject>.Mal(Codigos.CapasInvalidas);
                return NormalizarCapas(carpeta, ManifiestoJson.Leer(File.ReadAllBytes(archivo), EsquemaCapas.MaxProfundidad));
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado<JsonObject>.Mal(Codigos.DiscoError); }
        }
    }

    public Resultado<JsonObject> GuardarCapas(string id, JsonNode? capas)
    {
        lock (_c)
        {
            var (info, error) = CapasEditable(id);
            if (info is null) return Resultado<JsonObject>.Mal(error!);
            var carpeta = CarpetaDe(info);
            var r = NormalizarCapas(carpeta, capas);
            if (!r.Ok) return r;
            try
            {
                Archivos.EscribirAtomico(Path.Combine(carpeta, "capas.json"), ManifiestoJson.ABytes(r.Valor!));
                Invalidar();
                return r;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado<JsonObject>.Mal(Codigos.DiscoError); }
        }
    }

    // ---- Imágenes y miniaturas ----

    public Resultado<string> AgregarImagen(string id, string rutaImagen)
    {
        lock (_c)
        {
            var (info, error) = CapasEditable(id);
            if (info is null) return Resultado<string>.Mal(error!);
            try
            {
                var ext = Path.GetExtension(rutaImagen);
                var tipo = Imagenes.TipoPorExtension(ext);
                if (tipo is null || !Path.IsPathFullyQualified(rutaImagen) || !File.Exists(rutaImagen)) return Resultado<string>.Mal(Codigos.ImagenInvalida);
                var carpeta = Path.Combine(CarpetaDe(info), "img");
                var esquema = Esquema();
                var cuantas = Directory.Exists(carpeta) ? Directory.EnumerateFiles(carpeta).Count() : 0;
                if (cuantas >= (esquema?.MaxImagenes ?? 12)) return Resultado<string>.Mal(Codigos.ImagenLimite);
                if (new FileInfo(rutaImagen).Length is > Imagenes.MaxBytes or 0) return Resultado<string>.Mal(Codigos.ImagenInvalida);
                var bytes = File.ReadAllBytes(rutaImagen); // se valida y se copia lo mismo que se leyó
                using (var ms = new MemoryStream(bytes))
                    if (!Imagenes.Dimensiones(ms, tipo, out var w, out var h) || w > Imagenes.MaxLado || h > Imagenes.MaxLado)
                        return Resultado<string>.Mal(Codigos.ImagenInvalida);
                Directory.CreateDirectory(carpeta);
                string rel, destino;
                do { rel = $"{Reglas.Hex8()}.{tipo}"; destino = Path.Combine(carpeta, rel); } while (File.Exists(destino));
                Archivos.EscribirAtomico(destino, bytes);
                Invalidar();
                return Resultado<string>.Bien("img/" + rel);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado<string>.Mal(Codigos.DiscoError); }
        }
    }

    public Resultado GuardarMiniatura(string id, byte[] png)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null) return Resultado.Mal(Codigos.FondoNoExiste);
            if (info.Origen != "propio") return Resultado.Mal(Codigos.FondoNoEditable);
            if (png is null || png.Length is 0 or > 3 * 1024 * 1024) return Resultado.Mal(Codigos.ImagenInvalida);
            using (var ms = new MemoryStream(png))
                if (!Imagenes.Dimensiones(ms, "png", out var w, out var h) || w > 1920 || h > 1080) return Resultado.Mal(Codigos.ImagenInvalida);
            try
            {
                Archivos.EscribirAtomico(Path.Combine(CarpetaDe(info), "miniatura.png"), png);
                Invalidar();
                return Resultado.Bien;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return Resultado.Mal(Codigos.DiscoError); }
        }
    }

    // ---- Plantilla ----

    static readonly string[] ArchivosPlantilla = ["manifest.json", "index.html", "fondo.js", "GUIA.md", "GUIDE.md"];

    public Resultado GuardarPlantilla(string rutaZip)
    {
        lock (_c)
        {
            var origen = Path.Combine(_r.Web, "fondos", "_plantilla");
            if (!Path.IsPathFullyQualified(rutaZip)) return Resultado.Mal(Codigos.DatosInvalidos);
            var tmp = Path.Combine(_r.Temporal, Guid.NewGuid().ToString("N") + ".zip");
            try
            {
                var archivos = ArchivosPlantilla.Select(n => (n, Path.Combine(origen, n))).ToList();
                if (archivos.Any(a => !File.Exists(a.Item2))) return Resultado.Mal(Codigos.DiscoError);
                ZipSeguro.Crear(tmp, archivos, []);
                File.Move(tmp, rutaZip, true);
                return Resultado.Bien;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                Archivos.BorrarArchivo(tmp);
                return Resultado.Mal(Codigos.DiscoError);
            }
        }
    }

    // ---- Exportar ----

    public Resultado Exportar(string id, ConfigFondo config, string rutaZip)
    {
        lock (_c)
        {
            var info = Buscar(id);
            if (info is null) return Resultado.Mal(Codigos.FondoNoExiste);
            if (info.Origen != "propio") return Resultado.Mal(Codigos.FondoNoExportable);
            if (!Path.IsPathFullyQualified(rutaZip) || Directory.Exists(rutaZip) || !Directory.Exists(Path.GetDirectoryName(rutaZip)))
                return Resultado.Mal(Codigos.DatosInvalidos);
            var carpeta = CarpetaDe(info);
            var crudo = LeerManifiesto(carpeta);
            if (crudo is null) return Resultado.Mal(Codigos.ManifiestoInvalido);
            var tmp = Path.Combine(_r.Temporal, Guid.NewGuid().ToString("N") + ".zip");
            try
            {
                var datos = new List<(string, byte[])>
                {
                    ("manifest.json", ManifiestoJson.ABytes(ManifiestoJson.Escribir(crudo))),
                    ("config.json", ConfigJson.Escribir(NormalizarConfig(id, config))),
                };
                var archivos = new List<(string, string)>();
                if (crudo.Tipo == "capas")
                {
                    var capas = LeerCapas(id);
                    if (!capas.Ok) return Resultado.Mal(capas.Error!);
                    datos.Add(("capas.json", ManifiestoJson.ABytes(capas.Valor!)));
                    var img = Path.Combine(carpeta, "img");
                    if (Directory.Exists(img))
                        foreach (var f in Directory.EnumerateFiles(img))
                            if (EsquemaCapas.NombreImagenValido("img/" + Path.GetFileName(f)) && !Archivos.EsReparse(f)) archivos.Add(("img/" + Path.GetFileName(f), f));
                }
                else if (crudo.Tipo == "programado") RecolectarProgramado(carpeta, "", archivos);
                ZipSeguro.Crear(tmp, archivos, datos);
                File.Move(tmp, rutaZip, true);
                return Resultado.Bien;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                Archivos.BorrarArchivo(tmp);
                return Resultado.Mal(Codigos.DiscoError);
            }
        }
    }

    static void RecolectarProgramado(string carpeta, string prefijo, List<(string, string)> salida)
    {
        foreach (var f in Directory.EnumerateFiles(carpeta))
        {
            var rel = prefijo + Path.GetFileName(f);
            if (rel is "manifest.json" or "config.json" || Archivos.EsReparse(f) || !Reglas.RutaValida(rel, out _)) continue;
            if (ExtProgramado.Contains(Path.GetExtension(f).ToLowerInvariant())) salida.Add((rel, f));
        }
        foreach (var d in Directory.EnumerateDirectories(carpeta))
            if (!Archivos.EsReparse(d)) RecolectarProgramado(d, prefijo + Path.GetFileName(d) + "/", salida);
    }

    // ---- Importar ----

    static bool Permitido(string tipo, string ruta) => tipo switch
    {
        "programado" => ExtProgramado.Contains(Path.GetExtension(ruta).ToLowerInvariant()),
        "capas" => ruta is "manifest.json" or "config.json" or "capas.json" || EsquemaCapas.NombreImagenValido(ruta),
        "variante" => ruta is "manifest.json" or "config.json",
        _ => false,
    };

    public Resultado<FondoImportado> Importar(string rutaZip)
    {
        lock (_c)
        {
            if (ContarPropios() >= MaxPropios) return Resultado<FondoImportado>.Mal(Codigos.FondoLimite);
            var abierto = ZipSeguro.Abrir(rutaZip);
            if (!abierto.Ok) return Resultado<FondoImportado>.Mal(abierto.Error!);
            using var z = abierto.Valor!;
            try
            {
                var m = LeerManifiestoDelZip(z, out var codigo);
                if (m is null) return Resultado<FondoImportado>.Mal(codigo!);
                if (z.Archivos.Any(a => !Permitido(m.Tipo, a.Ruta))) return Resultado<FondoImportado>.Mal(Codigos.ZipTipoNoPermitido);
                if (z.Archivos.Any(a => a.Ruta == "config.json" && a.Entrada.Length > TopeConfig)) return Resultado<FondoImportado>.Mal(Codigos.ConfigInvalida);
                if (z.Archivos.Any(a => a.Ruta == "capas.json" && a.Entrada.Length > EsquemaCapas.TopeBytes)) return Resultado<FondoImportado>.Mal(Codigos.CapasInvalidas);
                if (z.Archivos.Count(a => a.Ruta.StartsWith("img/", StringComparison.Ordinal)) > (Esquema()?.MaxImagenes ?? 12))
                    return Resultado<FondoImportado>.Mal(Codigos.ImagenLimite);
                var efectivo = m;
                if (m.Tipo == "variante")
                {
                    var b = Buscar(m.Base!);
                    if (b is null || b.Origen != "fabrica" || b.Manifiesto.Tipo != "programado") return Resultado<FondoImportado>.Mal(Codigos.BaseNoExiste);
                    efectivo = ManifiestoJson.Combinar(m, b.Manifiesto);
                }
                ConfigFondo? config = null;
                var r = NuevaCarpeta(dir => Instalar(z, dir, m, efectivo, out config));
                return r.Ok ? Resultado<FondoImportado>.Bien(new FondoImportado(r.Valor!, config)) : Resultado<FondoImportado>.Mal(r.Error!);
            }
            catch (InvalidDataException) { return Resultado<FondoImportado>.Mal(Codigos.ZipInvalido); }
        }
    }

    static Manifiesto? LeerManifiestoDelZip(ZipLeido z, out string? codigo)
    {
        codigo = Codigos.ManifiestoInvalido;
        var entrada = z.Archivos.FirstOrDefault(a => a.Ruta == "manifest.json").Entrada;
        if (entrada is null) return null;
        var bytes = ZipSeguro.LeerChico(entrada, ManifiestoJson.Tope);
        if (bytes is null) return null;
        var r = ManifiestoJson.Parsear(ManifiestoJson.Leer(bytes));
        if (!r.Ok) return null;
        codigo = null;
        return r.Valor;
    }

    /// <summary>Extrae a <paramref name="dir"/> y deja ahí el fondo ya validado y normalizado; devuelve un código de error o null.</summary>
    string? Instalar(ZipLeido z, string dir, Manifiesto m, Manifiesto efectivo, out ConfigFondo? config)
    {
        config = null;
        var ex = ZipSeguro.Extraer(z, dir);
        if (!ex.Ok) return ex.Error;
        foreach (var f in Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories))
        {
            var ext = Path.GetExtension(f);
            if (Imagenes.EsExtensionImagen(ext) && !Imagenes.Valida(f, ext)) return Codigos.ImagenInvalida;
        }
        if (m.Tipo == "programado" && !EntradaExiste(dir, m)) return Codigos.ManifiestoInvalido;
        if (m.Tipo == "capas")
        {
            var archivo = Path.Combine(dir, "capas.json");
            if (!File.Exists(archivo)) return Codigos.CapasInvalidas;
            var n = NormalizarCapas(dir, ManifiestoJson.Leer(File.ReadAllBytes(archivo), EsquemaCapas.MaxProfundidad));
            if (!n.Ok) return n.Error;
            File.WriteAllBytes(archivo, ManifiestoJson.ABytes(n.Valor!));
        }
        var rutaConfig = Path.Combine(dir, "config.json");
        if (File.Exists(rutaConfig))
        {
            var leida = ConfigJson.Leer(File.ReadAllBytes(rutaConfig));
            if (leida is null) return Codigos.ConfigInvalida;
            config = ConfigJson.Normalizar(efectivo, leida);
            File.WriteAllBytes(rutaConfig, ConfigJson.Escribir(config));
        }
        File.WriteAllBytes(Path.Combine(dir, "manifest.json"), ManifiestoJson.ABytes(ManifiestoJson.Escribir(m)));
        return null;
    }
}
