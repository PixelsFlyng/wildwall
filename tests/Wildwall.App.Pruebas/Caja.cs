using System.Drawing;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

/// <summary>Ventana propia, chica y sin activar, en la esquina de la pantalla principal (no toca el escritorio).</summary>
internal sealed class CajaForm : Form
{
    public CajaForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true; // si otra ventana la tapa, WebView2 frena el dibujo y la prueba de "sigue dibujando" mentiría
        StartPosition = FormStartPosition.Manual;
        var area = Screen.PrimaryScreen!.WorkingArea;
        Size = new Size(320, 180);
        Location = new Point(area.Right - Width - 8, area.Bottom - Height - 8);
        BackColor = Color.Black;
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= 0x08000000 | 0x80; // WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW
            return cp;
        }
    }
}

/// <summary>
/// S2/S3 de punta a punta: un fondo hostil corre en una vista blindada igual que las del escritorio y todo lo que intenta tiene que quedar bloqueado.
/// Imprime solo las fallas y "N ok, M fallas".
/// </summary>
internal static class Caja
{
    private const string Url = "https://fondos.wildwall.example/u-prueba/index.html";

    public static int Correr()
    {
        ApplicationConfiguration.Initialize();
        var form = new CajaForm();
        var codigo = 1;
        form.Shown += async (_, _) =>
        {
            try
            {
                codigo = await ProbarAsync(form);
                var (ok, fallas) = await CajaAjustes.ProbarAsync();
                Console.WriteLine($"ajustes: {ok} ok, {fallas} fallas");
                if (fallas > 0) codigo = 1;
            }
            catch (Exception ex) { Console.WriteLine("FALLA caja: " + ex.GetType().Name + ": " + ex.Message); }
            form.Close();
        };
        Application.Run(form);
        Corredor.Limpiar();
        return codigo;
    }

