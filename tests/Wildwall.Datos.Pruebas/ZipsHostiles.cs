using System.IO.Compression;
using Wildwall.Contratos;
using Wildwall.Pruebas;
using static Wildwall.Datos.Pruebas.Entorno;

namespace Wildwall.Datos.Pruebas;

/// <summary>S1 y S4: zips hostiles. Cada caso comprueba el código y que no se escribió nada fuera de Fondos.</summary>
public class ZipsHostiles
{
    static (string, byte[])[] Prog(params (string, byte[])[] extra) =>
        [("manifest.json", T(ManProg())), ("index.html", T("<html></html>")), .. extra];

    static string ManProg(string entrada = "index.html") =>
        "{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"programado\",\"nombre\":\"Hostil\",\"entrada\":\"" + entrada + "\"}";

    static void Rechaza(string codigo, string nombre, IEnumerable<(string, byte[])> entradas, (string, int)? atrib = null)
    {
        var e = Crear();
        var zip = Zip(nombre, entradas, atrib);
        var antes = e.Listado();
        var r = e.Bib.Importar(zip);
        Afirmar.Falso(r.Ok, nombre + ": se aceptó");
        Afirmar.Igual(codigo, r.Error, nombre);
        Afirmar.Igual(string.Join("|", antes), string.Join("|", e.Listado()), nombre + ": cambió algo en disco");
        Afirmar.Igual(0, e.Bib.Listar().Count(f => f.Origen == "propio"), nombre + ": quedó un fondo");
        e.TemporalVacio();
    }

    [Prueba]
    public void RutasMalas()
    {
        foreach (var mala in new[] { "../evil.js", "a/../../evil.js", "..\\evil.js", "a\\b.js", "/abs.js", "\\abs.js", "C:/evil.js", "C:evil.js",
                     "a.js:flujo", "con.txt", "NUL", "dir/aux.js", "COM1.js", "lpt9", "a//b.js", "./a.js", "a/./b.js", "punto.", "espacio.js ", "a<b.js", "a?b.js" })
            Rechaza(Codigos.ZipRutaInvalida, "ruta", Prog((mala, T("x"))));
    }

    [Prueba]
    public void NombresLarguisimos()
    {
        Rechaza(Codigos.ZipRutaInvalida, "segmento", Prog((new string('a', 90) + ".js", T("x"))));
        Rechaza(Codigos.ZipRutaInvalida, "ruta", Prog((string.Join("/", Enumerable.Repeat(new string('b', 40), 5)) + ".js", T("x"))));
        Rechaza(Codigos.ZipRutaInvalida, "profundo", Prog(("a/b/c/d/e/f/g.js", T("x"))));
    }

    [Prueba]
    public void EnlaceSimbolico() =>
        Rechaza(Codigos.ZipRutaInvalida, "enlace", Prog(("enlace.js", T("C:/Windows"))), ("enlace.js", (0xA000 | 0x1FF) << 16));

    [Prueba]
    public void DemasiadasEntradas() =>
        Rechaza(Codigos.ZipDemasiadosArchivos, "muchas", Prog(Enumerable.Range(0, 299).Select(i => ($"f{i}.txt", T("x"))).ToArray()));

    [Prueba]
    public void CienMegasDeclarados()
    {
        // Una entrada de ceros de 101 MB que comprime a casi nada: el encabezado declara el tamaño.
        var ruta = Path.Combine(Corredor.CarpetaTemporal("grande"), "bomba.zip");
        using (var z = ZipFile.Open(ruta, ZipArchiveMode.Create))
        {
            using (var s = z.CreateEntry("manifest.json").Open()) s.Write(T(ManProg()));
            using (var s2 = z.CreateEntry("index.html").Open()) s2.Write(T("<html></html>"));
            using var s3 = z.CreateEntry("ceros.txt", CompressionLevel.SmallestSize).Open();
            var bloque = new byte[1024 * 1024];
            for (var i = 0; i < 101; i++) s3.Write(bloque);
        }
        var e = Crear();
        var antes = e.Listado();
        var r = e.Bib.Importar(ruta);
        Afirmar.Igual(Codigos.ZipMuyGrande, r.Error);
        Afirmar.Igual(string.Join("|", antes), string.Join("|", e.Listado()));
        e.TemporalVacio();
    }

    [Prueba]
    public void ZipQueNoEsZip()
    {
        var e = Crear();
        var ruta = Path.Combine(Corredor.CarpetaTemporal("falso"), "falso.zip");
        File.WriteAllText(ruta, "esto no es un zip");
        Afirmar.Igual(Codigos.ZipInvalido, e.Bib.Importar(ruta).Error);
        Afirmar.Igual(Codigos.ZipInvalido, e.Bib.Importar(Path.Combine(e.Raiz, "no-existe.zip")).Error);
        e.TemporalVacio();
    }

