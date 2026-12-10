using Microsoft.Win32;
using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;
using Temporizador = System.Windows.Forms.Timer;

namespace Wildwall.Escritorio;

/// <summary>
/// El escritorio de Windows para Wildwall: un lienzo por monitor detrás de los íconos, y lo que pasa encima
/// (íconos, ventanas, pausa, puntero, clic, sonido y energía). Todo en el hilo de UI; los eventos se disparan ahí.
/// Solo lee rectángulos: nunca nombres de archivos, títulos de ventanas ni ids de hardware.
/// </summary>
public sealed partial class Escritorio(string carpetaOriginal, IRegistro registro) : IEscritorio
{
    SynchronizationContext? contexto;
    int hiloUi = Environment.CurrentManagedThreadId;
    bool iniciado, detenido;
    int restaurado;

    List<MonitorNativo> monitores = [];
    Rect[] limites = [];
    string firma = "";
    Enganche? enganche;
    volatile LienzoNativo[] nativos = [];
    IReadOnlyList<Lienzo> lienzos = [];

    VentanaMensajes? mensajes;
    readonly Temporizador vigilancia = new() { Interval = 2000 };
    readonly Temporizador rehacer = new() { Interval = 1500 };

    public event Action? LienzosCambiaron;
    public event Action<string, IReadOnlyList<Rect>>? IconosCambiaron;
    public event Action<string, IReadOnlyList<Rect>>? VentanasCambiaron;
    public event Action<string, bool>? PausaCambio;
    public event Action<string, int, int, bool>? Puntero;
    public event Action<string, int, int>? Clic;
    public event Action<float>? Sonido;
    public event Action<bool>? AhorroCambio;
    public event Action<bool>? ArrastreCambio;
    public event Action<bool>? ArrastreIconoCambio;

    public IReadOnlyList<Lienzo> Lienzos => lienzos;

    public void Iniciar()
    {
        if (iniciado) return;
        iniciado = true;
        contexto = SynchronizationContext.Current ?? new WindowsFormsSynchronizationContext();
        hiloUi = Environment.CurrentManagedThreadId;

        // Antes de enganchar: lo que muestra Windows ahora.
        try { FondoOriginal.Guardar(carpetaOriginal, registro); }
        catch (Exception e) { registro.Error($"No se pudo anotar el fondo original ({e.GetType().Name})."); }

        mensajes = new VentanaMensajes();
        mensajes.ExploradorReiniciado += () => Programar(rehacer);
        mensajes.PantallasCambiaron += () => Programar(rehacer);
        mensajes.SesionBloqueada += b => { bloqueada = b; SondearVentanas(); };
        mensajes.PantallaApagada += b => { apagada = b; SondearVentanas(); };
        mensajes.Crear();

        vigilancia.Tick += (_, _) => Vigilar();
        rehacer.Tick += (_, _) => { rehacer.Stop(); Enganchar(avisar: true); };
        IniciarLecturas();
        Enganchar(avisar: false);
        vigilancia.Start();
    }

    /// <summary>Rehace el enganche y los lienzos. Con <paramref name="avisar"/>, dispara LienzosCambiaron.</summary>
    void Enganchar(bool avisar)
    {
        if (detenido) return;
        DestruirLienzos();
        monitores = Monitores.Listar();
        limites = [.. monitores.Select(m => m.Info.Limites)];
        firma = Monitores.Firma();
        pausas.Reiniciar(monitores.Count);
        iconos.Limpiar();
        ventanas.Limpiar();

        enganche = Enganche.Buscar(levantar: true);
        if (enganche == null)
            registro.Error("No se encontró el escritorio del Explorador; se reintenta.");
        else
        {
            try
            {
                var creados = enganche.CrearLienzos(monitores);
                nativos = [.. creados];
                lienzos = [.. creados.Select(l => new Lienzo(l.Monitor, l.Handle))];
                registro.Info($"Escritorio enganchado ({(enganche.Moderno ? "moderno" : "clásico")}, {creados.Count} monitores).");
            }
            catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception)
            {
                registro.Error($"No se pudieron crear los lienzos ({e.GetType().Name}); se reintenta.");
                DestruirLienzos();
                enganche = null;
            }
        }
        lector.Lienzos = [.. nativos.Select(l => l.Handle)];
        EngancharIconos();
        SondearVentanas();
        lectorIconos?.Pedir();
        if (avisar) LienzosCambiaron?.Invoke();
    }

    /// <summary>Cada 2 s: si el Explorador se reinició, cambió la configuración de pantallas o se perdió un lienzo, rehace todo.</summary>
    void Vigilar()
    {
        if (detenido || rehacer.Enabled) return;
        if (enganche == null || !enganche.SigueVivo(nativos) || Monitores.Firma() != firma)
        {
            Enganchar(avisar: true);
            return;
        }
        enganche.Reordenar(nativos);
    }

    static void Programar(Temporizador t)
    {
        t.Stop();
        t.Start();
    }

    void DestruirLienzos()
    {
        var viejos = nativos;
        nativos = [];
        lienzos = [];
        foreach (var l in viejos)
            try { l.Destruir(); }
            catch (System.ComponentModel.Win32Exception) { /* el Explorador ya la había destruido */ }
    }

    public void Restaurar()
    {
        if (Interlocked.Exchange(ref restaurado, 1) == 1) return;
        detenido = true;
        var e = enganche;
        try
        {
            if (Environment.CurrentManagedThreadId == hiloUi)
            {
                DetenerTodo();
                DestruirLienzos();
            }
            else
            {
                // Desde otro hilo (excepción no controlada): que el hilo de UI las cierre; si murió, mueren con el proceso.
                foreach (var l in nativos) Win32.PostMessageW(l.Handle, Win32.WM_CLOSE, 0, 0);
            }
            if (e == null) return;
            const uint repintar = Win32.RDW_INVALIDATE | Win32.RDW_ERASE | Win32.RDW_ALLCHILDREN | Win32.RDW_UPDATENOW;
            Win32.RedrawWindow(e.Padre, 0, 0, repintar);
            if (e.WorkerW != 0) Win32.RedrawWindow(e.WorkerW, 0, 0, repintar);
            if (!e.Moderno) FondoOriginal.Reaplicar();
            registro.Info("Escritorio restaurado.");
        }
        catch (Exception ex)
        {
            try { registro.Error($"Al restaurar el escritorio: {ex.GetType().Name}."); } catch (Exception) { /* sin registro */ }
        }
    }

    void DetenerTodo()
    {
        vigilancia.Stop();
        rehacer.Stop();
        DetenerLecturas();
        try { SystemEvents.PowerModeChanged -= AlCambiarEnergia; } catch (Exception) { /* sin SystemEvents */ }
    }

    public void Dispose()
    {
        Restaurar();
        if (Environment.CurrentManagedThreadId != hiloUi) return;
        DetenerTodo();
        DestruirLienzos();
        vigilancia.Dispose();
        rehacer.Dispose();
        LiberarLecturas();
        mensajes?.Dispose();
        mensajes = null;
    }
}
