using System.Globalization;

namespace Wildwall.App;

/// <summary>F10: "es" si el idioma de la interfaz de Windows es español, si no "en".</summary>
public static class Idioma
{
    public static string Detectar(CultureInfo cultura, string? forzado)
    {
        if (forzado is "es" or "en") return forzado;
        return cultura.TwoLetterISOLanguageName == "es" ? "es" : "en";
    }

    public static string Actual() =>
        Detectar(CultureInfo.CurrentUICulture, Environment.GetEnvironmentVariable("WILDWALL_IDIOMA"));
}
