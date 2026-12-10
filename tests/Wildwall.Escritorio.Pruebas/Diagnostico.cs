using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio.Pruebas;

/// <summary>
/// Solo lectura: muestra la jerarquía del escritorio (clases y estilos, nunca títulos), qué enganche correspondería,
/// los monitores, los íconos, las ventanas, la pausa, la energía y el sonido. No manda 0x052C ni engancha nada.
/// </summary>
internal static class Diagnostico
{
    public static int Correr()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Win32.SetProcessDpiAwarenessContext(-4);   // PerMonitorV2, como la app: así las coordenadas son físicas
        Console.WriteLine("Wildwall · diagnóstico del escritorio (solo lectura)");
        Console.WriteLine($"Windows build {Environment.OSVersion.Version.Build}");

        var progman = Win32.FindWindowW("Progman", null);
        Console.WriteLine($"Progman: {Describir(progman)}");
        Hijos(progman, "  ", 2);
        int workers = 0;
        Win32.EnumWindows((h, _) =>
        {
            if (Win32.Clase(h) != "WorkerW") return true;
            if (++workers <= 8) { Console.WriteLine($"WorkerW de nivel superior: {Describir(h)}"); Hijos(h, "  ", 2); }
            return true;
        }, 0);
        if (workers > 8) Console.WriteLine($"(y {workers - 8} WorkerW más)");
        Console.WriteLine($"Modo que correspondería: {Modo(progman)}");

        var monitores = Monitores.Listar();
        var limites = monitores.Select(m => m.Info.Limites).ToArray();
        Console.WriteLine($"Monitores: {monitores.Count}");
        foreach (var m in monitores)
            Console.WriteLine($"  {m.Info.Id} · pantalla {m.Info.Numero} · {Texto(m.Info.Limites)} · escala {m.Info.Escala:0.##}{(m.Info.Principal ? " · principal" : "")}");

        var iconos = LeerIconos();
        if (iconos == null) Console.WriteLine("Íconos: no se pudieron leer");
        else
        {
            Console.WriteLine($"Íconos: {iconos.Count} (pantalla virtual; primeros 5)");
            foreach (var r in iconos.Take(5)) Console.WriteLine($"  {Texto(r)}");
            var porMonitor = Geometria.AsignarIconos(iconos, limites);
            for (int i = 0; i < monitores.Count; i++) Console.WriteLine($"  {monitores[i].Info.Id}: {porMonitor[i].Count}");
        }

        var ventanas = new List<Rect>();
        var cubrientes = new List<Cubriente>();
        new LectorVentanas().Leer(ventanas, cubrientes);
        var asignadas = Geometria.AsignarVentanas(ventanas, limites);
        bool sistema = Win32.SHQueryUserNotificationState(out var q) == 0 && q is Win32.QUNS_RUNNING_D3D_FULL_SCREEN or Win32.QUNS_PRESENTATION_MODE;
        var pausa = DecisionPausa.Decidir(limites, cubrientes, false, false, sistema);
        Console.WriteLine($"Ventanas: {ventanas.Count} con borde, {cubrientes.Count(c => c.Maximizada)} maximizadas, notificación del sistema {q}");
        for (int i = 0; i < monitores.Count; i++)
            Console.WriteLine($"  {monitores[i].Info.Id}: {asignadas[i].Count} ventanas · pausado: {(pausa[i] ? "sí" : "no")}");

        Console.WriteLine($"EnAhorro: {(Energia.EnAhorro() ? "sí" : "no")}");
        using var sonido = new LectorSonido();
        var pico = sonido.Leer();
        Console.WriteLine(pico is { } p ? $"Pico de sonido: {p:0.000}" : "Pico de sonido: no se pudo leer");
        return 0;
    }

    static string Modo(nint progman)
    {
        if (progman == 0) return "ninguno: no hay Progman (¿el Explorador no está corriendo?)";
        bool dv = Win32.FindWindowExW(progman, 0, "SHELLDLL_DefView", null) != 0;
        bool ww = Win32.FindWindowExW(progman, 0, "WorkerW", null) != 0;
        if (dv && ww) return "moderno (24H2+): Progman → SHELLDLL_DefView → lienzo → WorkerW";
        if (dv && Environment.OSVersion.Version.Build >= 26100) return "moderno (24H2+): el WorkerW hijo de Progman aparece al mandar 0x052C";
        var (duena, _) = Enganche.BuscarDuenaDeDefView();
        if (duena != 0 && duena != progman) return "clásico: lienzo dentro del WorkerW que sigue a la ventana con SHELLDLL_DefView";
        return "clásico: el WorkerW aparece al mandar 0x052C (si no, debajo de SHELLDLL_DefView en Progman)";
    }

    static List<Rect>? LeerIconos()
    {
        List<Rect>? res = null;
        var hilo = new Thread(() => { using var s = new SesionIconos(); res = s.Leer(); });
        hilo.SetApartmentState(ApartmentState.STA);
        hilo.Start();
        return hilo.Join(10000) ? res : null;
    }

    static void Hijos(nint padre, string sangria, int niveles)
    {
        if (padre == 0 || niveles == 0) return;
        int n = 0;
        for (var h = Win32.FindWindowExW(padre, 0, null, null); h != 0 && n < 20; h = Win32.FindWindowExW(padre, h, null, null), n++)
        {
            Console.WriteLine($"{sangria}{Describir(h)}");
            Hijos(h, sangria + "  ", niveles - 1);
        }
    }

    static string Describir(nint h) => h == 0 ? "no existe" :
        $"0x{h:X} {Win32.Clase(h)} estilo 0x{Win32.LeerEstilo(h, Win32.GWL_STYLE):X8} ex 0x{Win32.LeerEstilo(h, Win32.GWL_EXSTYLE):X8} " +
        $"padre 0x{Win32.GetAncestor(h, Win32.GA_PARENT):X} {(Win32.IsWindowVisible(h) ? "visible" : "oculta")}";

    static string Texto(Rect r) => $"({r.X}, {r.Y}) {r.W}×{r.H}";
}
