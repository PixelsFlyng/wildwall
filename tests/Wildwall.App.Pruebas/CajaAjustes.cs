using System.Runtime.InteropServices;
using System.Text.Json;
using Wildwall.Contratos;
using Wildwall.Datos;
using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

/// <summary>Escritorio de mentira: sin lienzos ni lecturas, para correr la interfaz de ajustes sin tocar el fondo de Windows.</summary>
internal sealed class EscritorioFalso : IEscritorio
{
    public IReadOnlyList<Lienzo> Lienzos { get; } = [];
    public event Action? LienzosCambiaron { add { } remove { } }
    public event Action<string, IReadOnlyList<Rect>>? IconosCambiaron { add { } remove { } }
    public event Action<string, IReadOnlyList<Rect>>? VentanasCambiaron { add { } remove { } }
    public event Action<string, bool>? PausaCambio { add { } remove { } }
    public event Action<string, int, int, bool>? Puntero { add { } remove { } }
    public event Action<string, int, int>? Clic { add { } remove { } }
    public event Action<float>? Sonido { add { } remove { } }
    public event Action<bool>? AhorroCambio { add { } remove { } }
    public event Action<bool>? ArrastreCambio { add { } remove { } }
    public event Action<bool>? ArrastreIconoCambio { add { } remove { } }
    public bool Arrastrando => false;
    public bool ArrastrandoIcono => false;
    public bool Pausado(string idMonitor) => false;
    public IReadOnlyList<Rect> Iconos(string idMonitor) => [];
    public IReadOnlyList<Rect> Ventanas(string idMonitor) => [];
    public bool EnAhorro => false;
    public bool LeerPuntero { get; set; }
    public bool LeerSonido { get; set; }
    public void Iniciar() { }
    public void Restaurar() { }
    public void Dispose() { }
}

internal sealed class ArranqueFalso : IArranque
{
    public bool Activo => false;
    public Resultado Cambiar(bool activo, string rutaExe) => Resultado.Bien;
    public void Reparar(string rutaExe) { }
}

/// <summary>
/// P1 sin mouse real: la ventana de ajustes de verdad (la misma clase del exe) carga la interfaz, la página recibe el foco de la ventana,
/// el punto central de la ventana pertenece a ella (nada encima), un clic de la página funciona y una acción llega al host y cambia el estado.
/// </summary>
internal static class CajaAjustes
{
    [DllImport("user32.dll")] private static extern nint WindowFromPoint(System.Drawing.Point p);
    [DllImport("user32.dll")] private static extern nint GetAncestor(nint hwnd, uint flags);

