using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Contains("--caja")) return Caja.Correr();
        var codigo = Corredor.Correr(typeof(Program).Assembly, args);
        Corredor.Limpiar();
        return codigo;
    }
}
