using System.Runtime.InteropServices;

namespace Wildwall.Escritorio.Nativo;

// Interfaces COM declaradas a mano, en el orden de la vtable de los encabezados del SDK 10.0.26100
// (exdisp.h, servprov.h, ShObjIdl_core.h, mmdeviceapi.h, endpointvolume.h). Los métodos que no se usan
// quedan como marcadores sin parámetros: solo ocupan su lugar en la vtable y nunca se llaman.

internal static class ClasesCom
{
    public static readonly Guid ShellWindows = new("9BA05972-F6A8-11CF-A442-00A0C90A8F39");
    public static readonly Guid DesktopWallpaper = new("C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD");
    public static readonly Guid MMDeviceEnumerator = new("BCDE0395-E52F-467C-8E3D-C4579291692E");
    public static readonly Guid SID_STopLevelBrowser = new("4C96BE40-915C-11CF-99D3-00AA004AE837");
    public static readonly Guid IID_IShellBrowser = new("000214E2-0000-0000-C000-000000000046");
    public static readonly Guid IID_IAudioMeterInformation = new("C02216F6-8C67-4B5B-9D00-D008E73E0064");
    public const int CSIDL_DESKTOP = 0, SWC_DESKTOP = 8, SWFO_NEEDDISPATCH = 1, SVGIO_ALLVIEW = 2;
    public const int CLSCTX_ALL = 23, eRender = 0, eMultimedia = 1, DSS_SLIDESHOW = 0x2;

    public static object Crear(Guid clsid) =>
        Activator.CreateInstance(Type.GetTypeFromCLSID(clsid, throwOnError: true)!)!;

    public static void Soltar(object? objeto)
    {
        if (objeto != null && Marshal.IsComObject(objeto)) Marshal.ReleaseComObject(objeto);
    }
}

[ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IShellWindows
{
    void GetTypeInfoCount(); void GetTypeInfo(); void GetIDsOfNames(); void Invoke();
    void get_Count(); void Item(); void _NewEnum(); void Register(); void RegisterPending(); void Revoke(); void OnNavigate(); void OnActivated();
    [PreserveSig]
    int FindWindowSW([In, MarshalAs(UnmanagedType.Struct)] ref object lugar, [In, MarshalAs(UnmanagedType.Struct)] ref object raiz,
        int clase, out int hwnd, int opciones, [MarshalAs(UnmanagedType.IDispatch)] out object? despacho);
}

[ComImport, Guid("6d5140c1-7436-11ce-8034-00aa006009fa"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IProveedorServicios
{
    [PreserveSig]
    int QueryService(ref Guid servicio, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out object? objeto);
}

[ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IShellBrowser
{
    void GetWindow(); void ContextSensitiveHelp(); void InsertMenusSB(); void SetMenuSB(); void RemoveMenusSB(); void SetStatusTextSB();
    void EnableModelessSB(); void TranslateAcceleratorSB(); void BrowseObject(); void GetViewStateStream(); void GetControlWindow(); void SendControlMsg();
    [PreserveSig]
    int QueryActiveShellView([MarshalAs(UnmanagedType.Interface)] out object? vista);
}

[ComImport, Guid("cde725b0-ccc9-4519-917e-325d72fab4ce"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IFolderView
{
    void GetCurrentViewMode(); void SetCurrentViewMode(); void GetFolder();
    void Item(int indice, out nint pidl);
    void ItemCount(int banderas, out int cantidad);
    void Items(); void GetSelectionMarkedItem(); void GetFocusedItem();
    void GetItemPosition(nint pidl, out POINT punto);
    void GetSpacing(ref POINT punto);
}

[ComImport, Guid("1af3a467-214f-4298-908e-06b03e0b39f9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IFolderView2
{
    // Los 14 de IFolderView.
    void GetCurrentViewMode(); void SetCurrentViewMode(); void GetFolder(); void Item(); void ItemCount(); void Items(); void GetSelectionMarkedItem();
    void GetFocusedItem(); void GetItemPosition(); void GetSpacing(); void GetDefaultSpacing(); void GetAutoArrange(); void SelectItem(); void SelectAndPositionItems();
    // Los de IFolderView2 hasta el que se usa.
    void SetGroupBy(); void GetGroupBy(); void SetViewProperty(); void GetViewProperty(); void SetTileViewProperties(); void SetExtendedTileViewProperties();
    void SetText(); void SetCurrentFolderFlags(); void GetCurrentFolderFlags(); void GetSortColumnCount(); void SetSortColumns(); void GetSortColumns();
    void GetItem(); void GetVisibleItem(); void GetSelectedItem(); void GetSelection(); void GetSelectionState(); void InvokeVerbOnSelection();
    void SetViewModeAndIconSize();
    [PreserveSig]
    int GetViewModeAndIconSize(out int modo, out int tamano);
}

[ComImport, Guid("B92B56A9-8B55-4E14-9A89-0199BBB6F93B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IDesktopWallpaper
{
    void SetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string? monitor, [MarshalAs(UnmanagedType.LPWStr)] string ruta);
    [return: MarshalAs(UnmanagedType.LPWStr)] string GetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string? monitor);
    [return: MarshalAs(UnmanagedType.LPWStr)] string GetMonitorDevicePathAt(uint indice);
    uint GetMonitorDevicePathCount();
    void GetMonitorRECT();
    void SetBackgroundColor(uint color);
    uint GetBackgroundColor();
    void SetPosition();
    int GetPosition();
    void SetSlideshow(); void GetSlideshow(); void SetSlideshowOptions(); void GetSlideshowOptions(); void AdvanceSlideshow();
    int GetStatus();
}

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceEnumerator
{
    void EnumAudioEndpoints();
    [PreserveSig]
    int GetDefaultAudioEndpoint(int flujo, int rol, out IMMDevice? dispositivo);
}

[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDevice
{
    [PreserveSig]
    int Activate(ref Guid iid, int contexto, nint parametros, [MarshalAs(UnmanagedType.IUnknown)] out object? interfaz);
    void OpenPropertyStore();
    [PreserveSig]
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string? id);
}

[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioMeterInformation
{
    [PreserveSig]
    int GetPeakValue(out float pico);
}
