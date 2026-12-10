using System.Runtime.InteropServices;
using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>
/// Lee la posición de los íconos del escritorio por COM del shell (IFolderView), sin tocar la memoria del Explorador.
/// Del ícono solo se pide su posición: el PIDL se pasa tal cual a GetItemPosition y se libera; no se lee ningún nombre.
/// Usar siempre desde el mismo hilo STA.
/// </summary>
internal sealed class SesionIconos : IDisposable
{
    const int TopeLeidos = 2000;
    IFolderView? vista;

    /// <summary>Rects en pantalla virtual; vacía si los íconos están ocultos; null si no se pudo leer.</summary>
    public List<Rect>? Leer()
    {
        var lista = Enganche.BuscarLista();
        if (lista == 0) return null;
        if (!Win32.IsWindowVisible(lista)) return [];
        try
        {
            vista ??= ObtenerVista();
            if (vista == null) return null;
            vista.ItemCount(ClasesCom.SVGIO_ALLVIEW, out int cantidad);
            var espacio = new POINT();
            vista.GetSpacing(ref espacio);
            int tamano = 0;
            if (vista is IFolderView2 v2 && v2.GetViewModeAndIconSize(out _, out var t) == 0) tamano = t;
            int ancho = Math.Max(espacio.X, tamano), alto = Math.Max(espacio.Y, tamano);
            if (ancho <= 0 || alto <= 0) ancho = alto = 64;

            var res = new List<Rect>(Math.Min(cantidad, TopeLeidos));
            for (int i = 0; i < cantidad && i < TopeLeidos; i++)
            {
                vista.Item(i, out var pidl);
                POINT p;
                try { vista.GetItemPosition(pidl, out p); }
                finally { Marshal.FreeCoTaskMem(pidl); }
                Win32.ClientToScreen(lista, ref p);
                res.Add(new Rect(p.X, p.Y, ancho, alto));
            }
            return res;
        }
        catch (Exception e) when (e is COMException or InvalidCastException or InvalidComObjectException)
        {
            Soltar();   // el Explorador se reinició o cambió la vista: se vuelve a pedir la próxima vez
            return null;
        }
    }

    static IFolderView? ObtenerVista()
    {
        object? ventanas = null, despacho = null, navegador = null, vistaShell = null;
        try
        {
            ventanas = ClasesCom.Crear(ClasesCom.ShellWindows);
            object lugar = ClasesCom.CSIDL_DESKTOP, raiz = null!;
            if (((IShellWindows)ventanas).FindWindowSW(ref lugar, ref raiz, ClasesCom.SWC_DESKTOP, out _, ClasesCom.SWFO_NEEDDISPATCH, out despacho) != 0
                || despacho == null) return null;
            var servicio = ClasesCom.SID_STopLevelBrowser;
            var iid = ClasesCom.IID_IShellBrowser;
            if (((IProveedorServicios)despacho).QueryService(ref servicio, ref iid, out navegador) != 0 || navegador == null) return null;
            if (((IShellBrowser)navegador).QueryActiveShellView(out vistaShell) != 0 || vistaShell == null) return null;
            var vista = (IFolderView)vistaShell;
            vistaShell = null;   // queda viva como vista
            return vista;
        }
        finally
        {
            ClasesCom.Soltar(vistaShell);
            ClasesCom.Soltar(navegador);
            ClasesCom.Soltar(despacho);
            ClasesCom.Soltar(ventanas);
        }
    }

    void Soltar()
    {
        try { ClasesCom.Soltar(vista); } catch (Exception) { /* el objeto remoto ya no existe */ }
        vista = null;
    }

    public void Dispose() => Soltar();
}

/// <summary>Hilo STA propio para la sesión de íconos: si el Explorador se traba, la interfaz no.</summary>
internal sealed class LectorIconos : IDisposable
{
    readonly Thread hilo;
    readonly AutoResetEvent pedido = new(false);
    readonly Action<List<Rect>?> alLeer;
    volatile bool fin;

    /// <param name="alLeer">Se llama en el hilo del lector: quien lo usa lo pasa al hilo de UI.</param>
    public LectorIconos(Action<List<Rect>?> alLeer)
    {
        this.alLeer = alLeer;
        hilo = new Thread(Bucle) { IsBackground = true, Name = "Wildwall.Iconos" };
        hilo.SetApartmentState(ApartmentState.STA);
        hilo.Start();
    }

    /// <summary>Pide una lectura. Varios pedidos mientras lee se juntan en uno.</summary>
    public void Pedir() { if (!fin) pedido.Set(); }

    void Bucle()
    {
        using var sesion = new SesionIconos();
        while (true)
        {
            pedido.WaitOne();
            if (fin) break;
            alLeer(sesion.Leer());
        }
    }

    public void Dispose()
    {
        if (fin) return;
        fin = true;
        pedido.Set();
        hilo.Join(2000);   // si el Explorador está trabado, el hilo de fondo muere con el proceso
        if (!hilo.IsAlive) pedido.Dispose();
    }
}
