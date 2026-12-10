namespace Wildwall.Contratos;

/// <summary>Todo en el hilo de UI; los eventos se disparan en el hilo de UI.</summary>
public interface IEscritorio : IDisposable
{
    void Iniciar();
    IReadOnlyList<Lienzo> Lienzos { get; }
    /// <summary>Cambió la configuración de monitores o se reinició el Explorador: rehacer las vistas.</summary>
    event Action? LienzosCambiaron;
    event Action<string, IReadOnlyList<Rect>>? IconosCambiaron;
    event Action<string, IReadOnlyList<Rect>>? VentanasCambiaron;
    event Action<string, bool>? PausaCambio;
    event Action<string, int, int, bool>? Puntero;
    event Action<string, int, int>? Clic;
    event Action<float>? Sonido;
    event Action<bool>? AhorroCambio;
    /// <summary>Hay una ventana en el bucle de mover o cambiar tamaño; solo cuando cambia. Vuelve a false si pasan 30 s sin el fin.</summary>
    event Action<bool>? ArrastreCambio;
    /// <summary>Se apretó o se soltó el botón principal sobre el escritorio (se puede estar arrastrando un ícono); solo cuando cambia.</summary>
    event Action<bool>? ArrastreIconoCambio;
    bool Pausado(string idMonitor);
    IReadOnlyList<Rect> Iconos(string idMonitor);
    IReadOnlyList<Rect> Ventanas(string idMonitor);
    bool EnAhorro { get; }
    bool Arrastrando { get; }
    bool ArrastrandoIcono { get; }
    bool LeerPuntero { get; set; }
    bool LeerSonido { get; set; }
    /// <summary>Destruye los lienzos y deja el fondo de Windows como estaba.</summary>
    void Restaurar();
}
