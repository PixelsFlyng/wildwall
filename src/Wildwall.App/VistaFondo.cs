using System.Drawing;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>Una WebView por lienzo (monitor): corre el fondo y habla F2 con él. Todo en el hilo de UI.</summary>
public sealed class VistaFondo : IDisposable
{
    private readonly Orquestador _o;
    private readonly Lienzo _lienzo;
    private CoreWebView2Controller? _ctl;
    private CoreWebView2? _web;
    private ValidadorMensajes _validador;
    private PerfilVista _perfil = new(false, new HashSet<string>());
    private string _urlPermitida = "";
    private bool _iniciada, _pausado, _suspendida, _liberada;
    private int _generacion;
    private CancellationTokenSource? _pausaCts;
    private readonly Queue<DateTime> _caidas = new();
    private long _ultimoPuntero, _ultimoSonido;

    public string IdMonitor => _lienzo.Monitor.Id;
    public FondoInfo Fondo { get; private set; }
    public ConfigFondo Config { get; private set; }

    public VistaFondo(Orquestador o, Lienzo lienzo, FondoInfo fondo, ConfigFondo config)
    {
        _o = o;
        _lienzo = lienzo;
        Fondo = fondo;
        Config = config;
        _validador = NuevoValidador();
    }

    private ValidadorMensajes NuevoValidador() => new(() => Environment.TickCount64, _o.Registro.Error);

    public async Task IniciarAsync()
    {
        var foco = NativeMethods.GuardiaFoco.Iniciar();
        _ctl = await _o.Entorno.CreateCoreWebView2ControllerAsync(_lienzo.Hwnd);
        if (_liberada) { _ctl.Close(); return; }
        var limites = _lienzo.Monitor.Limites;
        _ctl.Bounds = new Rectangle(0, 0, limites.W, limites.H);
        _ctl.DefaultBackgroundColor = Color.Black;
        _ctl.IsVisible = true;
        _web = _ctl.CoreWebView2;
        await Blindaje.AplicarAsync(_web, true, url => url == _urlPermitida);
        _o.Servidor.Conectar(_web, () => _perfil);
        _web.NavigationStarting += (_, e) => { if (!e.Cancel) _iniciada = false; }; // el blindaje ya pudo cancelarla
        _web.WebMessageReceived += AlRecibir;
        _web.ProcessFailed += AlFallar;
        Navegar(Fondo);
        foco.Devolver();
    }

    private void Navegar(FondoInfo fondo)
    {
        if (_web is null) return;
        var foco = NativeMethods.GuardiaFoco.Iniciar();
        Fondo = fondo;
        _perfil = new PerfilVista(false, Raices(fondo));
        _urlPermitida = "https://" + PoliticaRecursos.HostFondos + "/" + fondo.Entrada;
        _validador = NuevoValidador();
        _web.Navigate(_urlPermitida);
        foco.Devolver();
    }

    private static HashSet<string> Raices(FondoInfo f)
    {
        var raices = new HashSet<string>(f.Raices) { "_sdk", "comun" };
        var primera = f.Entrada.Split('/')[0];
        if (primera.Length > 0) raices.Add(primera);
        // Los fondos de capas piden sus imágenes a "../u-xxxxxxxx/".
        if (f.Recursos is { } r) raices.Add(r.Trim('.', '/'));
        return raices;
    }

    // ---- hacia el fondo (F2) ----

    private void Enviar(object mensaje)
    {
        if (_web is null || _liberada || _suspendida) return;
        _web.PostWebMessageAsJson(JsonSerializer.Serialize(mensaje, Json.Opciones));
    }

