using Microsoft.Win32;
using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Arranque con Windows: valor "Wildwall" en HKCU\...\Run. Sin administrador.</summary>
public sealed class Arranque : IArranque
{
    const string ClaveReal = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string PrefijoPruebas = @"Software\Wildwall-pruebas\";
    const string Valor = "Wildwall";
    readonly string _clave;

    /// <summary>Con <paramref name="clave"/> (o WILDWALL_CLAVE_ARRANQUE) se usa otra clave, solo si empieza con Software\Wildwall-pruebas\.</summary>
    public Arranque(string? clave = null)
    {
        clave ??= Environment.GetEnvironmentVariable("WILDWALL_CLAVE_ARRANQUE");
        if (string.IsNullOrEmpty(clave)) { _clave = ClaveReal; return; }
        if (!clave.StartsWith(PrefijoPruebas, StringComparison.OrdinalIgnoreCase) || clave.Contains("..") || clave.Length > 200)
            throw new ArgumentException("Clave de arranque no permitida.");
        _clave = clave;
    }

    public bool Activo
    {
        get
        {
            using var k = Registry.CurrentUser.OpenSubKey(_clave);
            return k?.GetValue(Valor) is string;
        }
    }

    public Resultado Cambiar(bool activo, string rutaExe)
    {
        try
        {
            if (!activo)
            {
                using var k = Registry.CurrentUser.OpenSubKey(_clave, true);
                k?.DeleteValue(Valor, false);
                return Resultado.Bien;
            }
            var comando = Comando(rutaExe);
            if (comando is null) return Resultado.Mal(Codigos.DatosInvalidos);
            using var clave = Registry.CurrentUser.CreateSubKey(_clave, true);
            clave.SetValue(Valor, comando, RegistryValueKind.String);
            return Resultado.Bien;
        }
        catch (Exception e) when (e is UnauthorizedAccessException or System.Security.SecurityException or IOException)
        {
            return Resultado.Mal(Codigos.DiscoError);
        }
    }

    public void Reparar(string rutaExe)
    {
        try
        {
            var comando = Comando(rutaExe);
            if (comando is null) return;
            using var k = Registry.CurrentUser.OpenSubKey(_clave, true);
            if (k?.GetValue(Valor) is string actual && actual != comando) k.SetValue(Valor, comando, RegistryValueKind.String);
        }
        catch (Exception e) when (e is UnauthorizedAccessException or System.Security.SecurityException or IOException) { }
    }

    static string? Comando(string ruta)
    {
        if (string.IsNullOrWhiteSpace(ruta) || ruta.Length > 260 || !Path.IsPathFullyQualified(ruta) || ruta.StartsWith(@"\\", StringComparison.Ordinal)
            || ruta.Any(c => char.IsControl(c) || c == '"') || !ruta.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) return null;
        return $"\"{ruta}\" --arranque";
    }
}
