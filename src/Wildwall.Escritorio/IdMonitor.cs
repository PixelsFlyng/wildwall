using System.Security.Cryptography;
using System.Text;

namespace Wildwall.Escritorio;

/// <summary>Id estable de un monitor: "m-" + 8 hex del SHA-256 de su DeviceID. El DeviceID no sale de acá.</summary>
internal static class IdMonitor
{
    public static string Calcular(string? idDispositivo, string nombreDispositivo)
    {
        var fuente = string.IsNullOrEmpty(idDispositivo) ? nombreDispositivo : idDispositivo;
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(fuente));
        return "m-" + Convert.ToHexStringLower(hash, 0, 4);
    }
}
