namespace Wildwall.App;

/// <summary>Diálogos de archivo nativos, con la ventana de ajustes como dueña. Devuelven la ruta o null si se cancela.</summary>
public static class Dialogos
{
    public static string? Abrir(IWin32Window dueno, string filtro)
    {
        using var dialogo = new OpenFileDialog { Filter = filtro, CheckFileExists = true, Multiselect = false, RestoreDirectory = true };
        return dialogo.ShowDialog(dueno) == DialogResult.OK ? dialogo.FileName : null;
    }

    public static string? Guardar(IWin32Window dueno, string filtro, string nombreInicial)
    {
        using var dialogo = new SaveFileDialog
        {
            Filter = filtro, FileName = nombreInicial, OverwritePrompt = true, RestoreDirectory = true, AddExtension = true, DefaultExt = "zip",
        };
        return dialogo.ShowDialog(dueno) == DialogResult.OK ? dialogo.FileName : null;
    }
}
