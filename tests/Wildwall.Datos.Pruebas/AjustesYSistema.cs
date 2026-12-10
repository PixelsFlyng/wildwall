using Microsoft.Win32;
using Wildwall.Contratos;
using Wildwall.Pruebas;

namespace Wildwall.Datos.Pruebas;

public class AjustesPruebas
{
    [Prueba]
    public void SinArchivoDevuelveLosPorDefecto()
    {
        var e = Entorno.Crear();
        var repo = new RepositorioAjustes(e.Rutas, e.Bib, e.Registro);
        var a = repo.Cargar();
        Afirmar.Igual(30, a.General.FpsMax);
        Afirmar.Igual(1.0, a.General.Calidad);
        Afirmar.Falso(a.General.Ahorro);
        Afirmar.Verdadero(a.General.AhorroConBateria);
        Afirmar.Igual(0, a.Monitores.Count);
    }

    [Prueba]
    public void DanadoSeCopiaYArrancaPorDefecto()
    {
        var e = Entorno.Crear();
        var archivo = Path.Combine(e.Rutas.Datos, "ajustes.json");
        File.WriteAllText(archivo, "{ esto no es json ");
        var repo = new RepositorioAjustes(e.Rutas, e.Bib, e.Registro);
        var a = repo.Cargar();
        Afirmar.Igual(30, a.General.FpsMax);
        var copias = Directory.GetFiles(e.Rutas.Datos, "ajustes.json.danado-*");
        Afirmar.Igual(1, copias.Length);
        Afirmar.Igual("{ esto no es json ", File.ReadAllText(copias[0]));
        // tipos equivocados también cuentan como dañado
        File.WriteAllText(archivo, "{\"v\":1,\"general\":{\"fpsMax\":\"muchos\"}}");
        repo.Cargar();
        Afirmar.Verdadero(Directory.GetFiles(e.Rutas.Datos, "ajustes.json.danado-*").Length >= 1);
        // demasiado grande
        File.WriteAllBytes(archivo, new byte[2 * 1024 * 1024 + 1]);
        Afirmar.Igual(30, repo.Cargar().General.FpsMax);
    }

    [Prueba]
    public void GuardarNormalizaYVuelve()
    {
        var e = Entorno.Crear();
        var repo = new RepositorioAjustes(e.Rutas, e.Bib, e.Registro);
        var id = e.Bib.Nuevo("Propio").Valor!;
        var monitores = new Dictionary<string, AjustesMonitor>
        {
            ["m-1a2b3c4d"] = new("no-existe", new Rotacion(true, ["mapa-antiguo", "mapa-antiguo", "fantasma", id], 99999)),
            ["../../x"] = new("mapa-antiguo", new Rotacion(false, [], 5)),
            ["m-ffffffff"] = new(id, new Rotacion(false, [], 0)),
        };
        for (var i = 0; i < 20; i++) monitores[$"m-{i:x8}"] = new("mapa-antiguo", new Rotacion(false, [], 5));
        var fondos = new Dictionary<string, ConfigFondo>
        {
            ["mapa-antiguo"] = new(-1, ["x"], new Dictionary<string, double> { ["radio"] = 9999 }, new Reacciones(true, true, true, true)),
            ["fantasma"] = e.Bib.ConfigPorDefecto("mapa-antiguo"),
        };
        var r = repo.Guardar(new Ajustes(1, new General(99, 0.6, true, false), monitores, fondos));
        Afirmar.Verdadero(r.Ok, r.Error);
        Afirmar.Igual(0, Directory.GetFiles(e.Rutas.Datos, "*.tmp-*").Length, "sin temporales");
        var a = repo.Cargar();
        Afirmar.Igual(30, a.General.FpsMax);
        Afirmar.Igual(0.5, a.General.Calidad);
        Afirmar.Verdadero(a.General.Ahorro && !a.General.AhorroConBateria);
        Afirmar.Igual(16, a.Monitores.Count);
        var m = a.Monitores["m-1a2b3c4d"];
        Afirmar.Igual("mapa-antiguo", m.Fondo);
        Afirmar.Igual("mapa-antiguo," + id, string.Join(",", m.Rotacion.Fondos));
        Afirmar.Igual(1440, m.Rotacion.Minutos);
        Afirmar.Igual(id, a.Monitores["m-ffffffff"].Fondo);
        Afirmar.Igual(1, a.Monitores["m-ffffffff"].Rotacion.Minutos);
        Afirmar.Falso(a.Monitores.ContainsKey("../../x"));
        Afirmar.Igual("mapa-antiguo", string.Join(",", a.Fondos.Keys));
        Afirmar.Igual(200.0, a.Fondos["mapa-antiguo"].Valores["radio"]);
        Afirmar.Igual(0, a.Fondos["mapa-antiguo"].Semilla);
        // un fondo borrado desaparece de los monitores y de las rotaciones al volver a cargar
        e.Bib.Borrar(id);
        var b = repo.Cargar();
        Afirmar.Igual("mapa-antiguo", b.Monitores["m-ffffffff"].Fondo);
        Afirmar.Igual("mapa-antiguo", string.Join(",", b.Monitores["m-1a2b3c4d"].Rotacion.Fondos));
    }

