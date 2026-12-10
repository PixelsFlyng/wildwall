using System.Text.Json;
using Wildwall.Contratos;
using Wildwall.Pruebas;

namespace Wildwall.Datos.Pruebas;

/// <summary>V4: ajustes.json v2, idioma (S6) y migración desde la v1.</summary>
public class AjustesV2Pruebas
{
    static (Entorno E, RepositorioAjustes Repo, string Archivo) Preparar(string? json = null)
    {
        var e = Entorno.Crear();
        var archivo = Path.Combine(e.Rutas.Datos, "ajustes.json");
        Directory.CreateDirectory(e.Rutas.Datos);
        if (json is not null) File.WriteAllText(archivo, json);
        return (e, new RepositorioAjustes(e.Rutas, e.Bib, e.Registro), archivo);
    }

    static string Version(string archivo) => JsonDocument.Parse(File.ReadAllText(archivo)).RootElement.GetProperty("v").GetRawText();

    [Prueba]
    public void SinArchivoElIdiomaEsNullYGuardarEscribeV3()
    {
        var (_, repo, archivo) = Preparar();
        var a = repo.Cargar();
        Afirmar.Igual(3, a.V);
        Afirmar.Igual<string?>(null, a.General.Idioma);
        Afirmar.Verdadero(repo.Guardar(a).Ok);
        Afirmar.Igual("3", Version(archivo));
    }

    [Prueba]
    public void IdiomaValidoSeConserva()
    {
        foreach (var idioma in new[] { "es", "en" })
        {
            var (_, repo, _) = Preparar();
            var a = repo.Cargar();
            Afirmar.Verdadero(repo.Guardar(a with { General = a.General with { Idioma = idioma } }).Ok);
            Afirmar.Igual<string?>(idioma, repo.Cargar().General.Idioma);
        }
    }

