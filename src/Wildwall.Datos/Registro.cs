using Wildwall.Contratos;

namespace Wildwall.Datos;

/// <summary>Una línea por evento en registro\wildwall.log; rota a .1 pasado 1 MB. Sin rutas ni contenido de archivos.</summary>
public sealed class Registro : IRegistro
{
    const long Maximo = 1024 * 1024;
    readonly string _archivo;
    readonly object _cerrojo = new();

    public Registro(IRutas rutas) => _archivo = Path.Combine(rutas.Registro, "wildwall.log");

    public void Info(string texto) => Escribir("INFO", texto);
    public void Error(string texto) => Escribir("ERROR", texto);

    void Escribir(string nivel, string texto)
    {
        var limpio = new string(texto.Where(c => !char.IsControl(c)).Take(500).ToArray());
        lock (_cerrojo)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(_archivo)!);
                if (File.Exists(_archivo) && new FileInfo(_archivo).Length > Maximo)
                    File.Move(_archivo, _archivo + ".1", true);
                File.AppendAllText(_archivo, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} [{nivel}] {limpio}{Environment.NewLine}");
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
