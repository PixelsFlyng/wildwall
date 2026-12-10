using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>Ventana hija detrás de los íconos donde M3 pone la vista del fondo. Nunca se activa.</summary>
internal sealed class LienzoNativo(InfoMonitor monitor) : NativeWindow
{
    public InfoMonitor Monitor { get; } = monitor;

    /// <param name="padre">Progman (moderno) o el WorkerW (clásico).</param>
    /// <param name="local">Posición en coordenadas cliente del padre y tamaño del monitor.</param>
    /// <param name="capas">Moderno: WS_EX_LAYERED opaco, para que el Explorador la componga debajo de los íconos.</param>
    public void Crear(nint padre, Rect local, bool capas)
    {
        // Se crea como popup oculta y después pasa a hija (lo que pide SetParent para cambiar de padre).
        var cp = new CreateParams
        {
            X = local.X, Y = local.Y, Width = local.W, Height = local.H,
            Style = unchecked((int)(Win32.WS_POPUP | Win32.WS_CLIPCHILDREN)),
            ExStyle = (int)(Win32.WS_EX_NOACTIVATE | Win32.WS_EX_TOOLWINDOW | Win32.WS_EX_NOPARENTNOTIFY | (capas ? Win32.WS_EX_LAYERED : 0)),
        };
        CreateHandle(cp);
        if (capas) Win32.SetLayeredWindowAttributes(Handle, 0, 255, Win32.LWA_ALPHA);
        Win32.FijarEstilo(Handle, Win32.GWL_STYLE, Win32.WS_CHILD | Win32.WS_CLIPCHILDREN | Win32.WS_CLIPSIBLINGS);
        if (Win32.SetParent(Handle, padre) == 0)
        {
            DestroyHandle();
            throw new InvalidOperationException("No se pudo colgar el lienzo del escritorio.");
        }
        Win32.SetWindowPos(Handle, 0, local.X, local.Y, local.W, local.H,
            Win32.SWP_NOACTIVATE | Win32.SWP_NOZORDER | Win32.SWP_FRAMECHANGED);
    }

    public void Destruir()
    {
        if (Handle != 0) DestroyHandle();
    }

    protected override void WndProc(ref Message m)
    {
        switch (m.Msg)
        {
            case Win32.WM_MOUSEACTIVATE:
                m.Result = Win32.MA_NOACTIVATE;
                return;
            case Win32.WM_ERASEBKGND:
                // Negro hasta que la vista del fondo dibuje encima.
                if (Win32.GetClientRect(Handle, out var r)) Win32.FillRect(m.WParam, ref r, Win32.GetStockObject(4));
                m.Result = 1;
                return;
        }
        base.WndProc(ref m);
    }
}
