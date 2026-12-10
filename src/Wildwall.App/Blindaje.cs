using Microsoft.Web.WebView2.Core;

namespace Wildwall.App;

/// <summary>S2: deja cada WebView sin permisos, sin ventanas, sin descargas y sin salida. Se aplica a las de fondos y a la de ajustes.</summary>
public static class Blindaje
{
    /// <summary>Entorno único: sin red aunque algo se escape (proxy muerto) y sin WebRTC directo.</summary>
    public const string ArgumentosNavegador =
        "--proxy-server=127.0.0.1:9 --proxy-bypass-list=<-loopback> --force-webrtc-ip-handling-policy=disable_non_proxied_udp";

    private const string ScriptFondo =
        "(()=>{for(const n of['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel']){try{delete window[n];" +
        "Object.defineProperty(window,n,{value:undefined,writable:false,configurable:false});}catch(e){}}" +
        "for(const n of['print','open']){try{Object.defineProperty(window,n,{value:function(){},writable:false,configurable:false});}catch(e){}}})();";

    public static async Task<CoreWebView2Environment> CrearEntornoAsync(string carpetaDatos)
    {
        var opciones = new CoreWebView2EnvironmentOptions { AdditionalBrowserArguments = ArgumentosNavegador };
        return await CoreWebView2Environment.CreateAsync(null, carpetaDatos, opciones);
    }

    /// <param name="navegacionPermitida">¿La URL es la que el host mandó a cargar?</param>
    /// <param name="marcoPermitido">Solo en ajustes: ¿el iframe puede ir a esa URL?</param>
    public static async Task AplicarAsync(CoreWebView2 web, bool esFondo, Func<string, bool> navegacionPermitida, Func<string, bool>? marcoPermitido = null)
    {
        var s = web.Settings;
        s.AreDevToolsEnabled = false;
        s.AreDefaultContextMenusEnabled = false;
        s.AreDefaultScriptDialogsEnabled = false;
        s.AreHostObjectsAllowed = false;
        s.IsStatusBarEnabled = false;
        s.IsZoomControlEnabled = false;
        s.IsPinchZoomEnabled = false;
        s.IsSwipeNavigationEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;
        s.IsGeneralAutofillEnabled = false;
        s.IsPasswordAutosaveEnabled = false;
        s.IsReputationCheckingRequired = false;
        s.IsBuiltInErrorPageEnabled = false;
        s.IsWebMessageEnabled = true;

        web.NavigationStarting += (_, e) => { if (!navegacionPermitida(e.Uri)) e.Cancel = true; };
        web.FrameNavigationStarting += (_, e) => { if (marcoPermitido is null || !marcoPermitido(e.Uri)) e.Cancel = true; };
        web.NewWindowRequested += (_, e) => e.Handled = true;
        web.DownloadStarting += (_, e) => { e.Cancel = true; e.Handled = true; };
        web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        web.LaunchingExternalUriScheme += (_, e) => e.Cancel = true;
        web.BasicAuthenticationRequested += (_, e) => e.Cancel = true;

        if (esFondo)
        {
            web.IsMuted = true;
            await web.AddScriptToExecuteOnDocumentCreatedAsync(ScriptFondo);
        }
    }

    /// <summary>Iframe de la vista previa: solo páginas .html de nuestro host de fondos.</summary>
    public static bool MarcoDeFondoPermitido(string url)
    {
        if (!url.StartsWith("https://" + PoliticaRecursos.HostFondos + "/", StringComparison.Ordinal)) return false;
        var fin = url.IndexOfAny(['?', '#']);
        var ruta = fin < 0 ? url : url[..fin];
        return ruta.EndsWith(".html", StringComparison.Ordinal);
    }
}
