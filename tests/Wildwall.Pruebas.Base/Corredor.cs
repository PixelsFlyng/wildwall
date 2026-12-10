using System.Reflection;

namespace Wildwall.Pruebas;

public static class Corredor
{
    static readonly List<string> Carpetas = [];

    /// <summary>Corre los métodos con [Prueba]; imprime solo las fallas y el resumen. Devuelve 1 si hubo fallas.</summary>
    public static int Correr(Assembly ensamblado, string[] args)
    {
        var filtro = args.Length > 0 && !args[0].StartsWith("--") ? args[0] : null;
        int ok = 0, fallas = 0;
        try
        {
            foreach (var tipo in ensamblado.GetTypes().Where(t => t.IsClass && !t.IsAbstract).OrderBy(t => t.FullName, StringComparer.Ordinal))
            foreach (var metodo in tipo.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
                         .Where(m => m.GetCustomAttribute<PruebaAttribute>() != null).OrderBy(m => m.Name, StringComparer.Ordinal))
            {
                var nombre = $"{tipo.Name}.{metodo.Name}";
                if (filtro != null && !nombre.Contains(filtro, StringComparison.OrdinalIgnoreCase)) continue;
                try
                {
                    var instancia = metodo.IsStatic ? null : Activator.CreateInstance(tipo);
                    var res = metodo.Invoke(instancia, null);
                    if (res is Task tarea) tarea.GetAwaiter().GetResult();
                    ok++;
                }
                catch (Exception e)
                {
                    var real = e is TargetInvocationException { InnerException: { } interna } ? interna : e;
                    fallas++;
                    Console.WriteLine($"FALLA {nombre}: {real.Message.ReplaceLineEndings(" ")}");
                }
            }
        }
        finally { Limpiar(); }
        Console.WriteLine($"{ok} ok, {fallas} fallas");
        return fallas > 0 ? 1 : 0;
    }

    /// <summary>Crea una carpeta en proceso/pruebas/tmp/ del repo (o en Temp si no la encuentra).</summary>
    public static string CarpetaTemporal(string prefijo)
    {
        var baseDir = BuscarTmp() ?? Path.Combine(Path.GetTempPath(), "wildwall-pruebas");
        var ruta = Path.Combine(baseDir, prefijo + "-" + Guid.NewGuid().ToString("N")[..8]);
        Directory.CreateDirectory(ruta);
        lock (Carpetas) Carpetas.Add(ruta);
        return ruta;
    }

    /// <summary>Borra las carpetas creadas con CarpetaTemporal.</summary>
    public static void Limpiar()
    {
        lock (Carpetas)
        {
            foreach (var c in Carpetas)
                try { if (Directory.Exists(c)) Directory.Delete(c, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            Carpetas.Clear();
        }
    }

    static string? BuscarTmp()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null)
        {
            if (Directory.Exists(Path.Combine(dir.FullName, "proceso")))
            {
                var tmp = Path.Combine(dir.FullName, "proceso", "pruebas", "tmp");
                Directory.CreateDirectory(tmp);
                return tmp;
            }
            dir = dir.Parent;
        }
        return null;
    }
}