    private void EnviarIniciar()
    {
        _iniciada = true;
        var l = _lienzo.Monitor.Limites;
        var (fps, calidad) = _o.RendimientoActual;
        var mensaje = new Dictionary<string, object?>
        {
            ["tipo"] = "iniciar", ["v"] = 2, ["modo"] = "escritorio", ["idioma"] = _o.Idioma,
            ["pantalla"] = new { ancho = l.W, alto = l.H, escala = _lienzo.Monitor.Escala },
            ["fpsMax"] = fps, ["calidad"] = calidad,
            ["config"] = Config, ["paletaNoche"] = _o.PaletaNoche(Fondo, Config),
            ["hora"] = _o.Hora,
            ["iconos"] = _o.Escritorio.Iconos(IdMonitor), ["ventanas"] = _o.Escritorio.Ventanas(IdMonitor),
        };
        if (Fondo.Manifiesto.Tipo == "capas" && _o.Biblioteca.LeerCapas(Fondo.Id) is { Ok: true, Valor: { } capas })
            mensaje["capas"] = capas;
        if (Fondo.Recursos is not null) mensaje["recursos"] = Fondo.Recursos;
        Enviar(mensaje);
        if (_pausado) Enviar(new { tipo = "pausa", pausado = true });
    }

    /// <summary>El mensaje `iconos` (W1): los rects y si el botón principal está apretado sobre el escritorio.</summary>
    public static object MensajeIconos(IReadOnlyList<Rect> rects, bool arrastrando) => new { tipo = "iconos", rects, arrastrando };

    public void Iconos(IReadOnlyList<Rect> rects, bool arrastrando) { if (_iniciada) Enviar(MensajeIconos(rects, arrastrando)); }
    public void Ventanas(IReadOnlyList<Rect> rects)
    {
        if (_iniciada) Enviar(new { tipo = "ventanas", rects, arrastrando = _o.Escritorio.Arrastrando });
    }

    /// <summary>El usuario cambió el idioma: el mensaje lo arma el host, con un valor que ya validó.</summary>
    public void Idioma(string idioma) { if (_iniciada && idioma is "es" or "en") Enviar(new { tipo = "idioma", idioma }); }

    public void Puntero(int x, int y, bool dentro)
    {
        if (!_iniciada || !Config.Reacciones.Puntero) return;
        var ahora = Environment.TickCount64;
        if (ahora - _ultimoPuntero < 33 && dentro) return;
        _ultimoPuntero = ahora;
        Enviar(new { tipo = "puntero", x, y, dentro });
    }

    public void Clic(int x, int y) { if (_iniciada && Config.Reacciones.Clic) Enviar(new { tipo = "clic", x, y }); }

    public void Sonido(float nivel)
    {
        if (!_iniciada || !Config.Reacciones.Sonido) return;
        var ahora = Environment.TickCount64;
        if (ahora - _ultimoSonido < 33) return;
        _ultimoSonido = ahora;
        Enviar(new { tipo = "sonido", nivel });
    }

    public void Hora(int minutos) { if (_iniciada && Config.Reacciones.Hora) Enviar(new { tipo = "hora", minutos }); }

    public void ActualizarConfig(ConfigFondo config)
    {
        var horaAntes = Config.Reacciones.Hora;
        Config = config;
        if (!_iniciada) return;
        Enviar(new Dictionary<string, object?> { ["tipo"] = "config", ["config"] = config, ["paletaNoche"] = _o.PaletaNoche(Fondo, config) });
        if (config.Reacciones.Hora && !horaAntes) Enviar(new { tipo = "hora", minutos = _o.Hora });
    }

    public void Capas(JsonNode capas) { if (_iniciada) Enviar(new { tipo = "capas", capas }); }

    public void Rendimiento(int fps, double calidad) { if (_iniciada) Enviar(new { tipo = "rendimiento", fpsMax = fps, calidad }); }

    /// <summary>Los fps que el SDK dejó en el DOM, o null (pausada, suspendida, sin respuesta en 500 ms o con algo que no es un entero 0..240).</summary>
    public async Task<int?> LeerFpsAsync()
    {
        if (_web is null || _liberada || _suspendida || _pausado || !_iniciada) return null;
        try
        {
            var lectura = _web.ExecuteScriptAsync(MedidorFps.Script);
            var primero = await Task.WhenAny(lectura, Task.Delay(MedidorFps.TopeMs));
            return primero == lectura ? MedidorFps.Parsear(await lectura) : null;
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException or ObjectDisposedException)
        {
            return null;
        }
    }

    // ---- pausa (C3) ----