    [Prueba]
    public void CapasConCodigo()
    {
        var capas = ("capas.json", T(CapasMin()));
        Rechaza(Codigos.ZipTipoNoPermitido, "capas-js", [("manifest.json", T(ManCapas())), capas, ("fondo.js", T("alert(1)"))]);
        Rechaza(Codigos.ZipTipoNoPermitido, "capas-html", [("manifest.json", T(ManCapas())), capas, ("index.html", T("<script>1</script>"))]);
        Rechaza(Codigos.ZipTipoNoPermitido, "capas-ext", [("manifest.json", T(ManCapas())), capas, ("miniatura.png", Png1x1)]);
        Rechaza(Codigos.ZipTipoNoPermitido, "variante", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"variante\",\"nombre\":\"v\",\"base\":\"mapa-antiguo\"}")), ("x.js", T("1"))]);
        Rechaza(Codigos.ZipTipoNoPermitido, "exe", Prog(("setup.exe", T("MZ"))));
    }

    [Prueba]
    public void ImagenesFalsas()
    {
        Rechaza(Codigos.ImagenInvalida, "png-texto", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin())), ("img/a.png", T("hola, soy texto"))]);
        Rechaza(Codigos.ImagenInvalida, "png-texto-prog", Prog(("fondo.png", T("hola, soy texto"))));
        // Encabezado de PNG de 5000x5000
        var grande = new byte[33];
        Array.Copy(Png1x1, grande, 33);
        grande[18] = 0x13; grande[19] = 0x88; grande[22] = 0x13; grande[23] = 0x88;
        Rechaza(Codigos.ImagenInvalida, "png-5000", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin())), ("img/a.png", grande)]);
        // Un JPEG con extensión .png
        Rechaza(Codigos.ImagenInvalida, "jpeg-como-png", Prog(("a.png", [0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0])));
    }

    [Prueba]
    public void DemasiadasImagenes()
    {
        var entradas = new List<(string, byte[])> { ("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin())) };
        for (var i = 0; i < 13; i++) entradas.Add(($"img/i{i}.png", Png1x1));
        Rechaza(Codigos.ImagenLimite, "trece", entradas);
    }

    [Prueba]
    public void ManifiestosInvalidos()
    {
        Rechaza(Codigos.ManifiestoInvalido, "sin-manifiesto", [("index.html", T("x"))]);
        Rechaza(Codigos.ManifiestoInvalido, "basura", [("manifest.json", T("{no es json")), ("index.html", T("x"))]);
        Rechaza(Codigos.ManifiestoInvalido, "formato", [("manifest.json", T("{\"formato\":\"otro\",\"v\":1,\"tipo\":\"programado\",\"nombre\":\"x\",\"entrada\":\"index.html\"}")), ("index.html", T("x"))]);
        Rechaza(Codigos.ManifiestoInvalido, "sin-entrada", [("manifest.json", T(ManProg("falta.html"))), ("index.html", T("x"))]);
        Rechaza(Codigos.ManifiestoInvalido, "entrada-mala", [("manifest.json", T(ManProg("../x.html"))), ("index.html", T("x"))]);
        Rechaza(Codigos.ManifiestoInvalido, "sin-nombre", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\"}")), ("capas.json", T(CapasMin()))]);
        Rechaza(Codigos.ManifiestoInvalido, "tipo", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"exe\",\"nombre\":\"x\"}"))]);
        Rechaza(Codigos.ManifiestoInvalido, "grande", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\",\"nombre\":\"" + new string('x', 70000) + "\"}"))]);
        Rechaza(Codigos.ManifiestoInvalido, "profundo", [("manifest.json", T(new string('[', 40) + new string(']', 40)))]);
        Rechaza(Codigos.ManifiestoInvalido, "paleta", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\",\"nombre\":\"x\",\"paletas\":[{\"nombre\":\"p\",\"colores\":[\"rojo\",\"#fff\",\"#000000\",\"#000000\",\"#000000\"]}]}")), ("capas.json", T(CapasMin()))]);
        Rechaza(Codigos.ManifiestoInvalido, "control", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\",\"nombre\":\"x\",\"grupos\":[{\"nombre\":\"g\",\"controles\":[{\"clave\":\"a\",\"nombre\":\"A\",\"tipo\":\"deslizador\",\"min\":0,\"max\":10,\"paso\":50,\"defecto\":1}]}]}")), ("capas.json", T(CapasMin()))]);
        Rechaza(Codigos.ManifiestoInvalido, "clave", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"capas\",\"nombre\":\"x\",\"grupos\":[{\"nombre\":\"g\",\"controles\":[{\"clave\":\"1a\",\"nombre\":\"A\",\"tipo\":\"interruptor\"}]}]}")), ("capas.json", T(CapasMin()))]);
    }

    [Prueba]
    public void VarianteConBaseInexistente() =>
        Rechaza(Codigos.BaseNoExiste, "variante", [("manifest.json", T("{\"formato\":\"wildwall-fondo\",\"v\":1,\"tipo\":\"variante\",\"nombre\":\"v\",\"base\":\"no-existe\"}"))]);

    [Prueba]
    public void CapasConBasura()
    {
        Rechaza(Codigos.CapasInvalidas, "diezmil", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin(string.Join(",", Enumerable.Repeat("{\"tipo\":\"puntos\"}", 10000)))))]);
        Rechaza(Codigos.CapasInvalidas, "formato", [("manifest.json", T(ManCapas())), ("capas.json", T("{\"formato\":\"x\",\"capas\":[]}"))]);
        Rechaza(Codigos.CapasInvalidas, "sin-capas", [("manifest.json", T(ManCapas()))]);
        Rechaza(Codigos.CapasInvalidas, "profundidad", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin("{\"tipo\":\"fondo\",\"x\":" + new string('[', 12) + new string(']', 12) + "}")))]);
    }

    [Prueba]
    public void ConfigInvalida()
    {
        Rechaza(Codigos.ConfigInvalida, "config-texto", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin())), ("config.json", T("[1,2]"))]);
        Rechaza(Codigos.ConfigInvalida, "config-semilla", [("manifest.json", T(ManCapas())), ("capas.json", T(CapasMin())), ("config.json", T("{\"semilla\":99999999999}"))]);
    }

    [Prueba]
    public void CapasConValoresExtremosSeAcotan()
    {
        var e = Crear();
        var capas = CapasMin("{\"tipo\":\"terreno\",\"radio\":-5,\"opacidad\":1e308,\"color\":9,\"textura\":\"nada\",\"imagen\":\"img/no-existe.png\",\"zzz\":1,\"visible\":\"si\"},{\"tipo\":\"virus\"},{\"tipo\":\"borde\",\"anillos\":1e999}");
        var r = e.Bib.Importar(Zip("extremos", [("manifest.json", T(ManCapas())), ("capas.json", T(capas)), ("config.json", T("{\"semilla\":5,\"valores\":{\"x\":1e308},\"reacciones\":{\"sonido\":true}}"))]));
        Afirmar.Verdadero(r.Ok, "importar: " + r.Error);
        var leidas = e.Bib.LeerCapas(r.Valor!.Id);
        Afirmar.Verdadero(leidas.Ok);
        var lista = leidas.Valor!["capas"]!.AsArray();
        Afirmar.Igual(2, lista.Count, "el tipo desconocido no se descarta solo");
        var t = lista[0]!.AsObject();
        Afirmar.Igual(0.0, (double)t["radio"]!, "radio");
        Afirmar.Igual(1.0, (double)t["opacidad"]!, "opacidad");
        Afirmar.Igual(4L, (long)t["color"]!, "color");
        Afirmar.Igual("liso", (string)t["textura"]!, "textura");
        Afirmar.Verdadero(t["imagen"] is null, "imagen inexistente");
        Afirmar.Verdadero(t["zzz"] is null, "prop desconocida");
        Afirmar.Verdadero((bool)t["visible"]!, "visible");
        Afirmar.Igual(3L, (long)lista[1]!["anillos"]!, "anillos fuera de rango = defecto");
        Afirmar.Igual(5, r.Valor.Config!.Semilla);
        Afirmar.Verdadero(r.Valor.Config.Reacciones.Sonido, "capas soportan sonido");
    }

    [Prueba]
    public void NombreHostilQuedaComoTexto()
    {
        var e = Crear();
        const string nombre = "<script>alert(1)</script>\"'&";
        var r = e.Bib.Importar(Zip("nombre", [("manifest.json", T(ManCapas(nombre + "\u0007\u202E"))), ("capas.json", T(CapasMin()))]));
        Afirmar.Verdadero(r.Ok, r.Error);
        Afirmar.Igual(nombre, e.Bib.Buscar(r.Valor!.Id)!.Manifiesto.Nombre.Es);
        var n = e.Bib.Nuevo("  <img src=x onerror=alert(1)>  ");
        Afirmar.Igual("<img src=x onerror=alert(1)>", e.Bib.Buscar(n.Valor!)!.Manifiesto.Nombre.Es);
        Afirmar.Igual(Codigos.NombreInvalido, e.Bib.Nuevo("  \u0001 ").Error);
        Afirmar.Igual(60, e.Bib.Buscar(e.Bib.Nuevo(new string('n', 100)).Valor!)!.Manifiesto.Nombre.Es.Length);
    }

    [Prueba]
    public void SacaLaCarpetaRaiz()
    {
        var e = Crear();
        var r = e.Bib.Importar(Zip("raiz", [("mifondo/manifest.json", T(ManCapas("Con raiz"))), ("mifondo/capas.json", T(CapasMin())), ("mifondo/img/a.png", Png1x1)]));
        Afirmar.Verdadero(r.Ok, r.Error);
        Afirmar.Verdadero(File.Exists(Path.Combine(e.Rutas.Fondos, r.Valor!.Id, "img", "a.png")));
        e.TemporalVacio();
    }

    [Prueba]
    public void DuplicadosSinImportarPorMayusculas() =>
        Rechaza(Codigos.ZipInvalido, "dup", Prog(("A.js", T("1")), ("a.JS", T("2"))));
}
