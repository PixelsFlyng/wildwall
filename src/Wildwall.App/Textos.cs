namespace Wildwall.App;

/// <summary>Textos del host (bandeja y avisos), es y en. La interfaz de ajustes trae los suyos.</summary>
public static class Textos
{
    private static readonly Dictionary<string, (string Es, string En)> _textos = new()
    {
        ["bandeja.abrir"] = ("Abrir Wildwall", "Open Wildwall"),
        ["bandeja.pausar"] = ("Pausar", "Pause"),
        ["bandeja.reanudar"] = ("Reanudar", "Resume"),
        ["bandeja.siguiente"] = ("Siguiente fondo", "Next wallpaper"),
        ["bandeja.salir"] = ("Salir y restaurar mi fondo", "Quit and restore my wallpaper"),
        ["bandeja.globo"] = ("Wildwall está corriendo. Abrilo desde acá.", "Wildwall is running. Open it from here."),
        ["aviso.fondoFalla"] = ("Este fondo dejó de funcionar y lo detuve. Tu escritorio sigue como siempre.", "This wallpaper stopped working and I paused it. Your desktop is fine."),
        ["aviso.sinEscritorio"] = ("No pude ponerme detrás de los íconos. Probá cerrar y abrir Wildwall.", "I couldn't get behind your icons. Try quitting and reopening Wildwall."),
        ["aviso.yaCorriendo"] = ("Wildwall ya está corriendo. Lo encontrás en la bandeja.", "Wildwall is already running. Find it in the tray."),
        ["dialogo.importar"] = ("Fondos de Wildwall (*.zip)|*.zip", "Wildwall wallpapers (*.zip)|*.zip"),
        ["dialogo.exportar"] = ("Fondos de Wildwall (*.zip)|*.zip", "Wildwall wallpapers (*.zip)|*.zip"),
        ["dialogo.imagen"] = ("Imágenes (*.png;*.webp;*.jpg;*.jpeg)|*.png;*.webp;*.jpg;*.jpeg", "Images (*.png;*.webp;*.jpg;*.jpeg)|*.png;*.webp;*.jpg;*.jpeg"),
        ["dialogo.plantilla"] = ("Plantilla de Wildwall (*.zip)|*.zip", "Wildwall template (*.zip)|*.zip"),
    };

    public static string De(string clave, string idioma) =>
        _textos.TryGetValue(clave, out var par) ? (idioma == "es" ? par.Es : par.En) : clave;
}
