using Microsoft.Web.WebView2.Core;
using Wildwall.Contratos;
using Timer = System.Windows.Forms.Timer;

namespace Wildwall.App;

/// <summary>Reparte los fondos entre los monitores y mantiene al día a cada vista: config, hora, rendimiento, pausa y rotación. Hilo de UI.</summary>
public sealed partial class Orquestador : IDisposable
{
    private readonly Dictionary<string, VistaFondo> _vistas = new();
    private readonly Dictionary<string, PlanRotacion> _planes = new();
    private readonly HashSet<string> _configSucia = new();
    private readonly Timer _relojHora = new();
    private readonly Timer _relojRotacion = new() { Interval = 15_000 };
    private readonly Diferido _guardar;
    private readonly Diferido _enviarConfig;
    private Ajustes _ajustes = null!;
    private int? _horaSimulada;
    private bool _rehaciendo, _otraVez, _cerrado;
    private (int Fps, double Calidad) _ultimoRendimiento;

    public IRegistro Registro { get; }
    public IRutas Rutas { get; }
    public IBiblioteca Biblioteca { get; }
    public IRepositorioAjustes Repositorio { get; }
    public IArranque Arranque { get; }
    public IEscritorio Escritorio { get; }
    public CoreWebView2Environment Entorno { get; }
    public ServidorRecursos Servidor { get; }
    public bool PausaManual { get; private set; }
    public Ajustes Ajustes => _ajustes;
    public int? HoraSimulada => _horaSimulada;

    /// <summary>Algo del estado cambió (la interfaz de ajustes lo vuelve a pedir).</summary>
    public event Action? Cambio;
    /// <summary>Un aviso al usuario: la clave de Textos.</summary>
    public event Action<string>? Aviso;

    public Orquestador(IRutas rutas, IRegistro registro, IBiblioteca biblioteca, IRepositorioAjustes repositorio, IArranque arranque,
        IEscritorio escritorio, CoreWebView2Environment entorno, ServidorRecursos servidor, string idioma)
    {
        Rutas = rutas; Registro = registro; Biblioteca = biblioteca; Repositorio = repositorio; Arranque = arranque;
        Escritorio = escritorio; Entorno = entorno; Servidor = servidor; _idiomaSistema = idioma; Idioma = idioma;
        _guardar = new Diferido(500, GuardarYa);
        _enviarConfig = new Diferido(50, EnviarConfigPendiente);
    }

    /// <summary>Hora del día en minutos (la simulada, si hay).</summary>
    public int Hora => _horaSimulada ?? (DateTime.Now.Hour * 60 + DateTime.Now.Minute);
    public (int Fps, double Calidad) RendimientoActual => Rendimiento.Calcular(_ajustes.General, Escritorio.EnAhorro);
    public bool Pausado(string idMonitor) => PausaManual || Escritorio.Pausado(idMonitor);
    public IReadOnlyCollection<VistaFondo> Vistas => _vistas.Values;

    public async Task IniciarAsync()
    {
        _ajustes = Repositorio.Cargar();
        ActualizarIdioma();
        Escritorio.LienzosCambiaron += AlCambiarLienzos;
        Escritorio.IconosCambiaron += (id, r) => { if (_vistas.TryGetValue(id, out var v)) v.Iconos(r, Escritorio.ArrastrandoIcono); };
        Escritorio.ArrastreIconoCambio += a => { foreach (var v in _vistas.Values) v.Iconos(Escritorio.Iconos(v.IdMonitor), a); };
        Escritorio.VentanasCambiaron += (id, r) => { if (_vistas.TryGetValue(id, out var v)) v.Ventanas(r); };
        Escritorio.ArrastreCambio += _ => { foreach (var v in _vistas.Values) v.Ventanas(Escritorio.Ventanas(v.IdMonitor)); };
        Escritorio.PausaCambio += (id, p) =>
        {
            if (_vistas.TryGetValue(id, out var v)) v.Pausar(p || PausaManual);
            ActualizarLecturas();
        };
        Escritorio.Puntero += (id, x, y, dentro) => { if (_vistas.TryGetValue(id, out var v)) v.Puntero(x, y, dentro); };
        Escritorio.Clic += (id, x, y) => { if (_vistas.TryGetValue(id, out var v)) v.Clic(x, y); };
        Escritorio.Sonido += nivel => { foreach (var v in _vistas.Values) v.Sonido(nivel); };
        Escritorio.AhorroCambio += _ => AplicarRendimiento();
        try { Escritorio.Iniciar(); }
        catch (Exception ex)
        {
            Registro.Error("El escritorio no se pudo enganchar: " + ex.GetType().Name);
            Aviso?.Invoke("aviso.sinEscritorio");
        }
        _ultimoRendimiento = RendimientoActual;
        await RehacerAsync();
        _relojHora.Tick += (_, _) => { AjustarRelojHora(); AvisarHora(); };
        AjustarRelojHora();
        _relojRotacion.Tick += (_, _) => Rotar();
        _relojRotacion.Start();
    }