    public void Pausar(bool pausado)
    {
        if (pausado == _pausado) return;
        _pausado = pausado;
        _pausaCts?.Cancel();
        if (pausado)
        {
            Enviar(new { tipo = "pausa", pausado = true });
            ArmarSuspension();
        }
        else
        {
            if (_suspendida) Despertar();
            Enviar(new { tipo = "pausa", pausado = false });
        }
    }

    private void ArmarSuspension()
    {
        _pausaCts?.Cancel();
        _pausaCts = new CancellationTokenSource();
        _ = SuspenderTrasAsync(_pausaCts.Token);
    }

    private async Task SuspenderTrasAsync(CancellationToken ct)
    {
        try
        {
            await Task.Delay(2000, ct);
            if (_web is null || _ctl is null || !_pausado || _liberada) return;
            _web.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
            _ctl.IsVisible = false;
            if (await _web.TrySuspendAsync()) _suspendida = true;
        }
        catch (TaskCanceledException) { }
        catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException or ObjectDisposedException)
        {
            _o.Registro.Error("No se pudo suspender una vista.");
        }
    }

    private void Despertar()
    {
        if (_web is null || _ctl is null) return;
        _web.Resume();
        _ctl.IsVisible = true;
        _web.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal;
        _suspendida = false;
        // Lo que pasó mientras dormía no le llegó: se lo mandamos de nuevo.
        if (!_iniciada) return;
        var (fps, calidad) = _o.RendimientoActual;
        Enviar(new Dictionary<string, object?> { ["tipo"] = "config", ["config"] = Config, ["paletaNoche"] = _o.PaletaNoche(Fondo, Config) });
        Enviar(new { tipo = "rendimiento", fpsMax = fps, calidad });
        Enviar(MensajeIconos(_o.Escritorio.Iconos(IdMonitor), _o.Escritorio.ArrastrandoIcono));
        Enviar(new { tipo = "ventanas", rects = _o.Escritorio.Ventanas(IdMonitor), arrastrando = _o.Escritorio.Arrastrando });
        Enviar(new { tipo = "idioma", idioma = _o.Idioma });
        if (Config.Reacciones.Hora) Enviar(new { tipo = "hora", minutos = _o.Hora });
    }

    // ---- cambio de fondo (C19) ----

    public async Task CambiarAsync(FondoInfo nuevo, ConfigFondo config)
    {
        var generacion = ++_generacion;
        if (_suspendida) Despertar();
        Enviar(new { tipo = "salir" });
        await Task.Delay(600);
        if (generacion != _generacion || _liberada) return;
        Config = config;
        Navegar(nuevo);
        if (_pausado) ArmarSuspension(); // sigue tapado: que vuelva a dormir
    }

    // ---- desde el fondo ----

    private void AlRecibir(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        string json;
        try { json = e.WebMessageAsJson; }
        catch (ArgumentException) { return; }
        var m = _validador.Validar(e.Source, json);
        switch (m.Tipo)
        {
            case TipoMensaje.Hola when !_iniciada: EnviarIniciar(); break;
            case TipoMensaje.Error: _o.Registro.Error("Fondo " + Fondo.Id + ": " + m.Texto); break;
        }
    }

    private void AlFallar(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        var tipo = e.ProcessFailedKind;
        if (tipo is not (CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive
            or CoreWebView2ProcessFailedKind.FrameRenderProcessExited)) { _o.Registro.Error("Falló un proceso de WebView2 (" + tipo + ")."); return; }
        var ahora = DateTime.UtcNow;
        _caidas.Enqueue(ahora);
        while (_caidas.Count > 0 && ahora - _caidas.Peek() > TimeSpan.FromMinutes(5)) _caidas.Dequeue();
        _o.Registro.Error("El fondo " + Fondo.Id + " dejó de responder (" + _caidas.Count + ").");
        if (_caidas.Count >= 3) { _o.FondoFallo(IdMonitor); return; }
        _suspendida = false;
        _web?.Reload();
    }

    public void Dispose()
    {
        _liberada = true;
        _pausaCts?.Cancel();
        try { _ctl?.Close(); } catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException or ObjectDisposedException) { }
        _ctl = null;
        _web = null;
    }
}
