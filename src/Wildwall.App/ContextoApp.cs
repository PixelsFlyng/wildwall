using Microsoft.Web.WebView2.Core;
using Wildwall.Contratos;
using Wildwall.Datos;
using EscritorioWin = Wildwall.Escritorio.Escritorio;

namespace Wildwall.App;

/// <summary>Arma todo (datos, entorno WebView2, escritorio, orquestador, bandeja) y vive mientras la app corre.</summary>
public sealed class ContextoApp : ApplicationContext
{
    private readonly System.Windows.Forms.Control _invocador = new();
    private readonly string[] _args;
    private IRegistro? _registro;
    private Orquestador? _orquestador;
    private Bandeja? _bandeja;
    private VentanaAjustes? _ajustes;
    private bool _cerrando;

    public ContextoApp(string[] args, EventWaitHandle eventoAbrir)
    {
        _args = args;
        _ = _invocador.Handle;
        // La segunda instancia señala este evento (sin datos) para que se abran los ajustes.
        ThreadPool.RegisterWaitForSingleObject(eventoAbrir, (_, _) => _invocador.BeginInvoke(AbrirAjustes), null, Timeout.Infinite, false);
        Application.ThreadException += (_, e) => Fallar(e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Fallar(e.ExceptionObject as Exception);
        _invocador.BeginInvoke(Iniciar);
    }

    private async void Iniciar()
    {
        try { await IniciarAsync(); }
        catch (Exception ex) { Fallar(ex); }
    }

    private async Task IniciarAsync()
    {
        var rutas = Rutas.Crear();
        _registro = new Registro(rutas);
        var biblioteca = new Biblioteca(rutas, _registro);
        var repositorio = new RepositorioAjustes(rutas, biblioteca, _registro);
        var arranque = new Arranque();
        var exe = Environment.ProcessPath ?? "";
        arranque.Reparar(exe);
        var primeraVez = !File.Exists(Path.Combine(rutas.Datos, "ajustes.json"));
        var idioma = Idioma.Actual();

        CoreWebView2Environment entorno;
        try { entorno = await Blindaje.CrearEntornoAsync(rutas.WebView); }
        catch (WebView2RuntimeNotFoundException)
        {
            _registro.Error("Falta el runtime de WebView2.");
            MessageBox.Show(idioma == "es" ? "Wildwall necesita Microsoft Edge WebView2 Runtime. Instalalo desde la página de Microsoft y volvé a abrir Wildwall."
                : "Wildwall needs the Microsoft Edge WebView2 Runtime. Install it from Microsoft's website and open Wildwall again.", "Wildwall");
            ExitThread();
            return;
        }

        var politica = new PoliticaRecursos(rutas.Web, rutas.Assets, biblioteca.RutaArchivo, id => biblioteca.Buscar(id) is not null);
        var servidor = new ServidorRecursos(entorno, politica);
        var escritorio = new EscritorioWin(rutas.Original, _registro);
        _orquestador = new Orquestador(rutas, _registro, biblioteca, repositorio, arranque, escritorio, entorno, servidor, idioma);
        _bandeja = new Bandeja(_orquestador, AbrirAjustes, Salir);
        _orquestador.Aviso += clave => _bandeja?.Globo(clave);
        await _orquestador.IniciarAsync();
        _registro.Info("Wildwall iniciado.");

        if (primeraVez && !_args.Contains("--arranque"))
        {
            _bandeja.Globo("bandeja.globo");
            AbrirAjustes();
        }
    }

    private void AbrirAjustes()
    {
        if (_orquestador is null || _cerrando) return;
        if (_ajustes is { IsDisposed: false }) { _ajustes.Traer(); return; }
        _ajustes = new VentanaAjustes(_orquestador);
        _ajustes.FormClosed += (_, _) => _ajustes = null;
        _ajustes.Show();
    }

    /// <summary>Salir: restaura el fondo de Windows, cierra las vistas, guarda lo pendiente y saca el ícono.</summary>
    private void Salir()
    {
        if (_cerrando) return;
        _cerrando = true;
        _ajustes?.Close();
        _orquestador?.Dispose();
        _orquestador?.Escritorio.Dispose();
        _bandeja?.Dispose();
        ExitThread();
    }

    /// <summary>Excepción no controlada: se registra (sin traza al usuario), vuelve el fondo de Windows y se sale.</summary>
    private void Fallar(Exception? ex)
    {
        try { _registro?.Error("Error no controlado: " + (ex?.GetType().Name ?? "desconocido")); } catch (IOException) { }
        try { _orquestador?.Escritorio.Restaurar(); } catch (Exception) { /* ya estamos saliendo por un error */ }
        if (!_cerrando) Environment.Exit(1);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _invocador.Dispose();
        base.Dispose(disposing);
    }
}
