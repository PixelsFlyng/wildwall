using Timer = System.Windows.Forms.Timer;

namespace Wildwall.App;

/// <summary>Agrupa pedidos: la acción corre una sola vez, N ms después del último pedido (hilo de UI).</summary>
public sealed class Diferido : IDisposable
{
    private readonly Timer _timer;
    private readonly Action _accion;

    public Diferido(int ms, Action accion)
    {
        _accion = accion;
        _timer = new Timer { Interval = ms };
        _timer.Tick += (_, _) => { _timer.Stop(); _accion(); };
    }

    public void Pedir()
    {
        _timer.Stop();
        _timer.Start();
    }

    /// <summary>Si había un pedido pendiente, lo corre ya.</summary>
    public void Vaciar()
    {
        if (!_timer.Enabled) return;
        _timer.Stop();
        _accion();
    }

    public void Dispose() => _timer.Dispose();
}
