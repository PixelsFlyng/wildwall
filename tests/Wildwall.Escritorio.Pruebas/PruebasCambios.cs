using System.Text.RegularExpressions;
using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

public class PruebasCambios
{
    [Prueba]
    public void SoloEmiteSiCambio()
    {
        var u = new UltimosValores();
        Afirmar.Verdadero(u.Actualizar("m-1", [new Rect(1, 2, 3, 4)]));
        Afirmar.Falso(u.Actualizar("m-1", new List<Rect> { new(1, 2, 3, 4) }));
        Afirmar.Verdadero(u.Actualizar("m-1", [new Rect(1, 2, 3, 5)]));
        Afirmar.Verdadero(u.Actualizar("m-1", []));
        Afirmar.Falso(u.Actualizar("m-1", []));
        Afirmar.Verdadero(u.Actualizar("m-2", []), "un monitor nuevo emite aunque esté vacío");
        Afirmar.Igual(0, u.Obtener("m-x").Count);
    }

    [Prueba]
    public void PunteroSoloSiCambiaYSalidaUnaVez()
    {
        var ev = new List<string>();
        var s = new SeguidorPuntero((id, x, y, d) => ev.Add($"{id}:{x},{y},{d}"), (id, x, y) => ev.Add($"clic {id}:{x},{y}"));
        s.Paso("m-a", 10, 20, false);
        s.Paso("m-a", 10, 20, false);
        s.Paso("m-a", 11, 20, false);
        s.Paso(null, 0, 0, false);
        s.Paso(null, 5, 5, false);
        s.Paso("m-b", 1, 1, false);
        s.Paso("m-a", 2, 2, false);
        Afirmar.Igual("m-a:10,20,True|m-a:11,20,True|m-a:11,20,False|m-b:1,1,True|m-b:1,1,False|m-a:2,2,True", string.Join("|", ev));
    }

    [Prueba]
    public void ClicSoloAlApretarSobreElEscritorio()
    {
        var clics = new List<string>();
        var s = new SeguidorPuntero((_, _, _, _) => { }, (id, x, y) => clics.Add($"{id}:{x},{y}"));
        s.Paso("m-a", 5, 5, true);    // apretó sobre el escritorio
        s.Paso("m-a", 6, 5, true);    // sigue apretado: no repite
        s.Paso("m-a", 6, 5, false);
        s.Paso(null, 0, 0, true);     // apretó fuera del escritorio
        s.Paso("m-a", 7, 7, true);    // entró con el botón apretado: no es un clic nuevo
        s.Paso("m-a", 7, 7, false);
        s.Paso("m-a", 8, 8, true);
        Afirmar.Igual("m-a:5,5|m-a:8,8", string.Join("|", clics));
    }

    [Prueba]
    public void SoltarAvisaQueSalio()
    {
        var ev = new List<bool>();
        var s = new SeguidorPuntero((_, _, _, d) => ev.Add(d), (_, _, _) => { });
        s.Paso("m-a", 1, 1, false);
        s.Soltar();
        s.Soltar();
        Afirmar.Igual("True,False", string.Join(",", ev));
    }

    [Prueba]
    public void IdDeMonitorEstableYSinElDeviceId()
    {
        const string dispositivo = @"\\?\DISPLAY#DEL40B6#5&2b3c4d5e&0&UID4353#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}";
        var id = IdMonitor.Calcular(dispositivo, @"\\.\DISPLAY1");
        Afirmar.Igual(id, IdMonitor.Calcular(dispositivo, @"\\.\DISPLAY2"), "depende del DeviceID, no del número de pantalla");
        Afirmar.Verdadero(Regex.IsMatch(id, "^m-[0-9a-f]{8}$"), id);
        foreach (var parte in new[] { "DEL40B6", "DISPLAY", "UID4353", "e6f07b5f" })
            Afirmar.Falso(id.Contains(parte, StringComparison.OrdinalIgnoreCase), $"el id no puede llevar '{parte}'");
        Afirmar.Falso(id == IdMonitor.Calcular(dispositivo.Replace("DEL40B6", "SAM0F12"), @"\\.\DISPLAY1"));
        Afirmar.Igual(IdMonitor.Calcular(null, @"\\.\DISPLAY3"), IdMonitor.Calcular("", @"\\.\DISPLAY3"));
    }

    [Prueba]
    public void MonitoresRealesNumeradosDeIzquierdaADerecha()
    {
        // Solo lectura: enumera los monitores de esta PC.
        var a = Monitores.Listar();
        var b = Monitores.Listar();
        Afirmar.Verdadero(a.Count >= 1, "al menos un monitor");
        Afirmar.Igual(string.Join(",", a.Select(m => m.Info.Id)), string.Join(",", b.Select(m => m.Info.Id)));
        for (int i = 0; i < a.Count; i++)
        {
            Afirmar.Igual(i + 1, a[i].Info.Numero);
            Afirmar.Verdadero(Regex.IsMatch(a[i].Info.Id, "^m-[0-9a-f]{8}$"));
            if (i > 0) Afirmar.Verdadero(a[i].Info.Limites.X >= a[i - 1].Info.Limites.X);
        }
        Afirmar.Igual(1, a.Count(m => m.Info.Principal));
    }

    [Prueba]
    public void AhorroConBateriaOAhorroDeWindows()
    {
        Afirmar.Verdadero(Energia.Decidir(0, 0));
        Afirmar.Verdadero(Energia.Decidir(1, 1));
        Afirmar.Falso(Energia.Decidir(1, 0));
        Afirmar.Falso(Energia.Decidir(255, 0));
    }
}
