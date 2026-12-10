using System.Text;
using Microsoft.Web.WebView2.Core;

namespace Wildwall.App;

/// <summary>Conecta la PoliticaRecursos a una WebView: toda petición pasa por acá y lo que no es nuestro se contesta vacío.</summary>
public sealed class ServidorRecursos
{
    private readonly CoreWebView2Environment _entorno;
    private readonly PoliticaRecursos _politica;
    private int _denegadas;

    public ServidorRecursos(CoreWebView2Environment entorno, PoliticaRecursos politica)
    {
        _entorno = entorno;
        _politica = politica;
    }

    /// <summary>Peticiones rechazadas desde el arranque (la prueba --caja la lee).</summary>
    public int Denegadas => Volatile.Read(ref _denegadas);

    public void Conectar(CoreWebView2 web, Func<PerfilVista> perfil)
    {
        web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested += (_, e) =>
        {
            var uri = e.Request.Uri;
            // data: y blob: son locales y la CSP ya los acota.
            if (uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase)) return;
            e.Response = Responder(e.Request.Method, uri, e.Request.Headers.Contains("Service-Worker"), perfil());
        };
    }

    private CoreWebView2WebResourceResponse Responder(string metodo, string url, bool serviceWorker, PerfilVista perfil)
    {
        var d = _politica.Decidir(metodo, url, serviceWorker, perfil);
        if (!d.Ok) return Vacia(d.Estado);
        try
        {
            var flujo = new FileStream(d.Archivo!, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            return _entorno.CreateWebResourceResponse(flujo, 200, "OK", Cabeceras(d.Mime, d.Csp));
        }
        catch (IOException) { return Vacia(404); }
        catch (UnauthorizedAccessException) { return Vacia(404); }
    }

    private CoreWebView2WebResourceResponse Vacia(int estado)
    {
        Interlocked.Increment(ref _denegadas);
        var razon = estado switch { 403 => "Forbidden", 404 => "Not Found", 405 => "Method Not Allowed", _ => "Error" };
        return _entorno.CreateWebResourceResponse(new MemoryStream(), estado, razon, Cabeceras(null, null));
    }

    private static string Cabeceras(string? tipo, string? csp)
    {
        var sb = new StringBuilder();
        if (tipo is not null) sb.Append("Content-Type: ").Append(tipo).Append("\r\n");
        if (csp is not null) sb.Append("Content-Security-Policy: ").Append(csp).Append("\r\n");
        sb.Append("X-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer");
        return sb.ToString();
    }
}
