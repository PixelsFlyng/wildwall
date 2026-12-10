using Wildwall.Contratos;
using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

/// <summary>V4: idioma, pausa, fps reales, captura de miniaturas y tamaño de la ventana de ajustes.</summary>
public sealed class IdiomaYPausaPruebas
{
    static System.Text.Json.JsonElement Datos(string json) => System.Text.Json.JsonDocument.Parse(json).RootElement.Clone();

    [Prueba]
    public void GeneralAceptaIdiomaEsEnONull()
    {
        var actual = new General(30, 1, false, true, "es");
        Afirmar.Verdadero(ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"idioma\":\"en\"}}"), actual, out var g));
        Afirmar.Igual<string?>("en", g.Idioma);
        Afirmar.Verdadero(ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"idioma\":null}}"), actual, out g));
        Afirmar.Igual<string?>(null, g.Idioma);
        Afirmar.Verdadero(ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"ahorro\":true}}"), actual, out g));
        Afirmar.Igual<string?>("es", g.Idioma, "si no viene, queda el que había");
    }

    [Prueba]
    public void GeneralRechazaIdiomasRaros()
    {
        var actual = new General(30, 1, false, true);
        foreach (var crudo in new[] { "\"fr\"", "\"ES\"", "\"\"", "\"<script>\"", "5", "true", "{}", "[]", "\"" + new string('a', 10_000) + "\"" })
            Afirmar.Verdadero(!ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"idioma\":" + crudo + "}}"), actual, out _), crudo.Length > 20 ? "largo" : crudo);
    }

    [Prueba]
    public void IdiomaEfectivoElForzadoYElDeWindowsSiguenIgual()
    {
        Afirmar.Igual("es", Idioma.Detectar(new System.Globalization.CultureInfo("es-AR"), null));
        Afirmar.Igual("en", Idioma.Detectar(new System.Globalization.CultureInfo("es-AR"), "en"));
    }

    [Prueba]
    public void LaPausaLlevaUnBooleano()
    {
        Afirmar.Verdadero(ValidadorAcciones.TryBool(Datos("{\"pausado\":true}"), "pausado", out var p) && p);
        foreach (var crudo in new[] { "1", "\"true\"", "null", "{}" })
            Afirmar.Verdadero(!ValidadorAcciones.TryBool(Datos("{\"pausado\":" + crudo + "}"), "pausado", out _), crudo);
        Afirmar.Verdadero(!ValidadorAcciones.TryBool(Datos("{}"), "pausado", out _));
    }

    [Prueba]
    public void RendimientoSeDecideConLaMismaRegla()
    {
        Afirmar.Verdadero(Rendimiento.EnAhorro(new General(30, 1, true, false), false));
        Afirmar.Verdadero(Rendimiento.EnAhorro(new General(30, 1, false, true), true));
        Afirmar.Falso(Rendimiento.EnAhorro(new General(30, 1, false, false), true));
        Afirmar.Falso(Rendimiento.EnAhorro(new General(30, 1, false, true), false));
    }

    [Prueba]
    public void LosTextosDeLaBandejaCambianDeIdioma()
    {
        Afirmar.Igual("Pausar", Textos.De("bandeja.pausar", "es"));
        Afirmar.Igual("Pause", Textos.De("bandeja.pausar", "en"));
    }
}

public sealed class FpsPruebas
{
    [Prueba]
    public void ParseaEnterosDe0A240ConOSinComillas()
    {
        Afirmar.Igual<int?>(24, MedidorFps.Parsear("\"24\""));
        Afirmar.Igual<int?>(24, MedidorFps.Parsear("24"));
        Afirmar.Igual<int?>(0, MedidorFps.Parsear("\"0\""));
        Afirmar.Igual<int?>(240, MedidorFps.Parsear("\"240\""));
    }

    [Prueba]
    public void IgnoraTodoLoDemasFallaCerrado()
    {
        foreach (var malo in new[] { "\"abc\"", "\"-1\"", "\"999\"", "\"241\"", "\"\"", "\"1.5\"", "\"1e2\"", "\" 24\"", "\"+5\"", "null", "\"٢٤\"", "\"24 fps\"",
                     "\"12345678901234567890\"", new string('1', 5000), "\"<script>\"" })
            Afirmar.Igual<int?>(null, MedidorFps.Parsear(malo), malo.Length > 20 ? "largo" : malo);
        Afirmar.Igual<int?>(null, MedidorFps.Parsear(null));
    }

    [Prueba]
    public void ElFpsDeTodasLasVistasEsElMenorDeLosValidos()
    {
        Afirmar.Igual<int?>(24, MedidorFps.Minimo([30, 24, null, 28]));
        Afirmar.Igual<int?>(null, MedidorFps.Minimo([null, null]));
        Afirmar.Igual<int?>(null, MedidorFps.Minimo([]));
        Afirmar.Igual<int?>(0, MedidorFps.Minimo([0, 30]));
    }

