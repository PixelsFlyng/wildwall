using System.IO.Compression;
using System.Text;
using Wildwall.Contratos;
using Wildwall.Datos;
using Wildwall.Pruebas;

namespace Wildwall.Datos.Pruebas;

/// <summary>Una app y unos datos de mentira en una carpeta temporal: la web de verdad se copia solo en lo que hace falta.</summary>
sealed class Entorno
{
    public string Raiz = "", App = "";
    public Rutas Rutas = null!;
    public Registro Registro = null!;
    public Biblioteca Bib = null!;

    public const string ManMapa = """
        {"formato":"wildwall-fondo","v":1,"tipo":"programado","nombre":{"es":"Mapa antiguo","en":"Old Map"},"descripcion":"x","autor":"Wildwall",
         "entrada":"index.html","paletas":[{"nombre":"Sepia","colores":["#e9dcc0","#c9b48a","#3b2a1a","#8c2f1b","#56704a"]}],
         "grupos":[{"nombre":"Costa","controles":[{"clave":"radio","nombre":"Radio","tipo":"deslizador","min":10,"max":200,"paso":1,"defecto":60}]}],
         "reacciones":{"puntero":true,"clic":true,"hora":true}}
        """;

    public static Entorno Crear()
    {
        var e = new Entorno { Raiz = Corredor.CarpetaTemporal("datos") };
        e.App = Path.Combine(e.Raiz, "app");
        var web = Path.Combine(e.App, "web");
        var real = WebReal();
        Directory.CreateDirectory(Path.Combine(web, "comun"));
        File.Copy(Path.Combine(real, "comun", "esquema-capas.json"), Path.Combine(web, "comun", "esquema-capas.json"));
        var mapa = Path.Combine(web, "fondos", "mapa-antiguo");
        Directory.CreateDirectory(mapa);
        File.WriteAllText(Path.Combine(mapa, "manifest.json"), ManMapa);
        File.WriteAllText(Path.Combine(mapa, "index.html"), "<html></html>");
        var plantilla = Path.Combine(web, "fondos", "_plantilla");
        Directory.CreateDirectory(plantilla);
        foreach (var f in Directory.GetFiles(Path.Combine(real, "fondos", "_plantilla")))
            File.Copy(f, Path.Combine(plantilla, Path.GetFileName(f)));
        e.Rutas = new Rutas(Path.Combine(e.Raiz, "datos"), e.App);
        e.Registro = new Registro(e.Rutas);
        e.Bib = new Biblioteca(e.Rutas, e.Registro);
        return e;
    }

    /// <summary>La carpeta app/web de verdad (de ahí salen el esquema de capas y la plantilla).</summary>
    static string WebReal()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        while (d != null)
        {
            var web = Path.Combine(d.FullName, "web");
            if (File.Exists(Path.Combine(web, "comun", "esquema-capas.json"))) return web;
            d = d.Parent;
        }
        throw new InvalidOperationException("No se encontró app/web");
    }

    /// <summary>Todos los archivos de la raíz (menos el registro), para comprobar que no cambió nada fuera de Fondos.</summary>
    public string[] Listado() => Directory.GetFiles(Raiz, "*", SearchOption.AllDirectories)
        .Where(f => !f.Contains(Path.Combine("datos", "registro"))).Select(f => Path.GetRelativePath(Raiz, f)).Order().ToArray();

    public void TemporalVacio() =>
        Afirmar.Igual(0, Directory.GetFileSystemEntries(Rutas.Temporal).Length, "Temporal quedó con restos");

    public static string CapasMin(string cuerpo = "") => "{\"formato\":\"wildwall-capas\",\"v\":1,\"capas\":[" + cuerpo + "]}";

    public static string ManCapas(string nombre = "Prueba") =>
        "{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\",\"nombre\":" + Encoding.UTF8.GetString(System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(nombre)) + "}";

    // PNG de 1x1 de verdad
    public static readonly byte[] Png1x1 = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

    public static byte[] T(string s) => Encoding.UTF8.GetBytes(s);

    /// <summary>Arma un zip en la carpeta de zips de la prueba. <paramref name="atributos"/> pone atributos externos a una entrada.</summary>
    public static string Zip(string nombre, IEnumerable<(string Nombre, byte[] Datos)> entradas, (string Nombre, int Atributos)? atributos = null)
    {
        var ruta = Path.Combine(CarpetaZips(), nombre + "-" + Guid.NewGuid().ToString("N")[..6] + ".zip");
        using (var z = ZipFile.Open(ruta, ZipArchiveMode.Create))
            foreach (var (n, datos) in entradas)
            {
                var en = z.CreateEntry(n, CompressionLevel.Fastest);
                if (atributos is { } a && a.Nombre == n) en.ExternalAttributes = a.Atributos;
                using var s = en.Open();
                s.Write(datos);
            }
        return ruta;
    }

    static string? _zips;
    static string CarpetaZips() => _zips != null && Directory.Exists(_zips) ? _zips : _zips = Corredor.CarpetaTemporal("zips");
}