    public static async Task<(int Ok, int Fallas)> ProbarAsync()
    {
        int ok = 0, fallas = 0;
        void Chequear(bool bien, string nombre, string detalle)
        {
            if (bien) { ok++; return; }
            fallas++;
            Console.WriteLine("FALLA ajustes." + nombre + ": " + detalle);
        }

        var tmp = Corredor.CarpetaTemporal("cajaajustes");
        var app = RaizApp();
        var rutas = new Rutas(Path.Combine(tmp, "datos"), app);
        var registro = new Registro(rutas);
        var biblioteca = new Biblioteca(rutas, registro);
        var repositorio = new RepositorioAjustes(rutas, biblioteca, registro);
        var entorno = await Blindaje.CrearEntornoAsync(rutas.WebView);
        var politica = new PoliticaRecursos(rutas.Web, rutas.Assets, biblioteca.RutaArchivo, id => biblioteca.Buscar(id) is not null);
        var servidor = new ServidorRecursos(entorno, politica);
        using var orquestador = new Orquestador(rutas, registro, biblioteca, repositorio, new ArranqueFalso(), new EscritorioFalso(), entorno, servidor, "es");
        await orquestador.IniciarAsync();

        using var ventana = new VentanaAjustes(orquestador) { Opacity = 0.01, // casi invisible; con 0 Windows la deja pasar el mouse y WindowFromPoint no la ve
             ShowInTaskbar = false };
        ventana.Show();

        async Task<string> Js(string codigo) => await ventana.Nucleo!.ExecuteScriptAsync(codigo);
        async Task<bool> Esperar(Func<Task<bool>> condicion)
        {
            for (var i = 0; i < 60; i++)
            {
                if (ventana.Nucleo is not null && await condicion()) return true;
                await Task.Delay(250);
            }
            return false;
        }

        var cargo = await Esperar(async () => await Js("!!document.querySelector('.bienvenida button')") == "true");
        Chequear(cargo, "cargaLaInterfaz", "no apareció la bienvenida (la página no montó); registro: " + string.Join(" | ", LeerRegistro(rutas)));
        if (cargo)
        {
            // El punto central de la ventana es de la ventana (no hay otra encima).
            var centro = ventana.PointToScreen(new System.Drawing.Point(ventana.ClientSize.Width / 2, ventana.ClientSize.Height / 2));
            var bajoElPunto = WindowFromPoint(centro);
            Chequear(bajoElPunto != 0 && GetAncestor(bajoElPunto, 2) == ventana.Handle, "nadaEncima", "bajo el centro hay otra ventana: 0x" + bajoElPunto.ToString("x") + " " + Describir(bajoElPunto));

            // La página tiene el foco de la ventana.
            Chequear(await Js("document.hasFocus()") == "true", "paginaConFoco", "document.hasFocus() es falso");

            // Un clic de la página (el botón de la bienvenida) la cierra: los manejadores están montados.
            await Js("document.querySelector('.bienvenida button').click()");
            Chequear(await Js("document.querySelector('.bienvenida') === null") == "true", "clicDeLaPagina", "la bienvenida sigue abierta");
            await Js("document.querySelectorAll('.nav-boton')[3].click()");
            Chequear(await Esperar(async () => await Js("document.querySelectorAll('.nav-boton')[3].getAttribute('aria-current') === 'page'") == "true"), "navegar", "la vista de monitores no se montó");

            // Una acción de la interfaz llega al host, se valida, cambia el estado y contesta.
            await Js(@"window.__r = null;
              chrome.webview.addEventListener('message', (e) => { if (e.data && e.data.id === 987) window.__r = JSON.stringify(e.data); });
              chrome.webview.postMessage({ id: 987, accion: 'hora.simular', datos: { minutos: 125 } }); 0");
            var texto = "";
            await Esperar(async () => (texto = await Js("window.__r") ?? "") != "null");
            texto = JsonSerializer.Deserialize<string>(texto) ?? "";
            Chequear(texto.Contains("\"ok\":true"), "accionContesta", "respuesta: " + texto);
            Chequear(orquestador.HoraSimulada == 125, "accionCambiaElHost", "HoraSimulada: " + orquestador.HoraSimulada);

            async Task<string> Accion(int id, string accion, string datos)
            {
                await Js("window.__r = null; chrome.webview.postMessage({ id: " + id + ", accion: '" + accion + "', datos: " + datos + " }); 0");
                var crudo = "";
                await Esperar(async () => (crudo = await Js("window.__r") ?? "") != "null");
                return JsonSerializer.Deserialize<string>(crudo) ?? "";
            }
            await Js("chrome.webview.addEventListener('message', (e) => { if (e.data && e.data.id >= 990) window.__r = JSON.stringify(e.data); }); 0");

            // Idioma en vivo: general.guardar con idioma cambia el efectivo; un valor raro se rechaza.
            var cambiado = "";
            orquestador.IdiomaCambio += i => cambiado = i;
            Chequear((await Accion(990, "general.guardar", "{ general: { idioma: 'en' } }")).Contains("\"ok\":true"), "idiomaAcepta", "general.guardar idioma en");
            Chequear(orquestador.Idioma == "en" && cambiado == "en" && orquestador.Ajustes.General.Idioma == "en", "idiomaCambiaEnVivo", "Idioma: " + orquestador.Idioma);
            Chequear((await Accion(991, "general.guardar", "{ general: { idioma: 'fr' } }")).Contains("datos.invalidos"), "idiomaRechazaFr", "fr debía rechazarse");
            Chequear(orquestador.Idioma == "en", "idiomaSigue", "Idioma: " + orquestador.Idioma);
            await Accion(992, "general.guardar", "{ general: { idioma: null } }");
            Chequear(orquestador.Idioma == "es" && orquestador.Ajustes.General.Idioma is null, "idiomaVuelveAlDelSistema", "Idioma: " + orquestador.Idioma);

            // Pausa desde la interfaz: la misma pausa manual de la bandeja.
            Chequear((await Accion(993, "pausa.cambiar", "{ pausado: true }")).Contains("\"pausado\":true") && orquestador.PausaManual, "pausaDesdeLaInterfaz", "PausaManual: " + orquestador.PausaManual);
            orquestador.AlternarPausa();
            Chequear(!orquestador.PausaManual, "pausaCompartidaConLaBandeja", "AlternarPausa no la sacó de la pausa");
            // El estado trae la pausa del sistema (pausado) además de la manual.
            Chequear(JsonSerializer.Serialize(EstadoUI.Construir(orquestador)).Contains("\"pausado\":false"), "estadoTraePausado", "el estado no trae pausado");
            Chequear((await Accion(994, "pausa.cambiar", "{ pausado: 'si' }")).Contains("datos.invalidos"), "pausaRechazaTipos", "pausado como texto debía rechazarse");
        }

        ventana.Close();
        return (ok, fallas);
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassNameW(nint hwnd, System.Text.StringBuilder nombre, int max);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint hwnd, out uint pid);

    private static string Describir(nint hwnd)
    {
        var nombre = new System.Text.StringBuilder(64);
        GetClassNameW(hwnd, nombre, 64);
        GetWindowThreadProcessId(hwnd, out var pid);
        return nombre + " pid " + pid + (pid == Environment.ProcessId ? " (propio)" : "");
    }

    private static string[] LeerRegistro(Rutas rutas)
    {
        try { return File.ReadAllLines(Path.Combine(rutas.Registro, "wildwall.log")).TakeLast(5).ToArray(); }
        catch (IOException) { return []; }
    }

    /// <summary>La carpeta con web\ y assets\: la del exe de la app (se copian al compilar) o, si no, la de las fuentes.</summary>
    private static string RaizApp()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        for (; d is not null; d = d.Parent)
        {
            if (File.Exists(Path.Combine(d.FullName, "web", "ui", "index.html")) && Directory.Exists(Path.Combine(d.FullName, "assets"))) return d.FullName;
        }
        return AppContext.BaseDirectory;
    }
}