    // ---- vistas ----

    private async void AlCambiarLienzos()
    {
        try { await RehacerAsync(); }
        catch (Exception ex) { Registro.Error("No se pudieron rehacer las vistas: " + ex.GetType().Name); }
    }

    private async Task RehacerAsync()
    {
        if (_cerrado) return;
        if (_rehaciendo) { _otraVez = true; return; }
        _rehaciendo = true;
        try
        {
            do
            {
                _otraVez = false;
                foreach (var v in _vistas.Values) v.Dispose();
                _vistas.Clear();
                var lienzos = Escritorio.Lienzos.ToList();
                AsegurarMonitores(lienzos);
                foreach (var l in lienzos)
                {
                    if (_cerrado) return;
                    var id = l.Monitor.Id;
                    var info = FondoDeMonitor(id);
                    var vista = new VistaFondo(this, l, info, ConfigActual(info.Id));
                    _vistas[id] = vista;
                    try { await vista.IniciarAsync(); vista.Pausar(Pausado(id)); }
                    catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException or ArgumentException)
                    {
                        Registro.Error("No se pudo crear la vista de un monitor: " + ex.GetType().Name);
                        vista.Dispose();
                        _vistas.Remove(id);
                    }
                }
                ActualizarLecturas();
                Cambio?.Invoke();
            } while (_otraVez && !_cerrado);
        }
        finally { _rehaciendo = false; }
    }

    private void AsegurarMonitores(IReadOnlyList<Lienzo> lienzos)
    {
        var monitores = new Dictionary<string, AjustesMonitor>(_ajustes.Monitores);
        var principal = lienzos.FirstOrDefault(l => l.Monitor.Principal)?.Monitor.Id;
        var porDefecto = principal is not null && monitores.TryGetValue(principal, out var p) && Biblioteca.Buscar(p.Fondo) is not null
            ? p.Fondo : Biblioteca.IdPorDefecto;
        var cambio = false;
        foreach (var l in lienzos)
            if (!monitores.ContainsKey(l.Monitor.Id))
            {
                monitores[l.Monitor.Id] = new AjustesMonitor(porDefecto, new Rotacion(false, [], 15));
                cambio = true;
            }
        if (cambio) { _ajustes = _ajustes with { Monitores = monitores }; _guardar.Pedir(); }
        foreach (var (id, m) in monitores)
        {
            if (!_planes.TryGetValue(id, out var plan)) _planes[id] = plan = new PlanRotacion();
            plan.Configurar(m.Rotacion, DateTime.Now);
        }
    }

    private FondoInfo FondoDeMonitor(string idMonitor)
    {
        var id = _ajustes.Monitores.TryGetValue(idMonitor, out var m) ? m.Fondo : Biblioteca.IdPorDefecto;
        return Biblioteca.Buscar(id) ?? Biblioteca.Buscar(Biblioteca.IdPorDefecto)
            ?? throw new InvalidOperationException("Falta el fondo por defecto.");
    }

    /// <summary>La config guardada del fondo; si es la primera vez, la por defecto (con semilla al azar) y se guarda.</summary>
    public ConfigFondo ConfigActual(string idFondo)
    {
        if (_ajustes.Fondos.TryGetValue(idFondo, out var c)) return Biblioteca.NormalizarConfig(idFondo, c);
        var nueva = Biblioteca.ConfigPorDefecto(idFondo);
        PonerConfig(idFondo, nueva);
        return nueva;
    }

    private void PonerConfig(string idFondo, ConfigFondo config)
    {
        var fondos = new Dictionary<string, ConfigFondo>(_ajustes.Fondos) { [idFondo] = config };
        _ajustes = _ajustes with { Fondos = fondos };
        _guardar.Pedir();
    }

    /// <summary>La paleta nocturna del manifiesto si la paleta elegida es una de las suyas; si no, null (el SDK la deriva).</summary>
    public IReadOnlyList<string>? PaletaNoche(FondoInfo fondo, ConfigFondo config)
    {
        foreach (var p in fondo.Manifiesto.Paletas)
            if (p.Noche is { Count: 5 } noche && p.Colores.Count == 5
                && p.Colores.Zip(config.Paleta).All(par => string.Equals(par.First, par.Second, StringComparison.OrdinalIgnoreCase)))
                return noche;
        return null;
    }

    private void ActualizarLecturas()
    {
        var activas = _vistas.Values.Where(v => !Pausado(v.IdMonitor)).ToList();
        Escritorio.LeerPuntero = activas.Any(v => v.Config.Reacciones.Puntero || v.Config.Reacciones.Clic);
        Escritorio.LeerSonido = activas.Any(v => v.Config.Reacciones.Sonido);
    }

    // ---- hora (C7) y rendimiento (C20) ----

    private void AjustarRelojHora()
    {
        var ahora = DateTime.Now;
        _relojHora.Stop();
        _relojHora.Interval = Math.Max(1000, (60 - ahora.Second) * 1000 - ahora.Millisecond + 50);
        _relojHora.Start();
    }

    private void AvisarHora()
    {
        if (_horaSimulada is not null) return;
        foreach (var v in _vistas.Values) v.Hora(Hora);
        Cambio?.Invoke();
    }

    private void AplicarRendimiento()
    {
        var actual = RendimientoActual;
        if (actual == _ultimoRendimiento) return;
        _ultimoRendimiento = actual;
        foreach (var v in _vistas.Values) v.Rendimiento(actual.Fps, actual.Calidad);
    }

    // ---- rotación (C19) ----

    private void Rotar()
    {
        foreach (var (id, vista) in _vistas.ToList())
        {
            if (!_planes.TryGetValue(id, out var plan)) continue;
            var siguiente = plan.Avanzar(DateTime.Now, Pausado(id), vista.Fondo.Id, f => Biblioteca.Buscar(f) is not null);
            if (siguiente is not null) PonerFondo(id, siguiente, reiniciarPlan: false);
        }
    }

    /// <summary>Cambia el fondo de un monitor (ajustes, plan y vista).</summary>
    private void PonerFondo(string idMonitor, string idFondo, bool reiniciarPlan)
    {
        if (Biblioteca.Buscar(idFondo) is not { } info || !_ajustes.Monitores.TryGetValue(idMonitor, out var actual)) return;
        var monitores = new Dictionary<string, AjustesMonitor>(_ajustes.Monitores) { [idMonitor] = actual with { Fondo = idFondo } };
        _ajustes = _ajustes with { Monitores = monitores };
        if (reiniciarPlan && _planes.TryGetValue(idMonitor, out var plan)) plan.Configurar(actual.Rotacion, DateTime.Now);
        if (_vistas.TryGetValue(idMonitor, out var vista) && vista.Fondo.Id != idFondo)
        {
            var config = ConfigActual(idFondo);
            _ = vista.CambiarAsync(info, config).ContinueWith(_ => ActualizarLecturas(), TaskScheduler.FromCurrentSynchronizationContext());
        }
        _guardar.Pedir();
        Cambio?.Invoke();
    }

    // ---- guardado ----

    private void GuardarYa()
    {
        var r = Repositorio.Guardar(_ajustes);
        if (!r.Ok) Registro.Error("No se pudieron guardar los ajustes (" + r.Error + ").");
    }

    private void EnviarConfigPendiente()
    {
        var ids = _configSucia.ToList();
        _configSucia.Clear();
        foreach (var v in _vistas.Values)
            if (ids.Contains(v.Fondo.Id)) v.ActualizarConfig(ConfigActual(v.Fondo.Id));
        ActualizarLecturas();
    }

    // ---- cierre ----

    /// <summary>Salir: primero el fondo de Windows, que es lo que importa, y después lo demás.</summary>
    public void Cerrar()
    {
        if (_cerrado) return;
        _cerrado = true;
        _relojHora.Stop();
        _relojRotacion.Stop();
        try { Escritorio.Restaurar(); }
        catch (Exception ex) { Registro.Error("Restaurar falló: " + ex.GetType().Name); }
        foreach (var v in _vistas.Values) v.Dispose();
        _vistas.Clear();
        _medidor?.Dispose();
        _guardar.Vaciar();
    }

    public void Dispose()
    {
        Cerrar();
        _relojHora.Dispose();
        _relojRotacion.Dispose();
        _guardar.Dispose();
        _enviarConfig.Dispose();
    }
}
