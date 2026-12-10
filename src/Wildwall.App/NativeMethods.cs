using System.Runtime.InteropServices;

namespace Wildwall.App;

internal static partial class NativeMethods
{
    [LibraryImport("user32.dll")]
    internal static partial nint GetForegroundWindow();

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool SetForegroundWindow(nint hwnd);

    [LibraryImport("user32.dll")]
    internal static partial uint GetWindowThreadProcessId(nint hwnd, out uint idProceso);

    [LibraryImport("dwmapi.dll")]
    internal static partial int DwmSetWindowAttribute(nint hwnd, int atributo, ref int valor, int tamano);

    [StructLayout(LayoutKind.Sequential)]
    internal struct Marco { public int Izquierda, Arriba, Derecha, Abajo; }

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool AdjustWindowRectExForDpi(ref Marco rect, uint estilo, [MarshalAs(UnmanagedType.Bool)] bool menu, uint estiloEx, uint dpi);

    /// <summary>Tamaño de la ventana (con borde y barra de título) para un área cliente dada, con los bordes del DPI pedido.</summary>
    internal static System.Drawing.Size VentanaParaCliente(System.Drawing.Size cliente, int estilo, int estiloEx, int dpi)
    {
        var m = new Marco { Derecha = cliente.Width, Abajo = cliente.Height };
        return AdjustWindowRectExForDpi(ref m, (uint)estilo, false, (uint)estiloEx, (uint)dpi)
            ? new System.Drawing.Size(m.Derecha - m.Izquierda, m.Abajo - m.Arriba)
            : cliente;
    }

    private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;

    /// <summary>¿La ventana es de este proceso?</summary>
    internal static bool EsNuestra(nint hwnd)
    {
        if (hwnd == 0) return false;
        GetWindowThreadProcessId(hwnd, out var pid);
        return pid == (uint)Environment.ProcessId;
    }

    /// <summary>Guardia de foco: WebView2 puede robar el foco al crearse o navegar; si la ventana de adelante antes no era nuestra, se la devuelve.</summary>
    internal readonly struct GuardiaFoco
    {
        private readonly nint _previa;
        private GuardiaFoco(nint previa) => _previa = previa;
        public static GuardiaFoco Iniciar() => new(GetForegroundWindow());

        public void Devolver()
        {
            if (_previa != 0 && !EsNuestra(_previa) && EsNuestra(GetForegroundWindow())) SetForegroundWindow(_previa);
        }
    }

    internal static void BarraOscura(nint hwnd)
    {
        var uno = 1;
        DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ref uno, sizeof(int));
    }
}
