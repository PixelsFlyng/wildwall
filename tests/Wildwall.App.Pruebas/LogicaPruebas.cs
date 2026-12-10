using System.Globalization;
using Wildwall.Contratos;
using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

public sealed class RendimientoPruebas
{
    [Prueba]
    public void SinAhorroUsaLosAjustes()
    {
        var (fps, calidad) = Rendimiento.Calcular(new General(30, 1, false, true), enAhorroSistema: false);
        Afirmar.Igual(30, fps);
        Afirmar.Igual(1.0, calidad);
    }

    [Prueba]
    public void AhorroManualBajaLosTopes()
    {
        var (fps, calidad) = Rendimiento.Calcular(new General(30, 1, true, false), false);
        Afirmar.Igual(20, fps);
        Afirmar.Igual(0.75, calidad);
    }

    [Prueba]
    public void BateriaSoloCuentaSiEstaActivadaLaOpcion()
    {
        Afirmar.Igual(20, Rendimiento.Calcular(new General(30, 1, false, true), true).FpsMax);
        Afirmar.Igual(30, Rendimiento.Calcular(new General(30, 1, false, false), true).FpsMax);
    }

    [Prueba]
    public void NoSubeLoQueYaEstabaMasBajo()
    {
        var (fps, calidad) = Rendimiento.Calcular(new General(15, 0.5, true, false), false);
        Afirmar.Igual(15, fps);
        Afirmar.Igual(0.5, calidad);
    }

    [Prueba]
    public void AcotaValoresFueraDeRango()
    {
        var (fps, calidad) = Rendimiento.Calcular(new General(500, 9, false, false), false);
        Afirmar.Igual(30, fps);
        Afirmar.Igual(1.0, calidad);
    }
}

public sealed class PlanRotacionPruebas
{
    private static readonly DateTime T0 = new(2026, 1, 1, 12, 0, 0);
    private static bool Existen(string _) => true;

    private static PlanRotacion Plan(int minutos, params string[] fondos)
    {
        var plan = new PlanRotacion();
        plan.Configurar(new Rotacion(true, fondos, minutos), T0);
        return plan;
    }

    [Prueba]
    public void CambiaAlVencerYSigueLaLista()
    {
        var plan = Plan(1, "a", "b", "c");
        Afirmar.Igual<string?>(null, plan.Avanzar(T0.AddSeconds(30), false, "a", Existen));
        Afirmar.Igual<string?>("b", plan.Avanzar(T0.AddSeconds(61), false, "a", Existen));
        Afirmar.Igual<string?>(null, plan.Avanzar(T0.AddSeconds(90), false, "b", Existen));
        Afirmar.Igual<string?>("c", plan.Avanzar(T0.AddSeconds(125), false, "b", Existen));
        Afirmar.Igual<string?>("a", plan.Avanzar(T0.AddSeconds(190), false, "c", Existen));
    }

    [Prueba]
    public void SalteaLosFondosBorrados()
    {
        var plan = Plan(1, "a", "b", "c");
        Afirmar.Igual<string?>("c", plan.Siguiente("a", f => f != "b"));
    }

    [Prueba]
    public void SiElMonitorEstaPausadoEsperaAlDespausar()
    {
        var plan = Plan(1, "a", "b");
        Afirmar.Igual<string?>(null, plan.Avanzar(T0.AddMinutes(5), true, "a", Existen));
        Afirmar.Igual<string?>(null, plan.Avanzar(T0.AddMinutes(6), true, "a", Existen));
        Afirmar.Igual<string?>("b", plan.Avanzar(T0.AddMinutes(7), false, "a", Existen));
    }

    [Prueba]
    public void ApagadaOSinOtroFondoNoCambiaNada()
    {
        var apagada = new PlanRotacion();
        apagada.Configurar(new Rotacion(false, ["a", "b"], 1), T0);
        Afirmar.Igual<string?>(null, apagada.Avanzar(T0.AddHours(1), false, "a", Existen));
        Afirmar.Igual<string?>(null, Plan(1, "a").Siguiente("a", Existen));
        Afirmar.Igual<string?>(null, Plan(1).Siguiente("a", Existen));
        Afirmar.Igual<string?>(null, Plan(1, "a", "b").Siguiente("a", f => f == "a"));
    }

    [Prueba]
    public void SiElActualNoEstaEnLaListaArrancaPorElPrimero()
    {
        Afirmar.Igual<string?>("a", Plan(1, "a", "b").Siguiente("otro", Existen));
    }

    [Prueba]
    public void ReconfigurarReiniciaElReloj()
    {
        var plan = Plan(10, "a", "b");
        plan.Configurar(new Rotacion(true, ["a", "b"], 10), T0.AddMinutes(9));
        Afirmar.Igual<string?>(null, plan.Avanzar(T0.AddMinutes(12), false, "a", Existen));
        Afirmar.Igual<string?>("b", plan.Avanzar(T0.AddMinutes(20), false, "a", Existen));
    }
}

public sealed class IdiomaPruebas
{
    [Prueba]
    public void EspanolDeCualquierPaisEsEs()
    {
        Afirmar.Igual("es", Idioma.Detectar(new CultureInfo("es-AR"), null));
        Afirmar.Igual("es", Idioma.Detectar(new CultureInfo("es-ES"), null));
    }

    [Prueba]
    public void LoDemasEsEn()
    {
        Afirmar.Igual("en", Idioma.Detectar(new CultureInfo("en-US"), null));
        Afirmar.Igual("en", Idioma.Detectar(new CultureInfo("fr-FR"), null));
    }

    [Prueba]
    public void ElForzadoManda()
    {
        Afirmar.Igual("en", Idioma.Detectar(new CultureInfo("es-AR"), "en"));
        Afirmar.Igual("es", Idioma.Detectar(new CultureInfo("fr-FR"), "es"));
        Afirmar.Igual("es", Idioma.Detectar(new CultureInfo("es-AR"), "xx"));
    }
}

public sealed class TextosPruebas
{
    [Prueba]
    public void LosTextosDeLaBandejaEstanEnLosDosIdiomas()
    {
        foreach (var clave in new[] { "bandeja.abrir", "bandeja.pausar", "bandeja.reanudar", "bandeja.siguiente", "bandeja.salir", "bandeja.globo" })
        {
            var es = Textos.De(clave, "es");
            var en = Textos.De(clave, "en");
            Afirmar.Verdadero(es != clave && en != clave, clave);
            Afirmar.Verdadero(es != en || clave == "bandeja.siguiente" && false, clave + " igual en los dos idiomas");
        }
    }
}
