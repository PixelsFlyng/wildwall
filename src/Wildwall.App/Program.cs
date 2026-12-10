using System.Text.RegularExpressions;
using Wildwall.Datos;

namespace Wildwall.App;

internal static partial class Program
{
    [GeneratedRegex("^[a-z0-9-]{1,20}$")]
    private static partial Regex SufijoValido();

    [STAThread]
    private static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        var variable = Environment.GetEnvironmentVariable("WILDWALL_INSTANCIA");
        var sufijo = variable is not null && SufijoValido().IsMatch(variable) ? variable : "principal";

        using var mutex = new Mutex(true, "Local\\Wildwall." + sufijo, out var primera);
        if (args.Contains("--desinstalar")) return Desinstalar();

        var nombreEvento = "Local\\Wildwall." + sufijo + ".abrir";
        if (!primera)
        {
            // Ya hay una corriendo: se le avisa (sin datos) para que abra los ajustes.
            try { using var evento = EventWaitHandle.OpenExisting(nombreEvento); evento.Set(); }
            catch (WaitHandleCannotBeOpenedException) { }
            return 0;
        }

        using var abrir = new EventWaitHandle(false, EventResetMode.AutoReset, nombreEvento);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        using var contexto = new ContextoApp(args, abrir);
        Application.Run(contexto);
        return 0;
    }

    /// <summary>--desinstalar: saca el arranque con Windows. El fondo de Windows no se toca: lo restaura la app al cerrarse.</summary>
    private static int Desinstalar()
    {
        new Arranque().Cambiar(false, Environment.ProcessPath ?? "");
        return 0;
    }
}