    [Prueba]
    public void ElScriptEsFijoYSoloLeeElDataset()
    {
        Afirmar.Igual("document.documentElement.dataset.fps ?? \"\"", MedidorFps.Script);
    }
}

public sealed class CapturaPruebas
{
    [Prueba]
    public void LaEscalaSaleDelAnchoDeLaVistaNoDelClienteDeWinForms()
    {
        // vista de 1280 px CSS: la captura mide 1280, 1600 o 1920 px a 100, 125 y 150 %.
        Afirmar.Igual(1.0, Captura.Escala(1280, 1280));
        Afirmar.Igual(1.25, Captura.Escala(1600, 1280));
        Afirmar.Igual(1.5, Captura.Escala(1920, 1280));
        Afirmar.Igual(100.0, Captura.Escala(100, 0), "ancho 0 no divide por cero");
    }

    [Prueba]
    public void ElRectanguloSeLlevaAPixelesDeLaCapturaYSeRecorta()
    {
        var o = Captura.Origen(new Rect(100, 40, 320, 180), 1.25, 1600, 900);
        Afirmar.Igual(125, o.X); Afirmar.Igual(50, o.Y); Afirmar.Igual(400, o.Width); Afirmar.Igual(225, o.Height);
        o = Captura.Origen(new Rect(1200, 700, 400, 400), 1.5, 1920, 1080);
        Afirmar.Igual(1800, o.X);
        Afirmar.Igual(120, o.Width, "recortado al borde");
        Afirmar.Igual(30, o.Height);
        Afirmar.Verdadero(Captura.Origen(new Rect(5000, 5000, 10, 10), 1, 1920, 1080).IsEmpty || Captura.Origen(new Rect(5000, 5000, 10, 10), 1, 1920, 1080).Width <= 0);
    }

    [Prueba]
    public void LaVistaVaDe200A10000()
    {
        static System.Text.Json.JsonElement D(string j) => System.Text.Json.JsonDocument.Parse(j).RootElement.Clone();
        Afirmar.Verdadero(ValidadorAcciones.TryVista(D("{\"vista\":{\"ancho\":1280,\"alto\":720}}"), out var v));
        Afirmar.Igual(1280, v.Ancho); Afirmar.Igual(720, v.Alto);
        foreach (var malo in new[] { "{}", "{\"vista\":5}", "{\"vista\":{\"ancho\":199,\"alto\":720}}", "{\"vista\":{\"ancho\":1280,\"alto\":10001}}",
                     "{\"vista\":{\"ancho\":\"1280\",\"alto\":720}}", "{\"vista\":{\"ancho\":1280}}", "{\"vista\":{\"ancho\":0,\"alto\":0}}" })
            Afirmar.Verdadero(!ValidadorAcciones.TryVista(D(malo), out _), malo);
    }
}

public sealed class TamanoVentanaPruebas
{
    [Prueba]
    public void ElMinimoSeConvierteConElDpi()
    {
        Afirmar.Igual(820, TamanoVentana.MinimoCliente(96).Width);
        Afirmar.Igual(1025, TamanoVentana.MinimoCliente(120).Width);
        Afirmar.Igual(1230, TamanoVentana.MinimoCliente(144).Width);
        Afirmar.Igual(840, TamanoVentana.MinimoCliente(144).Height);
    }

    [Prueba]
    public void ElInicialEs1100x720CssAcotadoAl90PorCientoDelArea()
    {
        var grande = new System.Drawing.Rectangle(0, 0, 2560, 1400);
        Afirmar.Igual(1100, TamanoVentana.InicialCliente(96, grande).Width);
        Afirmar.Igual(1650, TamanoVentana.InicialCliente(144, grande).Width);
        var chica = new System.Drawing.Rectangle(0, 0, 1366, 728);
        var t = TamanoVentana.InicialCliente(96, chica);
        Afirmar.Igual(1100, t.Width);
        Afirmar.Igual(655, t.Height);
        var diminuta = new System.Drawing.Rectangle(0, 0, 800, 500);
        t = TamanoVentana.InicialCliente(96, diminuta);
        Afirmar.Verdadero(t.Width >= 820 && t.Height >= 560, "nunca baja del mínimo");
    }
}

/// <summary>C51: el mensaje iconos lleva arrastrando.</summary>
public sealed class MensajeIconosPruebas
{
    [Prueba]
    public void IconosLlevaLosRectsYArrastrando()
    {
        foreach (var arrastrando in new[] { true, false })
        {
            var m = System.Text.Json.JsonSerializer.Serialize(VistaFondo.MensajeIconos([new Rect(1, 2, 3, 4)], arrastrando), Json.Opciones);
            var j = System.Text.Json.JsonDocument.Parse(m).RootElement;
            Afirmar.Igual("iconos", j.GetProperty("tipo").GetString());
            Afirmar.Igual(arrastrando, j.GetProperty("arrastrando").GetBoolean());
            Afirmar.Igual(1, j.GetProperty("rects").GetArrayLength());
        }
    }
}