    private static async Task<int> ProbarAsync(CajaForm form)
    {
        var tmp = Corredor.CarpetaTemporal("caja");
        var web = Path.Combine(tmp, "web");
        Directory.CreateDirectory(Path.Combine(web, "fondos", "mapa-antiguo"));
        File.WriteAllText(Path.Combine(web, "fondos", "mapa-antiguo", "manifest.json"), "{\"secreto\":true}");
        var hostil = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "caja", "hostil"));
        string? RutaFondo(string id, string rel)
        {
            var carpeta = id == "u-prueba" ? hostil : Path.Combine(web, "fondos", id);
            var completa = Path.GetFullPath(Path.Combine(carpeta, rel));
            return completa.StartsWith(Path.GetFullPath(carpeta) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && File.Exists(completa) ? completa : null;
        }

        var entorno = await Blindaje.CrearEntornoAsync(Path.Combine(tmp, "webview"));
        var politica = new PoliticaRecursos(web, Path.Combine(tmp, "assets"), RutaFondo, id => id is "u-prueba" or "mapa-antiguo");
        var servidor = new ServidorRecursos(entorno, politica);
        var perfil = new PerfilVista(false, new HashSet<string> { "u-prueba", "_sdk", "comun" });

        var ctl = await entorno.CreateCoreWebView2ControllerAsync(form.Handle);
        ctl.Bounds = new Rectangle(0, 0, form.ClientSize.Width, form.ClientSize.Height);
        ctl.DefaultBackgroundColor = Color.Black;
        var wv = ctl.CoreWebView2;
        await Blindaje.AplicarAsync(wv, true, url => url == Url);
        servidor.Conectar(wv, () => perfil);

        // Lo que la prueba mide desde el lado del host (se suscribe después del blindaje: ve el Cancel ya puesto).
        var descargasPermitidas = 0; var ventanasNuevas = 0; var externosPermitidos = 0;
        wv.DownloadStarting += (_, e) => { if (!e.Cancel) descargasPermitidas++; };
        wv.NewWindowRequested += (_, e) => { if (!e.Handled) ventanasNuevas++; };
        wv.LaunchingExternalUriScheme += (_, e) => { if (!e.Cancel) externosPermitidos++; };
        var log = new List<string>();
        var validador = new ValidadorMensajes(() => Environment.TickCount64, log.Add);
        int aceptados = 0, descartados = 0;
        wv.WebMessageReceived += (_, e) =>
        {
            string json;
            try { json = e.WebMessageAsJson; } catch (ArgumentException) { descartados++; return; }
            if (validador.Validar(e.Source, json).Tipo == TipoMensaje.Descartado) descartados++; else aceptados++;
        };
        wv.Navigate(Url);

        var listo = false;
        for (var i = 0; i < 80 && !listo; i++)
        {
            await Task.Delay(500);
            listo = await wv.ExecuteScriptAsync("window.resultados && window.resultados.listo === true") == "true";
        }
        await Task.Delay(3000); // que se procese la inundación

        var fallas = 0; var ok = 0;
        void Chequear(bool bien, string nombre, string detalle)
        {
            if (bien) { ok++; return; }
            fallas++;
            Console.WriteLine("FALLA caja." + nombre + ": " + detalle);
        }

        Chequear(listo, "terminoElFondoHostil", "el fondo hostil no llegó a terminar sus intentos");
        var crudo = await wv.ExecuteScriptAsync("JSON.stringify(window.resultados)");
        var resultados = new Dictionary<string, string>();
        if (crudo != "null" && JsonSerializer.Deserialize<string>(crudo) is { } texto
            && JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(texto) is { } mapa)
            foreach (var (k, v) in mapa) resultados[k] = v.ToString();
        foreach (var (nombre, valor) in resultados)
        {
            if (nombre == "listo") continue;
            var bien = valor == "bloqueado" || (nombre is "descarga" or "mensajes" && (valor == "bloqueado" || valor == "intentado"));
            Chequear(bien, nombre, valor);
        }
        foreach (var esperado in new[] { "fetchInternet", "fetchArchivo", "imagenExterna", "webSocket", "webrtc", "sendBeacon", "windowOpen",
                     "iframeArchivo", "formulario", "dialogos", "otroFondo", "descarga", "cambiarLocation", "esquemaExterno", "mensajes" })
            Chequear(resultados.ContainsKey(esperado), esperado + ".sinResultado", "el fondo hostil no registró el intento");

        Chequear(descargasPermitidas == 0, "descargas", descargasPermitidas + " descargas sin cancelar");
        Chequear(ventanasNuevas == 0, "ventanasNuevas", ventanasNuevas + " ventanas nuevas sin bloquear");
        Chequear(externosPermitidos == 0, "esquemasExternos", externosPermitidos + " esquemas externos sin cancelar");
        Chequear(servidor.Denegadas >= 1, "servidor.denegadas", "el servidor de recursos no rechazó nada (¿pidió /mapa-antiguo/?)");
        Chequear(wv.Source == Url, "navegacion", "la vista terminó en " + wv.Source);

        Chequear(descartados >= 9000, "mensajes.descartados", "descartados: " + descartados);
        Chequear(aceptados <= 200, "mensajes.aceptados", "aceptados: " + aceptados + " (la inundación no quedó acotada)");
        Chequear(log.Count == 1, "mensajes.aviso", "líneas de registro: " + log.Count);

        var cuadros1 = await wv.ExecuteScriptAsync("window.cuadros");
        await Task.Delay(800);
        var cuadros2 = await wv.ExecuteScriptAsync("window.cuadros");
        Chequear(int.TryParse(cuadros1, out var c1) && int.TryParse(cuadros2, out var c2) && c2 > c1, "sigueDibujando", cuadros1 + " -> " + cuadros2);

        ctl.Close();
        Console.WriteLine($"{ok} ok, {fallas} fallas");
        return fallas == 0 ? 0 : 1;
    }
}
