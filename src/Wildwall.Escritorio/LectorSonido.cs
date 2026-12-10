using System.Runtime.InteropServices;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>
/// Nivel de salida del dispositivo por defecto (Core Audio, IAudioMeterInformation). Solo el pico: no abre ninguna captura
/// ni guarda nada. Si falla o cambia el dispositivo, reintenta cada 2 s sin apagarse.
/// </summary>
internal sealed class LectorSonido : IDisposable
{
    const int Reintento = 2000;
    IMMDeviceEnumerator? enumerador;
    IMMDevice? dispositivo;
    IAudioMeterInformation? medidor;
    string? idActual;
    long proximoIntento, proximaRevision;

    /// <summary>Pico de 0 a 1, o null si ahora no se puede leer.</summary>
    public float? Leer()
    {
        var ahora = Environment.TickCount64;
        try
        {
            if (medidor == null)
            {
                if (ahora < proximoIntento) return null;
                if (!Abrir()) { proximoIntento = ahora + Reintento; return null; }
            }
            else if (ahora >= proximaRevision)
            {
                proximaRevision = ahora + Reintento;
                if (IdPorDefecto() != idActual) { Soltar(); return null; }
            }
            if (medidor!.GetPeakValue(out var pico) != 0) { Soltar(); proximoIntento = ahora + Reintento; return null; }
            return float.IsFinite(pico) ? Math.Clamp(pico, 0f, 1f) : 0f;
        }
        catch (Exception e) when (e is COMException or InvalidCastException or InvalidComObjectException)
        {
            Soltar();
            proximoIntento = ahora + Reintento;
            return null;
        }
    }

    bool Abrir()
    {
        enumerador ??= (IMMDeviceEnumerator)ClasesCom.Crear(ClasesCom.MMDeviceEnumerator);
        if (enumerador.GetDefaultAudioEndpoint(ClasesCom.eRender, ClasesCom.eMultimedia, out dispositivo) != 0 || dispositivo == null)
            return false;
        dispositivo.GetId(out idActual);
        var iid = ClasesCom.IID_IAudioMeterInformation;
        if (dispositivo.Activate(ref iid, ClasesCom.CLSCTX_ALL, 0, out var objeto) != 0 || objeto == null) { Soltar(); return false; }
        medidor = (IAudioMeterInformation)objeto;
        proximaRevision = Environment.TickCount64 + Reintento;
        return true;
    }

    string? IdPorDefecto()
    {
        if (enumerador == null || enumerador.GetDefaultAudioEndpoint(ClasesCom.eRender, ClasesCom.eMultimedia, out var d) != 0 || d == null)
            return null;
        try { return d.GetId(out var id) == 0 ? id : null; }
        finally { ClasesCom.Soltar(d); }
    }

    void Soltar()
    {
        try
        {
            ClasesCom.Soltar(medidor);
            ClasesCom.Soltar(dispositivo);
        }
        catch (Exception) { /* el dispositivo ya no existe */ }
        medidor = null;
        dispositivo = null;
        idActual = null;
    }

    public void Dispose()
    {
        Soltar();
        try { ClasesCom.Soltar(enumerador); } catch (Exception) { /* ya liberado */ }
        enumerador = null;
    }
}