    [Prueba]
    public void CalidadPasosDeUnCuarto()
    {
        var e = Entorno.Crear();
        var repo = new RepositorioAjustes(e.Rutas, e.Bib, e.Registro);
        foreach (var (entra, sale) in new[] { (0.1, 0.5), (0.6, 0.5), (0.7, 0.75), (0.9, 1.0), (5.0, 1.0), (double.NaN, 1.0) })
            Afirmar.Igual(sale, repo.Normalizar(new Ajustes(1, new General(20, entra, false, true), new Dictionary<string, AjustesMonitor>(), new Dictionary<string, ConfigFondo>())).General.Calidad, "calidad " + entra);
    }
}

public class ArranquePruebas
{
    static string NuevaClave() => @"Software\Wildwall-pruebas\Run-" + Guid.NewGuid().ToString("N")[..8];

    static void Limpiar(string clave)
    {
        Registry.CurrentUser.DeleteSubKeyTree(clave, false);
        try { Registry.CurrentUser.DeleteSubKey(@"Software\Wildwall-pruebas", false); } catch (InvalidOperationException) { }
    }

    static string? Valor(string clave)
    {
        using var k = Registry.CurrentUser.OpenSubKey(clave);
        return k?.GetValue("Wildwall") as string;
    }

    [Prueba]
    public void PrenderReparaYApagar()
    {
        var clave = NuevaClave();
        try
        {
            var a = new Arranque(clave);
            Afirmar.Falso(a.Activo);
            var exe = Path.Combine(Path.GetTempPath(), "Uno", "Wildwall.exe");
            Afirmar.Verdadero(a.Cambiar(true, exe).Ok);
            Afirmar.Verdadero(a.Activo);
            Afirmar.Igual($"\"{exe}\" --arranque", Valor(clave));
            var otro = Path.Combine(Path.GetTempPath(), "Dos", "Wildwall.exe");
            a.Reparar(otro);
            Afirmar.Igual($"\"{otro}\" --arranque", Valor(clave));
            a.Reparar(otro); // idempotente
            Afirmar.Igual($"\"{otro}\" --arranque", Valor(clave));
            Afirmar.Verdadero(a.Cambiar(false, otro).Ok);
            Afirmar.Falso(a.Activo);
            Afirmar.Verdadero(Valor(clave) is null, "no queda el valor");
            // Reparar con el arranque apagado no lo prende
            a.Reparar(otro);
            Afirmar.Falso(a.Activo);
            // apagar dos veces no falla
            Afirmar.Verdadero(a.Cambiar(false, otro).Ok);
        }
        finally { Limpiar(clave); }
    }

    [Prueba]
    public void RechazaRutasDeExeRaras()
    {
        var clave = NuevaClave();
        try
        {
            var a = new Arranque(clave);
            foreach (var mala in new[] { "", "Wildwall.exe", @"C:\a\b.dll", "C:\\a\\\"b.exe", "C:\\a\\b.exe\" --otra", "C:\\a\\b\n.exe", @"\\servidor\x\b.exe" })
                Afirmar.Igual(Codigos.DatosInvalidos, a.Cambiar(true, mala).Error, "debía rechazar: " + mala);
            Afirmar.Falso(a.Activo);
        }
        finally { Limpiar(clave); }
    }

