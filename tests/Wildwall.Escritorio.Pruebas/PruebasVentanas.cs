using Wildwall.Contratos;
using Wildwall.Escritorio;
using Wildwall.Pruebas;

namespace Wildwall.Escritorio.Pruebas;

/// <summary>Ventana falsa: cuenta qué le preguntan para comprobar que lo caro se pide al final.</summary>
internal struct VentanaFalsa : IDatosVentana
{
    public bool visible = true, minimizada, esLienzo, claseExcluida, oculta, maximizada;
    public uint estilo = FiltroVentanas.WS_CAPTION, estiloEx;
    public Rect marco = new(100, 100, 800, 600);
    public int preguntasCaras;

    public VentanaFalsa() { }

    public readonly bool Visible => visible;
    public readonly bool Minimizada => minimizada;
    public readonly bool EsLienzo => esLienzo;
    public readonly uint Estilo => estilo;
    public readonly uint EstiloEx => estiloEx;
    public bool ClaseExcluida { get { preguntasCaras++; return claseExcluida; } }
    public bool Oculta { get { preguntasCaras++; return oculta; } }
    public Rect Marco { get { preguntasCaras++; return marco; } }
    public readonly bool Maximizada => maximizada;
}

public class PruebasVentanas
{
    static TipoVentana Tipo(VentanaFalsa v) => FiltroVentanas.Clasificar(ref v);

    [Prueba] public void NormalConBarraEsVentana() => Afirmar.Igual(TipoVentana.Ventana, Tipo(new VentanaFalsa()));
    [Prueba] public void InvisibleSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { visible = false }));
    [Prueba] public void MinimizadaSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { minimizada = true }));
    [Prueba] public void OcultaPorDwmSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { oculta = true }));
    [Prueba] public void LienzoPropioSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { esLienzo = true }));
    [Prueba] public void ClaseDelEscritorioSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { claseExcluida = true }));
    [Prueba] public void ChicaSeIgnora() => Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { marco = new Rect(0, 0, 49, 300) }));
    [Prueba] public void MaximizadaSeMarca() => Afirmar.Igual(TipoVentana.Maximizada, Tipo(new VentanaFalsa { maximizada = true }));
    [Prueba] public void SinBarraSoloCuentaParaLaPausa() => Afirmar.Igual(TipoVentana.SinMarco, Tipo(new VentanaFalsa { estilo = 0 }));

    [Prueba]
    public void HerramientaSeIgnoraSalvoQueSeaDeLaBarra()
    {
        Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { estiloEx = FiltroVentanas.WS_EX_TOOLWINDOW }));
        Afirmar.Igual(TipoVentana.Ventana, Tipo(new VentanaFalsa { estilo = 0, estiloEx = FiltroVentanas.WS_EX_TOOLWINDOW | FiltroVentanas.WS_EX_APPWINDOW }));
    }

    [Prueba]
    public void CapaTransparenteSeIgnoraPeroSoloCapaNo()
    {
        Afirmar.Igual(TipoVentana.Ignorar, Tipo(new VentanaFalsa { estiloEx = FiltroVentanas.WS_EX_LAYERED | FiltroVentanas.WS_EX_TRANSPARENT }));
        Afirmar.Igual(TipoVentana.Ventana, Tipo(new VentanaFalsa { estiloEx = FiltroVentanas.WS_EX_LAYERED }));
    }

    [Prueba]
    public void LoCaroSePreguntaAlFinal()
    {
        var v = new VentanaFalsa { visible = false };
        FiltroVentanas.Clasificar(ref v);
        Afirmar.Igual(0, v.preguntasCaras, "una ventana invisible no debería pedir clase, DWM ni marco");
        v = new VentanaFalsa { estiloEx = FiltroVentanas.WS_EX_TOOLWINDOW };
        FiltroVentanas.Clasificar(ref v);
        Afirmar.Igual(0, v.preguntasCaras, "una ventana de herramientas no debería pedir clase, DWM ni marco");
    }
}
