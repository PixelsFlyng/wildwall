using System.Runtime.InteropServices;

namespace Wildwall.Escritorio.Nativo;

[StructLayout(LayoutKind.Sequential)]
internal struct RECT { public int Left, Top, Right, Bottom; }

[StructLayout(LayoutKind.Sequential)]
internal struct POINT { public int X, Y; }

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
internal struct MONITORINFOEX
{
    public int cbSize;
    public RECT rcMonitor;
    public RECT rcWork;
    public uint dwFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string szDevice;
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
internal struct DISPLAY_DEVICE
{
    public int cb;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
    public int StateFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
}

[StructLayout(LayoutKind.Sequential)]
internal struct SYSTEM_POWER_STATUS
{
    public byte ACLineStatus, BatteryFlag, BatteryLifePercent, SystemStatusFlag;
    public int BatteryLifeTime, BatteryFullLifeTime;
}

internal delegate bool EnumWindowsProc(nint hwnd, nint datos);
internal delegate bool MonitorEnumProc(nint monitor, nint hdc, ref RECT rect, nint datos);
internal delegate void WinEventProc(nint gancho, uint evento, nint hwnd, int idObjeto, int idHijo, uint hilo, uint tiempo);

/// <summary>Declaraciones de Win32 que usa el módulo. Nada lee títulos de ventanas.</summary>
internal static class Win32
{
    public const uint WS_CHILD = 0x40000000, WS_POPUP = 0x80000000, WS_CLIPCHILDREN = 0x02000000, WS_CLIPSIBLINGS = 0x04000000;
    public const uint WS_EX_NOACTIVATE = 0x08000000, WS_EX_TOOLWINDOW = 0x80, WS_EX_LAYERED = 0x80000, WS_EX_NOPARENTNOTIFY = 0x4;
    public const int GWL_STYLE = -16, GWL_EXSTYLE = -20;
    public const uint SWP_NOSIZE = 0x1, SWP_NOMOVE = 0x2, SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10, SWP_FRAMECHANGED = 0x20;
    public const int SW_SHOWNA = 8;
    public const uint LWA_ALPHA = 0x2;
    public const uint RDW_INVALIDATE = 0x1, RDW_ERASE = 0x4, RDW_ALLCHILDREN = 0x80, RDW_UPDATENOW = 0x100;
    public const uint GW_HWNDNEXT = 2, GA_PARENT = 1;
    public const int WM_ERASEBKGND = 0x14, WM_MOUSEACTIVATE = 0x21, WM_CLOSE = 0x10, WM_DISPLAYCHANGE = 0x7E;
    public const int WM_POWERBROADCAST = 0x218, WM_WTSSESSION_CHANGE = 0x2B1, WM_DPICHANGED = 0x2E0;
    public const int MA_NOACTIVATE = 3, PBT_POWERSETTINGCHANGE = 0x8013;
    public const int WTS_CONSOLE_CONNECT = 1, WTS_CONSOLE_DISCONNECT = 2, WTS_SESSION_LOCK = 7, WTS_SESSION_UNLOCK = 8;
    public const uint WINEVENT_OUTOFCONTEXT = 0;
    public const uint EVENT_SYSTEM_FOREGROUND = 0x3, EVENT_SYSTEM_MOVESIZESTART = 0xA, EVENT_SYSTEM_MOVESIZEEND = 0xB;
    public const uint EVENT_SYSTEM_MINIMIZESTART = 0x16, EVENT_SYSTEM_MINIMIZEEND = 0x17;
    public const uint EVENT_OBJECT_CREATE = 0x8000, EVENT_OBJECT_LOCATIONCHANGE = 0x800B;
    public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9, DWMWA_CLOAKED = 14;
    public const int VK_LBUTTON = 0x01, VK_RBUTTON = 0x02, SM_SWAPBUTTON = 23;
    public const uint MONITORINFOF_PRIMARY = 1, EDD_GET_DEVICE_INTERFACE_NAME = 1;
    public const int QUNS_RUNNING_D3D_FULL_SCREEN = 3, QUNS_PRESENTATION_MODE = 4;
    public static readonly Guid GUID_CONSOLE_DISPLAY_STATE = new("6fe69556-704a-47a0-8f24-c28d936fda47");

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern nint FindWindowW(string? clase, string? titulo);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern nint FindWindowExW(nint padre, nint despues, string? clase, string? titulo);
    [DllImport("user32.dll")] public static extern nint SendMessageTimeoutW(nint hwnd, uint msg, nint w, nint l, uint banderas, uint ms, out nint resultado);
    [DllImport("user32.dll")] public static extern bool PostMessageW(nint hwnd, int msg, nint w, nint l);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc proc, nint datos);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(nint hwnd, [Out] char[] buffer, int largo);
    [DllImport("user32.dll", SetLastError = true)] public static extern nint SetParent(nint hijo, nint padre);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(nint hwnd, nint despues, int x, int y, int ancho, int alto, uint banderas);
    [DllImport("user32.dll")] public static extern bool ShowWindow(nint hwnd, int modo);
    [DllImport("user32.dll")] public static extern bool IsWindow(nint hwnd);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(nint hwnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(nint hwnd);
    [DllImport("user32.dll")] public static extern bool IsZoomed(nint hwnd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(nint hwnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool GetClientRect(nint hwnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool SetLayeredWindowAttributes(nint hwnd, uint color, byte alfa, uint banderas);
    [DllImport("user32.dll")] public static extern int MapWindowPoints(nint desde, nint hacia, ref RECT puntos, uint cantidad);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(nint hwnd, ref POINT punto);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT punto);
    [DllImport("user32.dll")] public static extern nint WindowFromPoint(POINT punto);
    [DllImport("user32.dll")] public static extern nint GetAncestor(nint hwnd, uint tipo);
    [DllImport("user32.dll")] public static extern nint GetWindow(nint hwnd, uint tipo);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int tecla);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int indice);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(nint hwnd, out uint proceso);
    [DllImport("user32.dll")] public static extern nint SetWinEventHook(uint min, uint max, nint modulo, WinEventProc proc, uint proceso, uint hilo, uint banderas);
    [DllImport("user32.dll")] public static extern bool UnhookWinEvent(nint gancho);
    [DllImport("user32.dll")] public static extern bool RedrawWindow(nint hwnd, nint rect, nint region, uint banderas);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint RegisterWindowMessageW(string nombre);
    [DllImport("user32.dll")] public static extern bool EnumDisplayMonitors(nint hdc, nint recorte, MonitorEnumProc proc, nint datos);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool GetMonitorInfoW(nint monitor, ref MONITORINFOEX info);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool EnumDisplayDevicesW(string? dispositivo, uint indice, ref DISPLAY_DEVICE info, uint banderas);
    [DllImport("user32.dll")] public static extern int FillRect(nint hdc, ref RECT rect, nint pincel);
    [DllImport("user32.dll")] public static extern nint RegisterPowerSettingNotification(nint hwnd, in Guid guid, int banderas);
    [DllImport("user32.dll")] public static extern bool UnregisterPowerSettingNotification(nint aviso);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(nint contexto);
    [DllImport("gdi32.dll")] public static extern nint GetStockObject(int objeto);
    [DllImport("shcore.dll")] public static extern int GetDpiForMonitor(nint monitor, int tipo, out uint dpiX, out uint dpiY);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(nint hwnd, int atributo, out int valor, int tamano);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(nint hwnd, int atributo, out RECT valor, int tamano);
    [DllImport("wtsapi32.dll")] public static extern bool WTSRegisterSessionNotification(nint hwnd, int banderas);
    [DllImport("wtsapi32.dll")] public static extern bool WTSUnRegisterSessionNotification(nint hwnd);
    [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int estado);
    [DllImport("kernel32.dll")] public static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS estado);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern nint GetWindowLongPtr64(nint hwnd, int indice);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong32(nint hwnd, int indice);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern nint SetWindowLongPtr64(nint hwnd, int indice, nint valor);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")] static extern int SetWindowLong32(nint hwnd, int indice, int valor);

    public static uint LeerEstilo(nint hwnd, int indice) =>
        IntPtr.Size == 8 ? (uint)(long)GetWindowLongPtr64(hwnd, indice) : (uint)GetWindowLong32(hwnd, indice);

    public static void FijarEstilo(nint hwnd, int indice, uint valor)
    {
        if (IntPtr.Size == 8) SetWindowLongPtr64(hwnd, indice, (nint)valor);
        else SetWindowLong32(hwnd, indice, (int)valor);
    }

    [ThreadStatic] static char[]? bufferClase;

    /// <summary>La clase de una ventana (nunca el título).</summary>
    public static string Clase(nint hwnd)
    {
        var b = bufferClase ??= new char[256];
        var n = GetClassNameW(hwnd, b, b.Length);
        return n > 0 ? new string(b, 0, n) : "";
    }

    /// <summary>Compara la clase sin crear strings.</summary>
    public static bool EsClase(nint hwnd, ReadOnlySpan<string> clases)
    {
        var b = bufferClase ??= new char[256];
        var n = GetClassNameW(hwnd, b, b.Length);
        if (n <= 0) return false;
        var clase = b.AsSpan(0, n);
        foreach (var c in clases)
            if (clase.SequenceEqual(c)) return true;
        return false;
    }
}
