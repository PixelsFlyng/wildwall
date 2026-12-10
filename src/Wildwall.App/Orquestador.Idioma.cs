using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>Idioma efectivo en vivo y lo que la interfaz de ajustes muestra del rendimiento (V4).</summary>
public sealed partial class Orquestador
{
    private readonly string _idiomaSistema;
    private MedidorFps? _medidor;

    /// <summary>El efectivo: general.idioma, si no WILDWALL_IDIOMA, si no el de Windows (los dos últimos llegan por el constructor).</summary>
    public string Idioma { get; private set; }

    /// <summary>Cambió el idioma efectivo (bandeja y vistas se actualizan).</summary>
    public event Action<string>? IdiomaCambio;

    /// <summary>Los datos del evento "rendimiento"; solo mientras se mide.</summary>
    public event Action<DatosRendimiento>? RendimientoCambio;

    public int? Fps => _medidor?.Fps;

    private void ActualizarIdioma()
    {
        var nuevo = _ajustes.General.Idioma is "es" or "en" ? _ajustes.General.Idioma : _idiomaSistema;
        if (nuevo == Idioma) return;
        Idioma = nuevo;
        foreach (var v in _vistas.Values) v.Idioma(nuevo);
        IdiomaCambio?.Invoke(nuevo);
    }

    public bool EnAhorro => Rendimiento.EnAhorro(_ajustes.General, Escritorio.EnAhorro);

    /// <summary>Pausa manual, o todos los monitores en pausa (ventana maximizada, pantalla completa, sesión bloqueada).</summary>
    public bool TodoPausado => PausaManual || (Escritorio.Lienzos.Count > 0 && Escritorio.Lienzos.All(l => Escritorio.Pausado(l.Monitor.Id)));

    public DatosRendimiento DatosDeRendimiento(int? fps) => new(fps, EnAhorro, TodoPausado);

    /// <summary>Empieza a medir los fps (la ventana de ajustes se abrió).</summary>
    public void IniciarMedicion()
    {
        if (_cerrado) return;
        if (_medidor is null)
        {
            _medidor = new MedidorFps(this);
            _medidor.Cambio += d => RendimientoCambio?.Invoke(d);
        }
        _medidor.Iniciar();
    }

    public void DetenerMedicion() => _medidor?.Detener();
}
