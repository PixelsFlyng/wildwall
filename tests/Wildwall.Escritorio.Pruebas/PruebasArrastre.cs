using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

public class PruebasArrastre
{
    [Prueba]
    public void ArrastrandoDesdeElInicioHastaElFin()
    {
        var a = new EstadoArrastre();
        Afirmar.Falso(a.Activo(0));
        a.Empezo(1000);
        Afirmar.Verdadero(a.Activo(1000));
        Afirmar.Verdadero(a.Activo(20_000));
        a.Termino();
        Afirmar.Falso(a.Activo(20_001));
    }

    [Prueba]
    public void VuelveAFalseSoloSiPasan30SegundosSinElFin()
    {
        var a = new EstadoArrastre();
        a.Empezo(1000);
        Afirmar.Verdadero(a.Activo(1000 + EstadoArrastre.TopeMs));
        Afirmar.Falso(a.Activo(1000 + EstadoArrastre.TopeMs + 1));
        Afirmar.Falso(a.Activo(1000 + EstadoArrastre.TopeMs + 2), "no revive");
        a.Empezo(50_000);
        Afirmar.Verdadero(a.Activo(50_001), "un arrastre nuevo vuelve a contar");
    }
}

/// <summary>C36: la sesión bloqueada pausa todos los monitores; al desbloquear se reanudan y hay que volver a pedir los íconos.</summary>
public class PruebasSesion
{
    static readonly Rect[] Dos = [new(0, 0, 1920, 1080), new(1920, 0, 2560, 1440)];

    static bool[] Decidir(bool bloqueada, params Cubriente[] cubrientes) => DecisionPausa.Decidir(Dos, cubrientes, bloqueada, false, false);

    static SeguimientoPausa Nuevo()
    {
        var s = new SeguimientoPausa();
        s.Reiniciar(2);
        return s;
    }

    [Prueba]
    public void BloquearPausaTodosYDesbloquearLosReanudaYPideIconos()
    {
        var s = Nuevo();
        Afirmar.Falso(s.Todo);

        var cambios = s.Aplicar(Decidir(true), out var reanudo);
        Afirmar.Igual("0,1", string.Join(",", cambios));
        Afirmar.Falso(reanudo);
        Afirmar.Verdadero(s.Todo && s[0] && s[1]);

        Afirmar.Igual(0, s.Aplicar(Decidir(true), out reanudo).Count, "sin cambios no avisa");

        cambios = s.Aplicar(Decidir(false), out reanudo);
        Afirmar.Igual("0,1", string.Join(",", cambios));
        Afirmar.Verdadero(reanudo, "hay que volver a pedir los íconos");
        Afirmar.Falso(s.Todo || s[0] || s[1]);
    }

    [Prueba]
    public void DesbloquearConUnaMaximizadaDejaPausadoSoloEseMonitor()
    {
        var s = Nuevo();
        var maximizada = new Cubriente(new Rect(1920, 0, 2560, 1392), true);
        s.Aplicar(Decidir(true, maximizada), out _);
        var cambios = s.Aplicar(Decidir(false, maximizada), out var reanudo);
        Afirmar.Igual("0", string.Join(",", cambios));
        Afirmar.Verdadero(reanudo);
        Afirmar.Verdadero(!s[0] && s[1]);
    }

    [Prueba]
    public void ReiniciarVuelveATodoActivo()
    {
        var s = Nuevo();
        s.Aplicar(Decidir(true), out _);
        s.Reiniciar(3);
        Afirmar.Igual(3, s.Cantidad);
        Afirmar.Falso(s.Todo);
        Afirmar.Falso(s[2]);
        Afirmar.Falso(s[7], "fuera de rango no está pausado");
    }
}