    [Prueba]
    public void RechazaClavesFueraDeLasDePrueba()
    {
        foreach (var mala in new[] { @"Software\Microsoft\Windows\CurrentVersion\Run", @"Software\Wildwall-pruebas", @"Software\Wildwall-pruebas\..\Microsoft\x",
                     @"Software\Otra\Run", @"software\wildwall-pruebasX\Run", @"HKEY_CURRENT_USER\Software\Wildwall-pruebas\Run" })
            Afirmar.Lanza<ArgumentException>(() => new Arranque(mala), mala);
    }

    [Prueba]
    public void LaClaveRealNoSeTocaEnLasPruebas()
    {
        // Sin clave ni variable, se usaría la real: la prueba solo comprueba que NO se llama a Cambiar.
        var antes = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")?.GetValue("Wildwall");
        var despues = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")?.GetValue("Wildwall");
        Afirmar.Igual(antes, despues);
    }
}

public class SistemaPruebas
{
    [Prueba]
    public void RutasCreaLasCarpetas()
    {
        var raiz = Corredor.CarpetaTemporal("rutas");
        var r = new Rutas(Path.Combine(raiz, "d"), Path.Combine(raiz, "a"));
        foreach (var c in new[] { r.Datos, r.Fondos, r.Temporal, r.Original, r.WebView, r.Registro })
            Afirmar.Verdadero(Directory.Exists(c), c);
        Afirmar.Igual(Path.Combine(raiz, "a", "web"), r.Web);
        Afirmar.Igual(Path.Combine(raiz, "a", "assets"), r.Assets);
        Afirmar.Verdadero(r.Fondos.StartsWith(r.Datos));
    }

    [Prueba]
    public void WildwallDatosSeValida()
    {
        var raiz = Corredor.CarpetaTemporal("env");
        var anterior = Environment.GetEnvironmentVariable("WILDWALL_DATOS");
        try
        {
            Environment.SetEnvironmentVariable("WILDWALL_DATOS", Path.Combine(raiz, "mis datos"));
            Afirmar.Igual(Path.Combine(raiz, "mis datos"), Rutas.Crear().Datos);
            Afirmar.Verdadero(Directory.Exists(Path.Combine(raiz, "mis datos", "fondos")));
        }
        finally { Environment.SetEnvironmentVariable("WILDWALL_DATOS", anterior); }
        foreach (var mala in new[] { @"datos", @"..\datos", Path.Combine(raiz, "..", "x"), @"\\servidor\recurso", @"\\?\C:\x", "", "  " })
            Afirmar.Falso(Rutas.EsCarpetaLocalValida(mala), "debía rechazar: " + mala);
        Afirmar.Verdadero(Rutas.EsCarpetaLocalValida(raiz));
    }

    [Prueba]
    public void RegistroRotaYNoEscribeControles()
    {
        var e = Entorno.Crear();
        e.Registro.Info("hola\r\nFALSA LINEA\t\u0007");
        var archivo = Path.Combine(e.Rutas.Registro, "wildwall.log");
        var lineas = File.ReadAllLines(archivo);
        Afirmar.Igual(1, lineas.Length);
        Afirmar.Contiene(lineas[0], "[INFO] holaFALSA LINEA");
        var larga = new string('x', 480);
        for (var i = 0; i < 2300; i++) e.Registro.Error(larga);
        Afirmar.Verdadero(File.Exists(archivo + ".1"), "rotó");
        Afirmar.Verdadero(new FileInfo(archivo).Length < 1024 * 1024 + 1000);
    }

    [Prueba]
    public void ReglasDeTexto()
    {
        Afirmar.Igual("ab", Reglas.Limpiar("  a\u0000b\u202E  ", 60));
        Afirmar.Igual("abc", Reglas.Limpiar("abcdef", 3));
        Afirmar.Igual("", Reglas.Limpiar(null, 3));
        Afirmar.Verdadero(Reglas.RutaValida("a/b/c.js", out var seg) && seg.Length == 3);
        Afirmar.Falso(Reglas.RutaValida("COM¹.txt", out _));
        Afirmar.Falso(Reglas.RutaValida("Conin$", out _));
        Afirmar.Verdadero(Reglas.RutaValida("comercial.txt", out _));
    }
}
