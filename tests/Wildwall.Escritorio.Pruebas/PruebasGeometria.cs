using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

public class PruebasGeometria
{
    // Un monitor a la izquierda del principal (coordenadas negativas) y el principal.
    static readonly Rect[] Dos = [new(-1920, 0, 1920, 1080), new(0, 0, 2560, 1440)];

    [Prueba]
    public void RelativoAlMonitor()
    {
        Afirmar.Igual(new Rect(80, 100, 300, 200), Geometria.Relativo(new Rect(2000, 100, 300, 200), new Rect(1920, 0, 2560, 1440)));
        Afirmar.Igual(new Rect(1820, 50, 50, 50), Geometria.Relativo(new Rect(-100, 50, 50, 50), Dos[0]));
    }

    [Prueba]
    public void RecortaAlMonitorMasElMargen()
    {
        var m = new Rect(0, 0, 1920, 1080);
        Afirmar.Igual(new Rect(-200, -200, 2320, 1480), Geometria.Recortar(new Rect(-5000, -5000, 10000, 10000), m));
        Afirmar.Igual(new Rect(10, 10, 100, 100), Geometria.Recortar(new Rect(10, 10, 100, 100), m));
        Afirmar.Igual<Rect?>(null, Geometria.Recortar(new Rect(3000, 0, 100, 100), m));
    }

    [Prueba]
    public void VentanaEntreDosMonitoresVaALosDos()
    {
        var res = Geometria.AsignarVentanas([new Rect(-300, 100, 600, 400)], Dos);
        Afirmar.Igual(1, res[0].Count);
        Afirmar.Igual(1, res[1].Count);
        Afirmar.Igual(new Rect(1620, 100, 500, 400), res[0][0]);   // recortada a 1920 + 200 de margen
        Afirmar.Igual(new Rect(-200, 100, 500, 400), res[1][0]);   // recortada a −200
    }

    [Prueba]
    public void VentanasConservanElOrdenZYElTope()
    {
        var ventanas = Enumerable.Range(0, 100).Select(i => new Rect(i, i, 300, 300)).ToList();
        var res = Geometria.AsignarVentanas(ventanas, Dos);
        Afirmar.Igual(0, res[0].Count);
        Afirmar.Igual(Geometria.TopeVentanas, res[1].Count);
        Afirmar.Igual(new Rect(0, 0, 300, 300), res[1][0]);
        Afirmar.Igual(new Rect(63, 63, 300, 300), res[1][63]);
    }

    [Prueba]
    public void IconoVaAlMonitorDeSuCentro()
    {
        var res = Geometria.AsignarIconos([new Rect(-40, 10, 75, 100), new Rect(-30, 10, 75, 100), new Rect(5000, 10, 75, 100)], Dos);
        Afirmar.Igual(1, res[0].Count);
        Afirmar.Igual(new Rect(1880, 10, 75, 100), res[0][0]);
        Afirmar.Igual(1, res[1].Count);
        Afirmar.Igual(new Rect(-30, 10, 75, 100), res[1][0]);   // el centro cae en el principal
    }

    [Prueba]
    public void MonitorMayorYCubre()
    {
        Afirmar.Igual(1, Geometria.MonitorMayor(new Rect(-100, 0, 1000, 500), Dos));
        Afirmar.Igual(-1, Geometria.MonitorMayor(new Rect(9000, 0, 10, 10), Dos));
        Afirmar.Verdadero(Geometria.Cubre(new Rect(-1920, 0, 1920, 1080), Dos[0]));
        Afirmar.Falso(Geometria.Cubre(new Rect(-1920, 0, 1920, 1040), Dos[0]));
    }
}
