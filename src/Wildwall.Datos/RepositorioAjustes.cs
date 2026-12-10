using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>ajustes.json (F6): lectura tolerante, normalización y escritura atómica.</summary>
public sealed partial class RepositorioAjustes : IRepositorioAjustes
{
    const long Tope = 2 * 1024 * 1024;
    [GeneratedRegex("^m-[0-9a-f]{8}$")] private static partial Regex MonitorRx();

    readonly IRutas _r;
    readonly IBiblioteca _bib;
    readonly IRegistro _log;
    string Archivo => Path.Combine(_r.Datos, "ajustes.json");

    public RepositorioAjustes(IRutas rutas, IBiblioteca biblioteca, IRegistro registro)
    {
        _r = rutas; _bib = biblioteca; _log = registro;
    }

    public Ajustes Cargar()
    {
        try
        {
            if (!File.Exists(Archivo)) return Normalizar(new Ajustes(3, null!, null!, null!));
            if (new FileInfo(Archivo).Length > Tope) throw new JsonException("demasiado grande");
            var bytes = Archivos.SinBom(File.ReadAllBytes(Archivo));
            var raiz = JsonNode.Parse(bytes, null, new JsonDocumentOptions { MaxDepth = 16 });
            if (raiz is null) throw new JsonException("vacío");
            MigracionAjustes.LimpiarIdioma(raiz);
            var a = raiz.Deserialize<Ajustes>(Json.Opciones);
            if (a is null || a.V is not (1 or 2 or 3)) throw new JsonException("versión");
            if (a.V < 3)
            {
                // un v1 deja su copia .v1-*, un v2 la suya .v2-*; las dos migraciones se encadenan
                bool copiado = a.V == 1 ? MigracionAjustes.CopiarV1(Archivo) : MigracionAjustes.CopiarV2(Archivo);
                if (a.V == 1) a = MigracionAjustes.DeV1(a);
                a = MigracionAjustes.DeV2(a);
                var normalizado = Normalizar(a);
                if (copiado) Guardar(normalizado);
                else _log.Error("no se pudo copiar ajustes.json a su copia de versión; la migración queda solo en memoria");
                return normalizado;
            }
            return Normalizar(a);
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException or NotSupportedException)
        {
            Danado();
            _log.Error("ajustes.json no se pudo leer (" + e.GetType().Name + "); se arranca con valores por defecto");
            return Normalizar(new Ajustes(3, null!, null!, null!));
        }
    }

    void Danado()
    {
        try
        {
            if (File.Exists(Archivo))
                File.Copy(Archivo, Archivo + ".danado-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"), true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public Resultado Guardar(Ajustes ajustes)
    {
        try
        {
            var bytes = JsonSerializer.SerializeToUtf8Bytes(Normalizar(ajustes), Json.Opciones);
            if (bytes.Length > Tope) return Resultado.Mal(Codigos.DatosInvalidos);
            Directory.CreateDirectory(_r.Datos);
            Archivos.EscribirAtomico(Archivo, bytes);
            return Resultado.Bien;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _log.Error("No se pudo guardar ajustes.json (" + e.GetType().Name + ")");
            return Resultado.Mal(Codigos.DiscoError);
        }
    }

    public Ajustes Normalizar(Ajustes ajustes)
    {
        var g = ajustes.General;
        var general = new General(
            Math.Clamp(g?.FpsMax ?? 30, 10, 30),
            Math.Round(Math.Clamp(double.IsFinite(g?.Calidad ?? 1) ? g?.Calidad ?? 1 : 1, 0.5, 1) * 4) / 4,
            g?.Ahorro ?? false,
            g?.AhorroConBateria ?? true,
            MigracionAjustes.Idioma(g?.Idioma));

        var existentes = _bib.Listar().Select(f => f.Id).ToHashSet();
        var porDefecto = _bib.IdPorDefecto;

        var monitores = new Dictionary<string, AjustesMonitor>();
        foreach (var (id, mon) in ajustes.Monitores ?? new Dictionary<string, AjustesMonitor>())
        {
            if (monitores.Count >= 16) break;
            if (!MonitorRx().IsMatch(id ?? "") || mon is null) continue;
            var rot = mon.Rotacion;
            var fondos = (rot?.Fondos ?? []).Where(f => f != null && existentes.Contains(f)).Distinct().Take(20).ToList();
            var rotacion = new Rotacion(rot?.Activa ?? false, fondos, Math.Clamp(rot?.Minutos ?? 15, 1, 1440));
            monitores[id!] = new AjustesMonitor(mon.Fondo != null && existentes.Contains(mon.Fondo) ? mon.Fondo : porDefecto, rotacion);
        }

        var configs = new Dictionary<string, ConfigFondo>();
        foreach (var (id, cfg) in ajustes.Fondos ?? new Dictionary<string, ConfigFondo>())
        {
            if (configs.Count >= 500) break;
            if (id != null && existentes.Contains(id)) configs[id] = _bib.NormalizarConfig(id, cfg);
        }
        return new Ajustes(3, general, monitores, configs);
    }
}
