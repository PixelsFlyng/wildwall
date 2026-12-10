using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

public sealed class PoliticaRecursosPruebas
{
    private readonly string _raiz;
    private readonly PoliticaRecursos _politica;
    private static readonly PerfilVista Fondo = new(false, new HashSet<string> { "_sdk", "comun", "mapa-antiguo" });
    private static readonly PerfilVista Ajustes = new(true, new HashSet<string>());
    private const string F = "https://fondos.wildwall.example/";
    private const string U = "https://ui.wildwall.example/";

    public PoliticaRecursosPruebas()
    {
        _raiz = Corredor.CarpetaTemporal("politica");
        void Poner(string ruta, string texto)
        {
            var completa = Path.Combine(_raiz, ruta);
            Directory.CreateDirectory(Path.GetDirectoryName(completa)!);
            File.WriteAllText(completa, texto);
        }
        Poner("web/ui/index.html", "<html>");
        Poner("web/ui/editor/editor.js", "//");
        Poner("web/comun/color.js", "//");
        Poner("web/fondos/_sdk/wildwall.js", "//");
        Poner("web/fondos/_capas/index.html", "<html>");
        Poner("web/fondos/mapa-antiguo/index.html", "<html>");
        Poner("web/fondos/mapa-antiguo/lib.exe", "MZ");
        Poner("web/fondos/otro/index.html", "<html>");
        Poner("assets/icono.svg", "<svg/>");
        Poner("assets/datos.bin", "x");
        Poner("fondos/u-12345678/index.html", "<html>");
        Poner("fondos/u-12345678/img/a.png", "png");
        var web = Path.Combine(_raiz, "web");
        string? RutaFondo(string id, string rel)
        {
            var carpeta = id == "u-12345678" ? Path.Combine(_raiz, "fondos", id) : Path.Combine(web, "fondos", id);
            var completa = Path.GetFullPath(Path.Combine(carpeta, rel));
            return completa.StartsWith(Path.GetFullPath(carpeta) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && File.Exists(completa) ? completa : null;
        }
        _politica = new PoliticaRecursos(web, Path.Combine(_raiz, "assets"), RutaFondo,
            id => id is "mapa-antiguo" or "otro" or "u-12345678");
    }

    private DecisionRecurso Pedir(string url, PerfilVista? perfil = null, string metodo = "GET", bool sw = false) =>
        _politica.Decidir(metodo, url, sw, perfil ?? Fondo);

    [Prueba]
    public void SirveLoPermitidoConMimeYCsp()
    {
        var d = Pedir(F + "mapa-antiguo/index.html");
        Afirmar.Verdadero(d.Ok, "mapa-antiguo/index.html");
        Afirmar.Igual("text/html; charset=utf-8", d.Mime);
        Afirmar.Igual(PoliticaRecursos.CspFondos, d.Csp);
        Afirmar.Contiene(d.Csp!, "frame-ancestors https://ui.wildwall.example");
        Afirmar.Verdadero(Pedir(F + "_sdk/wildwall.js").Ok);
        Afirmar.Igual("text/javascript; charset=utf-8", Pedir(F + "_sdk/wildwall.js").Mime);
        Afirmar.Verdadero(Pedir(F + "comun/color.js").Ok);
    }

    [Prueba]
    public void LaQueryYElHashSeIgnoran()
    {
        Afirmar.Verdadero(Pedir(F + "mapa-antiguo/index.html?v=12#x").Ok);
        Afirmar.Verdadero(Pedir(U + "index.html?idioma=en", Ajustes).Ok);
    }

    [Prueba]
    public void LaInterfazTieneSuCspYSusMapeos()
    {
        var raiz = Pedir(U, Ajustes);
        Afirmar.Verdadero(raiz.Ok, "raiz de la ui");
        Afirmar.Igual(PoliticaRecursos.CspUi, raiz.Csp);
        Afirmar.Contiene(raiz.Csp!, "frame-ancestors 'none'");
        Afirmar.Verdadero(Pedir(U + "editor/editor.js", Ajustes).Ok);
        Afirmar.Verdadero(Pedir(U + "comun/color.js", Ajustes).Ok);
        Afirmar.Igual("image/svg+xml", Pedir(U + "assets/icono.svg", Ajustes).Mime);
    }

    [Prueba]
    public void OtrosHostsYEsquemasSeRechazan()
    {
        foreach (var url in new[] { "https://example.com/index.html", "http://fondos.wildwall.example/mapa-antiguo/index.html",
                     "file:///C:/Windows/win.ini", "https://fondos.wildwall.example:8443/mapa-antiguo/index.html",
                     "https://user@fondos.wildwall.example/mapa-antiguo/index.html", "ftp://fondos.wildwall.example/x", "https://localhost/" })
            Afirmar.Igual(403, Pedir(url, Ajustes).Estado, url);
    }

    [Prueba]
    public void UnaVistaDeFondoNoPideLaInterfaz()
    {
        Afirmar.Igual(403, Pedir(U + "index.html").Estado);
    }

    [Prueba]
    public void RutasConTruquitosSeRechazan()
    {
        foreach (var ruta in new[] { "mapa-antiguo/../otro/index.html", "mapa-antiguo/%2e%2e/otro/index.html", "mapa-antiguo/%2E%2E%2Fotro/index.html",
                     "mapa-antiguo%5cindex.html", "mapa-antiguo\\index.html", "mapa-antiguo//index.html", "mapa-antiguo/./index.html",
                     "mapa-antiguo/index.html%00.png", "mapa-antiguo/index%252ehtml", "mapa-antiguo/C:/x.html", "mapa-antiguo/index.html:stream",
                     "mapa-antiguo/index.html.", "../web/fondos/otro/index.html", "mapa-antiguo/%2e%2e%5c%2e%2e/x.html" })
            Afirmar.Verdadero(!Pedir(F + ruta).Ok, "se aceptó: " + ruta);
        Afirmar.Verdadero(!Pedir(U + "../index.html", Ajustes).Ok);
        Afirmar.Verdadero(!Pedir(U + "comun/../ui/index.html", Ajustes).Ok);
        Afirmar.Verdadero(!Pedir(U + "assets/%2e%2e/web/ui/index.html", Ajustes).Ok);
    }

    [Prueba]
    public void UnFondoNoLeeAOtro()
    {
        Afirmar.Igual(404, Pedir(F + "otro/index.html").Estado);
        Afirmar.Igual(404, Pedir(F + "u-12345678/index.html").Estado);
        Afirmar.Igual(404, Pedir(F + "_capas/index.html").Estado);
    }

    [Prueba]
    public void AjustesPuedePedirCualquierFondoQueExista()
    {
        Afirmar.Verdadero(Pedir(F + "otro/index.html", Ajustes).Ok);
        Afirmar.Verdadero(Pedir(F + "u-12345678/img/a.png", Ajustes).Ok);
        Afirmar.Verdadero(Pedir(F + "_capas/index.html", Ajustes).Ok);
        Afirmar.Verdadero(!Pedir(F + "no-existe/index.html", Ajustes).Ok);
        Afirmar.Verdadero(!Pedir(F + "_oculto/index.html", Ajustes).Ok);
    }

    [Prueba]
    public void LosRecursosDeCapasSeSirvenSoloSiLaVistaLosTiene()
    {
        var conRecursos = new PerfilVista(false, new HashSet<string> { "_sdk", "comun", "_capas", "u-12345678" });
        Afirmar.Verdadero(Pedir(F + "_capas/index.html", conRecursos).Ok);
        Afirmar.Verdadero(Pedir(F + "u-12345678/img/a.png", conRecursos).Ok);
        Afirmar.Igual("image/png", Pedir(F + "u-12345678/img/a.png", conRecursos).Mime);
    }

    [Prueba]
    public void ServiceWorkerYMetodosQueNoSonGet()
    {
        Afirmar.Igual(403, Pedir(F + "mapa-antiguo/index.html", sw: true).Estado);
        foreach (var m in new[] { "POST", "PUT", "DELETE", "OPTIONS", "HEAD", "PATCH" })
            Afirmar.Igual(405, Pedir(F + "mapa-antiguo/index.html", metodo: m).Estado, m);
    }

    [Prueba]
    public void ExtensionesFueraDeLaListaSeRechazan()
    {
        Afirmar.Igual(404, Pedir(F + "mapa-antiguo/lib.exe").Estado);
        Afirmar.Igual(404, Pedir(U + "assets/datos.bin", Ajustes).Estado);
    }

    [Prueba]
    public void TiposYContentType()
    {
        Afirmar.Igual<string?>("application/json; charset=utf-8", PoliticaRecursos.TipoDe(".json"));
        Afirmar.Igual<string?>("image/jpeg", PoliticaRecursos.TipoDe(".jpeg"));
        Afirmar.Igual<string?>("font/woff2", PoliticaRecursos.TipoDe(".woff2"));
        Afirmar.Igual<string?>("text/plain; charset=utf-8", PoliticaRecursos.TipoDe(".md"));
        Afirmar.Igual<string?>(null, PoliticaRecursos.TipoDe(".exe"));
        Afirmar.Igual<string?>(null, PoliticaRecursos.TipoDe(".dll"));
        Afirmar.Igual<string?>(null, PoliticaRecursos.TipoDe(".wasm"));
    }

    [Prueba]
    public void LasCspNoPermitenEvalNiRed()
    {
        foreach (var csp in new[] { PoliticaRecursos.CspFondos, PoliticaRecursos.CspUi })
        {
            Afirmar.Verdadero(!csp.Contains("unsafe-eval"), csp);
            Afirmar.Contiene(csp, "default-src 'none'");
            Afirmar.Contiene(csp, "script-src 'self'");
            Afirmar.Contiene(csp, "object-src 'none'");
            Afirmar.Contiene(csp, "base-uri 'none'");
            Afirmar.Contiene(csp, "form-action 'none'");
            Afirmar.Verdadero(!csp.Contains("http:") && !csp.Contains('*'), "sin comodines ni http: " + csp);
        }
        Afirmar.Contiene(PoliticaRecursos.CspFondos, "frame-src 'none'");
    }
}
