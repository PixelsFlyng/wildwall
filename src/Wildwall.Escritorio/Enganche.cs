using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>
/// Dónde se cuelgan los lienzos para quedar detrás de los íconos.
/// Moderno (Windows 11 24H2 y posteriores): Progman tiene de hijos a SHELLDLL_DefView y a WorkerW; el lienzo va entre los dos.
/// Clásico: el lienzo va dentro del WorkerW que sigue a la ventana que contiene SHELLDLL_DefView.
/// </summary>
internal sealed class Enganche
{
    const uint MensajeLevantar = 0x052C;

    public bool Moderno { get; private init; }
    public nint Progman { get; private init; }
    public nint DefView { get; private init; }
    public nint Lista { get; private init; }
    /// <summary>Padre de los lienzos.</summary>
    public nint Padre { get; private init; }
    /// <summary>Solo en el modo moderno: el WorkerW que va debajo de los lienzos (0 si no apareció).</summary>
    public nint WorkerW { get; private set; }

    /// <summary>Busca el escritorio y, si <paramref name="levantar"/>, le manda 0x052C para que cree su WorkerW. null si el escritorio no está listo.</summary>
    public static Enganche? Buscar(bool levantar)
    {
        var progman = Win32.FindWindowW("Progman", null);
        if (progman == 0) return null;
        if (levantar) Win32.SendMessageTimeoutW(progman, MensajeLevantar, 0xD, 0x1, 0, 1000, out _);

        for (int intento = 0; intento < 10; intento++)
        {
            var defEnProgman = Win32.FindWindowExW(progman, 0, "SHELLDLL_DefView", null);
            var workerEnProgman = Win32.FindWindowExW(progman, 0, "WorkerW", null);
            if (defEnProgman != 0 && workerEnProgman != 0)
                return new Enganche { Moderno = true, Progman = progman, DefView = defEnProgman, Lista = ListaDe(defEnProgman), Padre = progman, WorkerW = workerEnProgman };

            var (duena, defView) = BuscarDuenaDeDefView();
            if (duena != 0 && duena != progman)
            {
                var worker = Win32.FindWindowExW(0, duena, "WorkerW", null);
                if (worker != 0)
                    return new Enganche { Progman = progman, DefView = defView, Lista = ListaDe(defView), Padre = worker };
            }
            if (!levantar) break;
            Thread.Sleep(50);   // el Explorador crea el WorkerW al rato del mensaje
        }

        // Sin WorkerW: el lienzo va igual justo debajo de SHELLDLL_DefView, en la ventana que lo contiene.
        var (padre, dv) = BuscarDuenaDeDefView();
        if (padre == 0) return null;
        return new Enganche { Moderno = true, Progman = progman, DefView = dv, Lista = ListaDe(dv), Padre = padre };
    }

    /// <summary>El SysListView32 del escritorio (lo usa también el hilo de íconos).</summary>
    public static nint BuscarLista()
    {
        var progman = Win32.FindWindowW("Progman", null);
        var dv = progman != 0 ? Win32.FindWindowExW(progman, 0, "SHELLDLL_DefView", null) : 0;
        if (dv == 0) dv = BuscarDuenaDeDefView().defView;
        return ListaDe(dv);
    }

    static nint ListaDe(nint defView) => defView == 0 ? 0 : Win32.FindWindowExW(defView, 0, "SysListView32", null);

    /// <summary>La ventana de nivel superior que contiene SHELLDLL_DefView (Progman o un WorkerW).</summary>
    public static (nint duena, nint defView) BuscarDuenaDeDefView()
    {
        nint duena = 0, defView = 0;
        Win32.EnumWindows((h, _) =>
        {
            var dv = Win32.FindWindowExW(h, 0, "SHELLDLL_DefView", null);
            if (dv == 0) return true;
            duena = h; defView = dv;
            return false;
        }, 0);
        return (duena, defView);
    }

    /// <summary>Un lienzo por monitor, ubicado en coordenadas del padre y, en el modo moderno, entre DefView y WorkerW.</summary>
    public List<LienzoNativo> CrearLienzos(IReadOnlyList<MonitorNativo> monitores)
    {
        var res = new List<LienzoNativo>(monitores.Count);
        foreach (var m in monitores)
        {
            var l = m.Info.Limites;
            var r = new RECT { Left = l.X, Top = l.Y, Right = l.X + l.W, Bottom = l.Y + l.H };
            Win32.MapWindowPoints(0, Padre, ref r, 2);
            var lienzo = new LienzoNativo(m.Info);
            lienzo.Crear(Padre, new Rect(r.Left, r.Top, l.W, l.H), capas: Moderno);
            res.Add(lienzo);
        }
        if (Moderno) Ordenar(res);
        foreach (var l in res) Win32.ShowWindow(l.Handle, Win32.SW_SHOWNA);
        return res;
    }

    void Ordenar(IReadOnlyList<LienzoNativo> lienzos)
    {
        const uint banderas = Win32.SWP_NOACTIVATE | Win32.SWP_NOMOVE | Win32.SWP_NOSIZE;
        var arriba = DefView;
        foreach (var l in lienzos)
        {
            Win32.SetWindowPos(l.Handle, arriba, 0, 0, 0, 0, banderas);
            arriba = l.Handle;
        }
        if (WorkerW != 0) Win32.SetWindowPos(WorkerW, arriba, 0, 0, 0, 0, banderas);
    }

    /// <summary>false si el Explorador se reinició o se perdió algún lienzo: hay que rehacer todo.</summary>
    public bool SigueVivo(IReadOnlyList<LienzoNativo> lienzos)
    {
        if (!Win32.IsWindow(Progman) || !Win32.IsWindow(Padre) || !Win32.IsWindow(DefView)) return false;
        foreach (var l in lienzos)
            if (!Win32.IsWindow(l.Handle)) return false;
        return true;
    }

    /// <summary>Modo moderno: si el Explorador cambió su WorkerW o el orden, lo vuelve a poner debajo de los lienzos.</summary>
    public void Reordenar(IReadOnlyList<LienzoNativo> lienzos)
    {
        if (!Moderno || lienzos.Count == 0 || Padre != Progman) return;
        var worker = Win32.FindWindowExW(Progman, 0, "WorkerW", null);
        bool enOrden = worker == WorkerW;
        var anterior = DefView;
        foreach (var l in lienzos)
        {
            enOrden &= Win32.GetWindow(anterior, Win32.GW_HWNDNEXT) == l.Handle;
            anterior = l.Handle;
        }
        if (worker != 0) enOrden &= Win32.GetWindow(anterior, Win32.GW_HWNDNEXT) == worker;
        if (enOrden) return;
        WorkerW = worker;
        Ordenar(lienzos);
    }
}