    [Prueba]
    public void IdiomaRaroEsNullYNoTiraElArchivo()
    {
        var enorme = new string('x', 10_000);
        foreach (var crudo in new[] { "\"fr\"", "\"<script>alert(1)</script>\"", "\"" + enorme + "\"", "7", "{\"a\":1}", "[\"es\"]", "true", "null", "\"ES\"", "\"\"" })
        {
            var (e, repo, _) = Preparar("{\"v\":2,\"general\":{\"fpsMax\":20,\"idioma\":" + crudo + "}}");
            var a = repo.Cargar();
            Afirmar.Igual<string?>(null, a.General.Idioma, crudo.Length > 30 ? "largo" : crudo);
            Afirmar.Igual(20, a.General.FpsMax, "el resto del archivo se conserva: " + (crudo.Length > 30 ? "largo" : crudo));
            Afirmar.Igual(0, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.danado-*").Length, "no se marca dañado");
        }
    }

    [Prueba]
    public void NormalizarLimpiaElIdiomaTambienAlGuardar()
    {
        var (_, repo, _) = Preparar();
        var a = repo.Normalizar(new Ajustes(2, new General(30, 1, false, true, "<script>"), new Dictionary<string, AjustesMonitor>(), new Dictionary<string, ConfigFondo>()));
        Afirmar.Igual<string?>(null, a.General.Idioma);
    }

    [Prueba]
    public void LaMigracionDeV1CopiaUnaVezYResetaLosDeFabrica()
    {
        const string json = """
            {"v":1,"general":{"fpsMax":25,"calidad":0.75,"ahorro":true,"ahorroConBateria":false},
             "monitores":{},
             "fondos":{"mapa-antiguo":{"semilla":777,"paleta":["#111111","#222222","#333333","#444444","#555555"],"valores":{"radio":150},"reacciones":{"puntero":true,"clic":false,"hora":true,"sonido":false}}}}
            """;
        var (e, repo, archivo) = Preparar(json);
        var propio = e.Bib.Nuevo("Mi fondo").Valor!;
        var original = File.ReadAllText(archivo);
        // el fondo propio queda con paleta y semilla propias (no se tocan)
        var conPropio = original.Replace("\"fondos\":{", "\"fondos\":{\"" + propio + "\":{\"semilla\":5,\"paleta\":[\"#aa0000\",\"#bb0000\",\"#cc0000\",\"#dd0000\",\"#ee0000\"],\"valores\":{},\"reacciones\":{\"puntero\":false,\"clic\":false,\"hora\":false,\"sonido\":false}},");
        File.WriteAllText(archivo, conPropio);

        var a = repo.Cargar();
        Afirmar.Igual(3, a.V);
        Afirmar.Igual(25, a.General.FpsMax);
        var m = a.Fondos["mapa-antiguo"];
        Afirmar.Igual(777, m.Semilla);
        Afirmar.Igual("#e9dcc0", m.Paleta[0], "la paleta vuelve al defecto");
        Afirmar.Igual(60.0, m.Valores["radio"], "los valores vuelven al defecto");
        Afirmar.Verdadero(m.Reacciones.Puntero && !m.Reacciones.Clic && m.Reacciones.Hora, "las reacciones se conservan");
        var p = a.Fondos[propio];
        Afirmar.Igual(5, p.Semilla);
        Afirmar.Igual("#aa0000", p.Paleta[0], "el propio no se toca");

        var copias = Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v1-*");
        Afirmar.Igual(1, copias.Length);
        Afirmar.Igual(conPropio, File.ReadAllText(copias[0]), "la copia es el v1 tal cual");
        Afirmar.Igual("3", Version(archivo), "se guardó como v3");
        Afirmar.Igual(0, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v2-*").Length, "de un v1 no se hace copia v2");

        // una segunda carga no copia de nuevo ni resetea otra vez
        a = repo.Cargar();
        Afirmar.Igual(1, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v1-*").Length);
        Afirmar.Igual(777, a.Fondos["mapa-antiguo"].Semilla);
    }

    [Prueba]
    public void UnV4OUnV0SeTrataComoDanado()
    {
        foreach (var v in new[] { "0", "4", "\"2\"" })
        {
            var (e, repo, _) = Preparar("{\"v\":" + v + "}");
            Afirmar.Igual(30, repo.Cargar().General.FpsMax);
            Afirmar.Igual(1, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.danado-*").Length, "v=" + v);
        }
    }

    const string V2Con140 = """
        {"v":2,"general":{"fpsMax":25,"calidad":1,"ahorro":false,"ahorroConBateria":true},"monitores":{},
         "fondos":{"mapa-antiguo":{"semilla":11,"paleta":["#111111","#222222","#333333","#444444","#555555"],"valores":{"isla":140,"radio":90},"reacciones":{"puntero":true,"clic":true,"hora":true,"sonido":false}},
                   "cosmos":{"semilla":12,"paleta":["#111111","#222222","#333333","#444444","#555555"],"valores":{"isla":150},"reacciones":{"puntero":true,"clic":true,"hora":true,"sonido":false}},
                   "arena-zen":{"semilla":13,"paleta":["#111111","#222222","#333333","#444444","#555555"],"valores":{"isla":140.0004},"reacciones":{"puntero":true,"clic":true,"hora":true,"sonido":false}}}}
        """;

    [Prueba]
    public void LaMigracionDeV2CopiaUnaVezYBajaLaIsla140A120()
    {
        var (e, repo, archivo) = Preparar(V2Con140);
        var a = repo.Cargar();
        Afirmar.Igual(3, a.V);
        Afirmar.Igual(90.0, a.Fondos["mapa-antiguo"].Valores["radio"], "lo demás no se toca");
        Afirmar.Igual("#111111", a.Fondos["mapa-antiguo"].Paleta[0], "la paleta no se toca");
        // los valores de la migración, sin pasar por los manifiestos (que traen `isla` recién con los fondos de la v3)
        var crudo = System.Text.Json.JsonSerializer.Deserialize<Ajustes>(V2Con140, Json.Opciones)!;
        var m = MigracionAjustes.DeV2(crudo);
        Afirmar.Igual(3, m.V);
        Afirmar.Igual(120.0, m.Fondos["mapa-antiguo"].Valores["isla"], "140 pasa a 120");
        Afirmar.Igual(90.0, m.Fondos["mapa-antiguo"].Valores["radio"], "lo demás no se toca");
        Afirmar.Igual(150.0, m.Fondos["cosmos"].Valores["isla"], "150 queda");
        Afirmar.Igual(120.0, m.Fondos["arena-zen"].Valores["isla"], "140 con error menor a 0,001");
        Afirmar.Igual("3", Version(archivo));
        var copias = Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v2-*");
        Afirmar.Igual(1, copias.Length);
        Afirmar.Verdadero(File.ReadAllText(copias[0]).Contains("\"isla\":140"), "la copia es el v2 tal cual");

        // una segunda carga (ya v3) no copia de nuevo
        a = repo.Cargar();
        Afirmar.Igual(1, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v2-*").Length);
    }

    [Prueba]
    public void UnV1TerminaEnV3ConSuCopiaV1()
    {
        var (e, repo, archivo) = Preparar("{\"v\":1,\"general\":{\"fpsMax\":20},\"monitores\":{},\"fondos\":{\"mapa-antiguo\":{\"semilla\":9,\"valores\":{\"isla\":140}}}}");
        var a = repo.Cargar();
        Afirmar.Igual(3, a.V);
        Afirmar.Igual("3", Version(archivo));
        Afirmar.Igual(1, Directory.GetFiles(e.Rutas.Datos, "ajustes.json.v1-*").Length);
        Afirmar.Igual(9, a.Fondos["mapa-antiguo"].Semilla);
    }
}
