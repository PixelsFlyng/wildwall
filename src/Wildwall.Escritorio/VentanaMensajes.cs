using System.Runtime.InteropServices;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>
/// Ventana de nivel superior oculta (no HWND_MESSAGE: a esas no les llegan los mensajes a todas las ventanas).
/// Recibe el reinicio del Explorador, los cambios de pantallas, el bloqueo de sesión y el apagado de la pantalla.
/// </summary>
internal sealed class VentanaMensajes : NativeWindow, IDisposable
{
    readonly uint barraCreada = Win32.RegisterWindowMessageW("TaskbarCreated");
    nint avisoPantalla;
    bool sesion;

    public event Action? ExploradorReiniciado;
    public event Action? PantallasCambiaron;
    public event Action<bool>? SesionBloqueada;
    public event Action<bool>? PantallaApagada;

    public void Crear()
    {
        CreateHandle(new CreateParams
        {
            Style = unchecked((int)Win32.WS_POPUP),
            ExStyle = (int)(Win32.WS_EX_TOOLWINDOW | Win32.WS_EX_NOACTIVATE),
        });
        sesion = Win32.WTSRegisterSessionNotification(Handle, 0);
        // Al registrarse, Windows manda enseguida el estado actual de la pantalla.
        avisoPantalla = Win32.RegisterPowerSettingNotification(Handle, in Win32.GUID_CONSOLE_DISPLAY_STATE, 0);
    }

    protected override void WndProc(ref Message m)
    {
        if (barraCreada != 0 && (uint)m.Msg == barraCreada) ExploradorReiniciado?.Invoke();
        switch (m.Msg)
        {
            case Win32.WM_DISPLAYCHANGE:
            case Win32.WM_DPICHANGED:
                PantallasCambiaron?.Invoke();
                break;
            case Win32.WM_WTSSESSION_CHANGE:
                switch ((int)m.WParam)
                {
                    case Win32.WTS_SESSION_LOCK or Win32.WTS_CONSOLE_DISCONNECT: SesionBloqueada?.Invoke(true); break;
                    case Win32.WTS_SESSION_UNLOCK or Win32.WTS_CONSOLE_CONNECT: SesionBloqueada?.Invoke(false); break;
                }
                break;
            case Win32.WM_POWERBROADCAST when (int)m.WParam == Win32.PBT_POWERSETTINGCHANGE && m.LParam != 0:
                LeerAvisoEnergia(m.LParam);
                m.Result = 1;
                return;
        }
        base.WndProc(ref m);
    }

    /// <summary>POWERBROADCAST_SETTING: GUID (16 bytes), largo (4) y el dato: 0 apagada, 1 prendida, 2 atenuada.</summary>
    void LeerAvisoEnergia(nint datos)
    {
        var guid = Marshal.PtrToStructure<Guid>(datos);
        if (guid != Win32.GUID_CONSOLE_DISPLAY_STATE || Marshal.ReadInt32(datos, 16) < 4) return;
        PantallaApagada?.Invoke(Marshal.ReadInt32(datos, 20) == 0);
    }

    public void Dispose()
    {
        if (Handle == 0) return;
        if (sesion) Win32.WTSUnRegisterSessionNotification(Handle);
        if (avisoPantalla != 0) Win32.UnregisterPowerSettingNotification(avisoPantalla);
        avisoPantalla = 0;
        DestroyHandle();
    }
}
