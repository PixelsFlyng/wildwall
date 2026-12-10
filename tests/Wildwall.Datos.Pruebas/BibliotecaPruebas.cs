using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using Wildwall.Contratos;
using Wildwall.Pruebas;
using static Wildwall.Datos.Pruebas.Entorno;

namespace Wildwall.Datos.Pruebas;

public class BibliotecaPruebas
{
    static string Huella(string archivo) => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(archivo)));

    static string Serializar(ConfigFondo c) => JsonSerializer.Serialize(c, Json.Opciones);

    [Prueba]
    public void ListaLaFabricaYLosPropios()
    {
        var e = Crear();
        var l = e.Bib.Listar();
        Afirmar.Igual(1, l.Count);
        Afirmar.Igual("mapa-antiguo", l[0].Id);
        Afirmar.Igual("fabrica", l[0].Origen);
        Afirmar.Igual("mapa-antiguo/index.html", l[0].Entrada);
        Afirmar.Igual("mapa-antiguo", l[0].Raices.Single());
        Afirmar.Igual("Old Map", l[0].Manifiesto.Nombre.En);
        Afirmar.Verdadero(l[0].Miniatura is null);
        File.WriteAllBytes(Path.Combine(e.App, "web", "fondos", "mapa-antiguo", "miniatura.png"), Png1x1);
        e.Bib.Nuevo("x");
        Afirmar.Verdadero(e.Bib.Buscar("mapa-antiguo")!.Miniatura!.StartsWith("mapa-antiguo/miniatura.png?v="));
        var propio = e.Bib.Listar().Last();
        Afirmar.Igual("propio", propio.Origen);
        Afirmar.Igual("_capas/index.html", propio.Entrada);
        Afirmar.Igual($"../{propio.Id}/", propio.Recursos);
        Afirmar.Igual(2, propio.Raices.Count);
        Afirmar.Verdadero(propio.Manifiesto.Reacciones.Sonido is false && propio.Manifiesto.Reacciones.Puntero is true);
    }

    [Prueba]
    public void IdsPropiosSonAleatoriosYNoSalenDelNombre()
    {
        var e = Crear();
        var a = e.Bib.Nuevo("Igual").Valor!;
        var b = e.Bib.Nuevo("Igual").Valor!;
        Afirmar.Verdadero(a != b && System.Text.RegularExpressions.Regex.IsMatch(a, "^u-[0-9a-f]{8}$"));
    }

    [Prueba]
    public void DuplicarDeFabricaDejaElOriginalIgual()
    {
        var e = Crear();
        var man = Path.Combine(e.App, "web", "fondos", "mapa-antiguo", "manifest.json");
        var antes = Huella(man);
        var antesInfo = JsonSerializer.Serialize(e.Bib.Listar()[0], Json.Opciones);
        var r = e.Bib.Duplicar("mapa-antiguo", e.Bib.ConfigPorDefecto("mapa-antiguo"));
        Afirmar.Verdadero(r.Ok, r.Error);
        var v = e.Bib.Buscar(r.Valor!)!;
        Afirmar.Igual("propio", v.Origen);
        Afirmar.Igual("variante", v.Manifiesto.Tipo);
        Afirmar.Igual("mapa-antiguo", v.Manifiesto.Base);
        Afirmar.Igual("Mapa antiguo (copia)", v.Manifiesto.Nombre.Es);
        Afirmar.Igual("Old Map (copy)", v.Manifiesto.Nombre.En);
        Afirmar.Igual("mapa-antiguo/index.html", v.Entrada);
        Afirmar.Igual("radio", v.Manifiesto.Grupos.Single().Controles.Single().Clave);
        Afirmar.Igual(antes, Huella(man));
        Afirmar.Igual(antesInfo, JsonSerializer.Serialize(e.Bib.Listar()[0], Json.Opciones));
        // la variante guarda solo lo suyo
        var disco = File.ReadAllText(Path.Combine(e.Rutas.Fondos, r.Valor!, "manifest.json"));
        Afirmar.Falso(disco.Contains("paletas"));
        // y la copia de una copia es una carpeta nueva
        var c2 = e.Bib.Duplicar(r.Valor!, e.Bib.ConfigPorDefecto(r.Valor!));
        Afirmar.Verdadero(c2.Ok && c2.Valor != r.Valor);
        Afirmar.Igual("Mapa antiguo (copia) (copia)", e.Bib.Buscar(c2.Valor!)!.Manifiesto.Nombre.Es);
    }

    [Prueba]
    public void DeFabricaNoSeEditaNiSeExportaNiSeBorra()
    {
        var e = Crear();
        Afirmar.Igual(Codigos.FondoNoEditable, e.Bib.Borrar("mapa-antiguo").Error);
        Afirmar.Igual(Codigos.FondoNoEditable, e.Bib.Renombrar("mapa-antiguo", "x").Error);
        Afirmar.Igual(Codigos.FondoNoExportable, e.Bib.Exportar("mapa-antiguo", e.Bib.ConfigPorDefecto("mapa-antiguo"), Path.Combine(e.Raiz, "x.zip")).Error);
        Afirmar.Igual(Codigos.FondoNoEditable, e.Bib.GuardarCapas("mapa-antiguo", JsonNode.Parse(CapasMin())).Error);
        Afirmar.Igual(Codigos.FondoNoEditable, e.Bib.GuardarMiniatura("mapa-antiguo", Png1x1).Error);
        Afirmar.Igual(Codigos.FondoNoExiste, e.Bib.Borrar("u-00000000").Error);
        Afirmar.Igual(Codigos.FondoNoExiste, e.Bib.Borrar("..").Error);
        Afirmar.Igual(Codigos.FondoNoExiste, e.Bib.Duplicar("../x", e.Bib.ConfigPorDefecto("mapa-antiguo")).Error);
    }

    [Prueba]
    public void RenombrarYBorrar()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Uno").Valor!;
        Afirmar.Verdadero(e.Bib.Renombrar(id, "  Dos\u0007 ").Ok);
        Afirmar.Igual("Dos", e.Bib.Buscar(id)!.Manifiesto.Nombre.En);
        Afirmar.Igual(Codigos.NombreInvalido, e.Bib.Renombrar(id, "   ").Error);
        Afirmar.Verdadero(e.Bib.Borrar(id).Ok);
        Afirmar.Verdadero(e.Bib.Buscar(id) is null);
        Afirmar.Falso(Directory.Exists(Path.Combine(e.Rutas.Fondos, id)));
        Afirmar.Verdadero(Directory.Exists(Path.Combine(e.App, "web")), "no se tocó nada más");
    }

    [Prueba]
    public void LimiteDePropios()
    {
        var e = Crear();
        for (var i = 0; i < 500; i++) Directory.CreateDirectory(Path.Combine(e.Rutas.Fondos, $"u-{i:x8}"));
        Afirmar.Igual(Codigos.FondoLimite, e.Bib.Nuevo("uno más").Error);
        Afirmar.Igual(Codigos.FondoLimite, e.Bib.Duplicar("mapa-antiguo", e.Bib.ConfigPorDefecto("mapa-antiguo")).Error);
    }

    [Prueba]
    public void GuardarCapasAcotaYNormaliza()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Capas").Valor!;
        var inicial = e.Bib.LeerCapas(id).Valor!;
        var tipos = inicial["capas"]!.AsArray().Select(c => (string)c!["tipo"]!).ToArray();
        Afirmar.Igual("fondo,terreno,borde,decoraciones,particulas,reacciones", string.Join(",", tipos));
        var r = e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin("{\"tipo\":\"terreno\",\"radio\":-5},{\"tipo\":\"fondo\"},{\"tipo\":\"fondo\",\"estilo\":\"liso\"},{\"tipo\":\"raro\"}")));
        Afirmar.Verdadero(r.Ok, r.Error);
        var capas = r.Valor!["capas"]!.AsArray();
        Afirmar.Igual(2, capas.Count, "el segundo fondo y el tipo raro se descartan");
        Afirmar.Igual(0.0, (double)capas[0]!["radio"]!);
        Afirmar.Igual("papel", (string)capas[1]!["estilo"]!);
        Afirmar.Igual(r.Valor.ToJsonString(), e.Bib.LeerCapas(id).Valor!.ToJsonString());
        Afirmar.Igual(Codigos.CapasInvalidas, e.Bib.GuardarCapas(id, JsonNode.Parse("{\"formato\":\"x\"}")).Error);
        Afirmar.Igual(Codigos.CapasInvalidas, e.Bib.GuardarCapas(id, null).Error);
        // la imagen que no está en la carpeta se vuelve null
        var s = e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin("{\"tipo\":\"fondo\",\"estilo\":\"imagen\",\"imagen\":\"img/12345678.png\"}")));
        Afirmar.Verdadero(s.Valor!["capas"]![0]!["imagen"] is null);
        var muchas = string.Join(",", Enumerable.Repeat("{\"tipo\":\"borde\"}", 25));
        Afirmar.Igual(Codigos.CapasInvalidas, e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin(muchas))).Error);
    }

    [Prueba]
    public void ImagenesSeValidanPorContenido()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Imagenes").Valor!;
        var afuera = Corredor.CarpetaTemporal("fuente");
        var buena = Path.Combine(afuera, "foto.png");
        File.WriteAllBytes(buena, Png1x1);
        var falsa = Path.Combine(afuera, "falsa.png");
        File.WriteAllText(falsa, "texto");
        var r = e.Bib.AgregarImagen(id, buena);
        Afirmar.Verdadero(r.Ok, r.Error);
        Afirmar.Verdadero(System.Text.RegularExpressions.Regex.IsMatch(r.Valor!, "^img/[0-9a-f]{8}\\.png$"));
        Afirmar.Verdadero(File.Exists(Path.Combine(e.Rutas.Fondos, id, r.Valor!.Replace('/', '\\'))));
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.AgregarImagen(id, falsa).Error);
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.AgregarImagen(id, Path.Combine(afuera, "no-existe.png")).Error);
        var txt = Path.Combine(afuera, "a.txt");
        File.WriteAllBytes(txt, Png1x1);
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.AgregarImagen(id, txt).Error);
        // la imagen agregada se puede usar en una capa y se sirve
        var capas = e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin("{\"tipo\":\"fondo\",\"estilo\":\"imagen\",\"imagen\":\"" + r.Valor + "\"}")));
        Afirmar.Igual(r.Valor, (string)capas.Valor!["capas"]![0]!["imagen"]!);
        Afirmar.Verdadero(e.Bib.RutaArchivo(id, r.Valor) is not null);
        // tope de 12
        for (var i = 1; i < 12; i++) Afirmar.Verdadero(e.Bib.AgregarImagen(id, buena).Ok);
        Afirmar.Igual(Codigos.ImagenLimite, e.Bib.AgregarImagen(id, buena).Error);
        Afirmar.Igual(Codigos.FondoNoEditable, e.Bib.AgregarImagen("mapa-antiguo", buena).Error);
    }

    [Prueba]
    public void DimensionesDeJpegYWebp()
    {
        byte[] jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x20, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00];
        using (var s = new MemoryStream(jpeg)) { Afirmar.Verdadero(Imagenes.Dimensiones(s, "jpg", out var w, out var h)); Afirmar.Igual(64, w); Afirmar.Igual(32, h); }
        byte[] vp8x = [.. T("RIFF"), 0, 0, 0, 0, .. T("WEBPVP8X"), 10, 0, 0, 0, 0, 0, 0, 0, 0x3F, 0x01, 0x00, 0xEF, 0x00, 0x00];
        using (var s = new MemoryStream(vp8x)) { Afirmar.Verdadero(Imagenes.Dimensiones(s, "webp", out var w, out var h)); Afirmar.Igual(320, w); Afirmar.Igual(240, h); }
        using (var s = new MemoryStream(vp8x)) Afirmar.Falso(Imagenes.Dimensiones(s, "png", out _, out _));
        using (var s = new MemoryStream(jpeg)) Afirmar.Falso(Imagenes.Dimensiones(s, "webp", out _, out _));
    }

    [Prueba]
    public void MiniaturaDelEditor()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Mini").Valor!;
        Afirmar.Verdadero(e.Bib.GuardarMiniatura(id, Png1x1).Ok);
        Afirmar.Verdadero(e.Bib.Buscar(id)!.Miniatura!.StartsWith(id + "/miniatura.png?v="));
        Afirmar.Verdadero(e.Bib.RutaArchivo(id, "miniatura.png") is not null);
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.GuardarMiniatura(id, T("no soy png")).Error);
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.GuardarMiniatura(id, []).Error);
        var enorme = (byte[])Png1x1.Clone();
        enorme[18] = 0x10; // 4096 de ancho: pasa 1920
        Afirmar.Igual(Codigos.ImagenInvalida, e.Bib.GuardarMiniatura(id, enorme).Error);
    }

    [Prueba]
    public void LaCapaBordeAcotaMovimientoYEstilo()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Borde").Valor!;
        string Borde(string props) => (string)e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin("{\"tipo\":\"borde\"" + props + "}"))).Valor!["capas"]![0]!.ToJsonString();
        double Mov(string props) => (double)System.Text.Json.Nodes.JsonNode.Parse(Borde(props))!["movimiento"]!;
        Afirmar.Igual(35.0, Mov(""), "sin la prop: el defecto");
        Afirmar.Igual(0.0, Mov(",\"movimiento\":-5"));
        Afirmar.Igual(100.0, Mov(",\"movimiento\":1e9"));
        Afirmar.Igual(35.0, Mov(",\"movimiento\":\"x\""));
        Afirmar.Igual(65.0, Mov(",\"movimiento\":65"));
        Afirmar.Igual("olas", (string)JsonNode.Parse(Borde(",\"estiloMovimiento\":\"<script>\""))!["estiloMovimiento"]!);
        Afirmar.Igual("luz", (string)JsonNode.Parse(Borde(",\"estiloMovimiento\":\"luz\""))!["estiloMovimiento"]!);
    }

    [Prueba]
    public void IdaYVuelta()
    {
        var e = Crear();
        var id = e.Bib.Nuevo("Ida y vuelta").Valor!;
        var fuente = Path.Combine(Corredor.CarpetaTemporal("fuente"), "i.png");
        File.WriteAllBytes(fuente, Png1x1);
        var img = e.Bib.AgregarImagen(id, fuente).Valor!;
        var guardadas = e.Bib.GuardarCapas(id, JsonNode.Parse(CapasMin(
            "{\"tipo\":\"fondo\",\"estilo\":\"imagen\",\"imagen\":\"" + img + "\",\"color\":2},{\"tipo\":\"terreno\",\"radio\":77,\"textura\":\"puntos\"},{\"tipo\":\"borde\",\"estilo\":\"anillos\",\"anillos\":7,\"movimiento\":65,\"estiloMovimiento\":\"escalones\"},{\"tipo\":\"reacciones\",\"clic\":\"estallido\"}")));
        Afirmar.Verdadero(guardadas.Ok, guardadas.Error);
        var config = new ConfigFondo(12345, ["#111111", "#222222", "#333333", "#444444", "#555555"], new Dictionary<string, double>(), new Reacciones(true, false, true, true));
        var zip = Path.Combine(Corredor.CarpetaTemporal("export"), "salida.zip");
        var x = e.Bib.Exportar(id, config, zip);
        Afirmar.Verdadero(x.Ok, x.Error);
        Afirmar.Verdadero(File.Exists(zip));
        var bytesImg = File.ReadAllBytes(Path.Combine(e.Rutas.Fondos, id, img.Replace('/', '\\')));
        Afirmar.Verdadero(e.Bib.Borrar(id).Ok);
        e.TemporalVacio();

        var i = e.Bib.Importar(zip);
        Afirmar.Verdadero(i.Ok, i.Error);
        var nuevo = i.Valor!.Id;
        Afirmar.Verdadero(nuevo != id, "el id es nuevo");
        Afirmar.Igual(guardadas.Valor!.ToJsonString(), e.Bib.LeerCapas(nuevo).Valor!.ToJsonString(), "capas");
        Afirmar.Igual(Serializar(e.Bib.NormalizarConfig(nuevo, config)), Serializar(i.Valor.Config!), "config");
        Afirmar.Igual(12345, i.Valor.Config!.Semilla);
        Afirmar.Verdadero(i.Valor.Config.Reacciones.Puntero && !i.Valor.Config.Reacciones.Clic && i.Valor.Config.Reacciones.Sonido);
        Afirmar.Igual(Convert.ToHexString(bytesImg), Convert.ToHexString(File.ReadAllBytes(Path.Combine(e.Rutas.Fondos, nuevo, img.Replace('/', '\\')))), "imagen");
        Afirmar.Igual("Ida y vuelta", e.Bib.Buscar(nuevo)!.Manifiesto.Nombre.Es);
        e.TemporalVacio();
    }

    [Prueba]
    public void IdaYVueltaDeUnaVariante()
    {
        var e = Crear();
        var id = e.Bib.Duplicar("mapa-antiguo", e.Bib.ConfigPorDefecto("mapa-antiguo")).Valor!;
        var config = e.Bib.NormalizarConfig(id, new ConfigFondo(9, [], new Dictionary<string, double> { ["radio"] = 5000 }, new Reacciones(true, true, true, true)));
        Afirmar.Igual(200.0, config.Valores["radio"], "acotado al máximo");
        Afirmar.Falso(config.Reacciones.Sonido, "el manifiesto no soporta sonido");
        var zip = Path.Combine(Corredor.CarpetaTemporal("export"), "v.zip");
        Afirmar.Verdadero(e.Bib.Exportar(id, config, zip).Ok);
        var i = e.Bib.Importar(zip);
        Afirmar.Verdadero(i.Ok, i.Error);
        Afirmar.Igual("mapa-antiguo", e.Bib.Buscar(i.Valor!.Id)!.Manifiesto.Base);
        Afirmar.Igual(200.0, i.Valor.Config!.Valores["radio"]);
    }

    [Prueba]
    public void ExportarProgramadoLlevaTodosSusArchivos()
    {
        var e = Crear();
        var plantilla = Path.Combine(Corredor.CarpetaTemporal("plantilla"), "p.zip");
        Afirmar.Verdadero(e.Bib.GuardarPlantilla(plantilla).Ok);
        var id = e.Bib.Importar(plantilla).Valor!.Id;
        Directory.CreateDirectory(Path.Combine(e.Rutas.Fondos, id, "sub"));
        File.WriteAllText(Path.Combine(e.Rutas.Fondos, id, "sub", "datos.json"), "{}");
        File.WriteAllText(Path.Combine(e.Rutas.Fondos, id, "programa.exe"), "MZ");
        var zip = Path.Combine(Corredor.CarpetaTemporal("export"), "p.zip");
        Afirmar.Verdadero(e.Bib.Exportar(id, e.Bib.ConfigPorDefecto(id), zip).Ok);
        using var z = System.IO.Compression.ZipFile.OpenRead(zip);
        var nombres = z.Entries.Select(x => x.FullName).Order(StringComparer.Ordinal).ToArray();
        Afirmar.Igual("GUIA.md,GUIDE.md,config.json,fondo.js,index.html,manifest.json,sub/datos.json", string.Join(",", nombres));
    }

    [Prueba]
    public void Plantilla()
    {
        var e = Crear();
        var zip = Path.Combine(Corredor.CarpetaTemporal("plantilla"), "wildwall-plantilla.zip");
        Afirmar.Verdadero(e.Bib.GuardarPlantilla(zip).Ok);
        using (var z = System.IO.Compression.ZipFile.OpenRead(zip))
            Afirmar.Igual("GUIA.md,GUIDE.md,fondo.js,index.html,manifest.json", string.Join(",", z.Entries.Select(x => x.FullName).Order(StringComparer.Ordinal)));
        var r = e.Bib.Importar(zip);
        Afirmar.Verdadero(r.Ok, r.Error);
        var f = e.Bib.Buscar(r.Valor!.Id)!;
        Afirmar.Igual("programado", f.Manifiesto.Tipo);
        Afirmar.Igual("Mi fondo", f.Manifiesto.Nombre.Es);
        Afirmar.Igual("My wallpaper", f.Manifiesto.Nombre.En);
        Afirmar.Igual(3, f.Manifiesto.Grupos.SelectMany(g => g.Controles).Count());
        Afirmar.Igual(2, f.Manifiesto.Paletas.Count);
        Afirmar.Verdadero(f.Manifiesto.Reacciones is { Puntero: true, Clic: true, Hora: true, Sonido: true });
        Afirmar.Igual($"{f.Id}/index.html", f.Entrada);
        Afirmar.Verdadero(e.Bib.RutaArchivo(f.Id, "fondo.js") is not null);
        Afirmar.Verdadero(e.Bib.RutaArchivo(f.Id, "GUIA.md") is not null);
        Afirmar.Verdadero(e.Bib.Duplicar(f.Id, e.Bib.ConfigPorDefecto(f.Id)).Ok, "un programado propio se duplica como carpeta");
        e.TemporalVacio();
    }

    [Prueba]
    public void AlArrancarLimpiaElTemporal()
    {
        var e = Entorno.Crear();
        Directory.CreateDirectory(Path.Combine(e.Rutas.Temporal, "resto"));
        File.WriteAllText(Path.Combine(e.Rutas.Temporal, "resto", "a.txt"), "x");
        File.WriteAllText(Path.Combine(e.Rutas.Temporal, "viejo.zip"), "x");
        _ = new Biblioteca(e.Rutas, e.Registro);
        e.TemporalVacio();
    }

    [Prueba]
    public void RutaArchivoRechazaLoMalo()
    {
        var e = Crear();
        var cap = e.Bib.Nuevo("Serv").Valor!;
        Afirmar.Verdadero(e.Bib.RutaArchivo("mapa-antiguo", "index.html") is { } ok && File.Exists(ok));
        Afirmar.Verdadero(e.Bib.RutaArchivo(cap, "capas.json") is not null);
        File.WriteAllText(Path.Combine(e.App, "web", "fondos", "secreto.txt"), "no");
        File.WriteAllText(Path.Combine(e.Rutas.Datos, "ajustes.json"), "{}");
        foreach (var mala in new[] { "../secreto.txt", "..\\secreto.txt", "a/../index.html", "/index.html", "\\index.html", "C:/Windows/win.ini", "C:index.html", "index.html:flujo",
                     "con.html", "nul", "", " ", "./index.html", "sub//index.html", "index.html/", "no-existe.html", "manifest.json.exe", "index.exe", "index.html.", "i*.html", "..", ".",
                     "../../datos/ajustes.json", new string('a', 200) })
            Afirmar.Verdadero(e.Bib.RutaArchivo("mapa-antiguo", mala) is null, "debía rechazar: " + mala);
        foreach (var malo in new[] { "../mapa-antiguo", "..", "", "u-zzzzzzzz", "mapa-antiguo/..", "MAPA-ANTIGUO", "_sdk", "_plantilla" })
            Afirmar.Verdadero(e.Bib.RutaArchivo(malo, "index.html") is null, "debía rechazar id: " + malo);
        // por tipo: un fondo de capas no sirve código, uno de variante tampoco
        File.WriteAllText(Path.Combine(e.Rutas.Fondos, cap, "fondo.js"), "1");
        Afirmar.Verdadero(e.Bib.RutaArchivo(cap, "fondo.js") is null);
        Afirmar.Verdadero(e.Bib.RutaArchivo(cap, "img/../capas.json") is null);
        Afirmar.Verdadero(e.Bib.RutaArchivo(cap, "img/ABC.png") is null);
        var v = e.Bib.Duplicar("mapa-antiguo", e.Bib.ConfigPorDefecto("mapa-antiguo")).Valor!;
        Afirmar.Verdadero(e.Bib.RutaArchivo(v, "index.html") is null);
        Afirmar.Verdadero(e.Bib.RutaArchivo(v, "manifest.json") is not null);
    }

    [Prueba]
    public void ConfigNormalizada()
    {
        var e = Crear();
        var d = e.Bib.ConfigPorDefecto("mapa-antiguo");
        Afirmar.Igual(60.0, d.Valores["radio"]);
        Afirmar.Igual("#e9dcc0", d.Paleta[0]);
        Afirmar.Verdadero(d.Reacciones.Puntero && d.Reacciones.Clic && d.Reacciones.Hora && !d.Reacciones.Sonido);
        Afirmar.Verdadero(d.Semilla is >= 0);
        var mala = new ConfigFondo(-7, ["rojo"], new Dictionary<string, double> { ["radio"] = double.NaN, ["otra"] = 1 }, new Reacciones(false, true, true, true));
        var n = e.Bib.NormalizarConfig("mapa-antiguo", mala);
        Afirmar.Igual(0, n.Semilla);
        Afirmar.Igual("#e9dcc0", n.Paleta[0]);
        Afirmar.Igual(60.0, n.Valores["radio"]);
        Afirmar.Falso(n.Valores.ContainsKey("otra"));
        Afirmar.Verdadero(!n.Reacciones.Puntero && n.Reacciones.Clic && !n.Reacciones.Sonido);
        var alta = e.Bib.NormalizarConfig("mapa-antiguo", d with { Semilla = int.MaxValue, Paleta = ["#AABBCC", "#000000", "#000000", "#000000", "#000000"] });
        Afirmar.Igual(int.MaxValue, alta.Semilla);
        Afirmar.Igual("#aabbcc", alta.Paleta[0]);
        // fondo que no existe: no se cae
        Afirmar.Igual(5, e.Bib.ConfigPorDefecto("no-existe").Paleta.Count);
        Afirmar.Igual("#0b0712", e.Bib.ConfigPorDefecto(e.Bib.Nuevo("c").Valor!).Paleta[0]);
    }

    [Prueba]
    public void ManifiestosDeFabricaInvalidosNoSeListan()
    {
        var e = Crear();
        var d = Path.Combine(e.App, "web", "fondos", "roto");
        Directory.CreateDirectory(d);
        File.WriteAllText(Path.Combine(d, "manifest.json"), "{ roto");
        Directory.CreateDirectory(Path.Combine(e.App, "web", "fondos", "_oculto"));
        File.WriteAllText(Path.Combine(e.App, "web", "fondos", "_oculto", "manifest.json"), Entorno.ManMapa);
        var ids = e.Bib.Listar().Select(f => f.Id).ToArray();
        Afirmar.Igual("mapa-antiguo", string.Join(",", ids));
    }
}
