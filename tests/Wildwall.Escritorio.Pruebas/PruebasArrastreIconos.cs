using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

/// <summary>C51: el host avisa al apretar y al soltar el botón principal sobre el escritorio.</summary>
public class PruebasArrastreIconos
{
    [Prueba]
    public void ApretarFueraDelEscritorioNoRetiene()
    {
        var a = new ArrastreIconos();
        var p = a.Avanzar(true, false, false, 0);
        Afirmar.Falso(p.Empezo || a.Activo);
        Afirmar.Falso(a.Avanzar(false, false, false, 100).PedirLectura, "soltar no pide lectura");
        Afirmar.Falso(a.Avanzar(false, false, false, 1000).Termino);
    }

    [Prueba]
    public void ApretarYSoltarSinMoverPideLecturaYTerminaConLaLectura()
    {
        var a = new ArrastreIconos();
        Afirmar.Verdadero(a.Avanzar(true, true, false, 0).Empezo);
        Afirmar.Verdadero(a.Activo);
        Afirmar.Falso(a.Avanzar(true, false, false, 40).Empezo, "apretado sigue sin avisar de nuevo");
        var suelta = a.Avanzar(false, false, false, 200);
        Afirmar.Verdadero(suelta.PedirLectura);
        Afirmar.Falso(suelta.Termino);
        Afirmar.Verdadero(a.Activo, "sigue hasta que llegue la lectura");
        var lectura = a.Avanzar(false, false, true, 260);
        Afirmar.Verdadero(lectura.Termino);
        Afirmar.Falso(a.Activo);
    }

    [Prueba]
    public void ConDosMonitoresElFinVaAunqueSoloCambieUno()
    {
        var a = new ArrastreIconos();
        a.Avanzar(true, true, false, 0);
        a.Avanzar(false, false, false, 200);
        var paso = a.AlLlegarLectura(260);
        Afirmar.Verdadero(paso.Termino);
        Afirmar.Verdadero(ArrastreIconos.AvisarFin(paso, new[] { false, true }), "cambió solo el monitor 2");
        Afirmar.Verdadero(ArrastreIconos.AvisarFin(paso, new[] { true, false }), "cambió solo el monitor 1");
        Afirmar.Verdadero(ArrastreIconos.AvisarFin(paso, new[] { false, false }), "no cambió ninguno");
        Afirmar.Falso(ArrastreIconos.AvisarFin(a.AlLlegarLectura(300), new[] { true, true }), "una lectura suelta no termina nada");
    }

    [Prueba]
    public void SoltarSinLecturaTerminaALos300Ms()
    {
        var a = new ArrastreIconos();
        a.Avanzar(true, true, false, 0);
        a.Avanzar(false, false, false, 1000);
        Afirmar.Falso(a.Avanzar(false, false, false, 1000 + ArrastreIconos.EsperaLecturaMs - 1).Termino);
        Afirmar.Verdadero(a.Avanzar(false, false, false, 1000 + ArrastreIconos.EsperaLecturaMs).Termino);
        Afirmar.Falso(a.Activo);
        Afirmar.Falso(a.Avanzar(false, false, false, 1000 + ArrastreIconos.EsperaLecturaMs + 40).Termino, "termina una sola vez");
    }

    [Prueba]
    public void DespuesDeSoltarPideDosLecturasMasALos250YLos700Ms()
    {
        var a = new ArrastreIconos();
        a.Avanzar(true, true, false, 0);
        a.Avanzar(false, false, false, 1000);
        a.Avanzar(false, false, true, 1050);
        Afirmar.Falso(a.Avanzar(false, false, false, 1200).PedirLectura);
        Afirmar.Verdadero(a.Avanzar(false, false, false, 1250).PedirLectura);
        Afirmar.Falso(a.Avanzar(false, false, false, 1600).PedirLectura);
        Afirmar.Verdadero(a.Avanzar(false, false, false, 1700).PedirLectura);
        Afirmar.Falso(a.Avanzar(false, false, false, 5000).PedirLectura, "no hay más");
    }

    [Prueba]
    public void ApretadoMasDe30SegundosVuelveAFalse()
    {
        var a = new ArrastreIconos();
        a.Avanzar(true, true, false, 0);
        Afirmar.Falso(a.Avanzar(true, false, false, ArrastreIconos.TopeMs).Termino);
        Afirmar.Verdadero(a.Avanzar(true, false, false, ArrastreIconos.TopeMs + 40).Termino);
        Afirmar.Falso(a.Activo);
        Afirmar.Falso(a.Avanzar(true, false, false, ArrastreIconos.TopeMs + 80).Empezo, "sigue apretado: no vuelve a empezar");
        Afirmar.Falso(a.Avanzar(false, false, false, ArrastreIconos.TopeMs + 120).PedirLectura, "al soltar ya no hay arrastre");
        Afirmar.Verdadero(a.Avanzar(true, true, false, ArrastreIconos.TopeMs + 200).Empezo, "un apretón nuevo vuelve a contar");
    }

    [Prueba]
    public void UnaLecturaSueltaMientrasSeArrastraNoLoCierra()
    {
        var a = new ArrastreIconos();
        a.Avanzar(true, true, false, 0);
        Afirmar.Falso(a.Avanzar(true, false, true, 500).Termino, "la lectura de respaldo de 1 s no cuenta");
        Afirmar.Verdadero(a.Activo);
    }
}
