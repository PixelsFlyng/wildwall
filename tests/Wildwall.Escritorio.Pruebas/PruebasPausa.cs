using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

public class PruebasPausa
{
    // Dos monitores: 1920×1080 a la izquierda y 2560×1440 a la derecha.
    static readonly Rect[] Dos = [new(0, 0, 1920, 1080), new(1920, 0, 2560, 1440)];

    /// <summary>Lo mismo que hace el escritorio: filtrar y después decidir.</summary>
    static bool[] Pausa(params VentanaFalsa[] ventanas) => Pausa(false, false, false, ventanas);

    static bool[] Pausa(bool bloqueada, bool apagada, bool sistema, params VentanaFalsa[] ventanas)
    {
        var cubrientes = new List<Cubriente>();
        foreach (var original in ventanas)
        {
            var v = original;
            var tipo = FiltroVentanas.Clasificar(ref v);
            if (tipo != TipoVentana.Ignorar) cubrientes.Add(new Cubriente(v.marco, tipo == TipoVentana.Maximizada));
        }
        return DecisionPausa.Decidir(Dos, cubrientes, bloqueada, apagada, sistema);
    }

    static void Es(bool[] esperado, bool[] real) =>
        Afirmar.Igual(string.Join(",", esperado), string.Join(",", real));

    [Prueba] public void SinVentanasNadaPausado() => Es([false, false], Pausa());

    [Prueba]
    public void MaximizadaPausaSoloSuMonitor() =>
        Es([false, true], Pausa(new VentanaFalsa { maximizada = true, marco = new(1920, 0, 2560, 1392) }));

    [Prueba]
    public void MaximizadaQueAsomaVaAlMonitorConMasSuperficie() =>
        Es([true, false], Pausa(new VentanaFalsa { maximizada = true, marco = new(-8, -8, 1936, 1048) }));

    [Prueba]
    public void PantallaCompletaSinBarraPausaElMonitorQueCubre() =>
        Es([true, false], Pausa(new VentanaFalsa { estilo = 0, marco = new(0, 0, 1920, 1080) }));

    [Prueba]
    public void VentanaNormalNoPausa() =>
        Es([false, false], Pausa(new VentanaFalsa { marco = new(100, 100, 1700, 900) }));

    [Prueba]
    public void MaximizadaOcultaNoPausa() =>
        Es([false, false], Pausa(new VentanaFalsa { maximizada = true, oculta = true, marco = new(0, 0, 1920, 1040) }));

    [Prueba]
    public void MaximizadaMinimizadaNoPausa() =>
        Es([false, false], Pausa(new VentanaFalsa { maximizada = true, minimizada = true, marco = new(0, 0, 1920, 1040) }));

    [Prueba] public void SesionBloqueadaPausaTodo() => Es([true, true], Pausa(true, false, false));
    [Prueba] public void PantallaApagadaPausaTodo() => Es([true, true], Pausa(false, true, false));
    [Prueba] public void PantallaCompletaDelSistemaPausaTodo() => Es([true, true], Pausa(false, false, true));

    [Prueba]
    public void DosMaximizadasPausanLosDos() =>
        Es([true, true], Pausa(
            new VentanaFalsa { maximizada = true, marco = new(0, 0, 1920, 1040) },
            new VentanaFalsa { maximizada = true, marco = new(1920, 0, 2560, 1392) }));
}
