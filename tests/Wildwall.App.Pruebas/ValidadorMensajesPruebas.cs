using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

public sealed class ValidadorMensajesPruebas
{
    private const string Origen = "https://fondos.wildwall.example/mapa-antiguo/index.html";
    private long _ahora;

    private ValidadorMensajes Nuevo(List<string>? log = null) => new(() => _ahora, log is null ? null : log.Add);

    [Prueba]
    public void AceptaLosTresTiposDeLaLista()
    {
        var v = Nuevo();
        Afirmar.Igual(TipoMensaje.Hola, v.Validar(Origen, "{\"tipo\":\"hola\"}").Tipo);
        Afirmar.Igual(TipoMensaje.Listo, v.Validar(Origen, "{\"tipo\":\"listo\"}").Tipo);
        var e = v.Validar(Origen, "{\"tipo\":\"error\",\"texto\":\"se rompio\"}");
        Afirmar.Igual(TipoMensaje.Error, e.Tipo);
        Afirmar.Igual<string?>("se rompio", e.Texto);
    }

    [Prueba]
    public void DescartaLoQueNoEsDeLaLista()
    {
        var v = Nuevo();
        foreach (var json in new[] { "{\"tipo\":\"inventado\"}", "{\"tipo\":\"iniciar\"}", "{\"tipo\":1}", "{}", "[]", "5", "\"hola\"", "null",
                     "no es json", "", "{\"tipo\":\"hola\"", "{\"tipo\":[\"hola\"]}" })
        {
            _ahora += 100;
            Afirmar.Igual(TipoMensaje.Descartado, v.Validar(Origen, json).Tipo, json);
        }
    }

    [Prueba]
    public void DescartaOrigenesQueNoSonDelHostDeFondos()
    {
        var v = Nuevo();
        foreach (var origen in new[] { null, "", "https://ui.wildwall.example/index.html", "https://fondos.wildwall.example.evil.com/x", "http://fondos.wildwall.example/x", "file:///C:/x.html" })
        {
            _ahora += 100;
            Afirmar.Igual(TipoMensaje.Descartado, v.Validar(origen, "{\"tipo\":\"hola\"}").Tipo, origen ?? "null");
        }
    }

    [Prueba]
    public void DescartaLoQuePasaDe4096SinParsear()
    {
        var v = Nuevo();
        var enorme = "{\"tipo\":\"error\",\"texto\":\"" + new string('x', 5_000_000) + "\"}";
        Afirmar.Igual(TipoMensaje.Descartado, v.Validar(Origen, enorme).Tipo);
        _ahora += 100;
        var justo = "{\"tipo\":\"listo\",\"x\":\"" + new string('x', ValidadorMensajes.MaximoLargo - 23) + "\"}";
        Afirmar.Igual(ValidadorMensajes.MaximoLargo, justo.Length);
        Afirmar.Igual(TipoMensaje.Listo, v.Validar(Origen, justo).Tipo);
        _ahora += 100;
        Afirmar.Igual(TipoMensaje.Descartado, v.Validar(Origen, justo + " ").Tipo);
    }

    [Prueba]
    public void DescartaLaProfundidadDeMas()
    {
        var v = Nuevo();
        string Anidado(int n) => "{\"tipo\":\"listo\",\"a\":" + string.Concat(Enumerable.Repeat("{\"a\":", n)) + "1" + new string('}', n) + "}";
        Afirmar.Igual(TipoMensaje.Listo, v.Validar(Origen, Anidado(5)).Tipo);
        _ahora += 100;
        Afirmar.Igual(TipoMensaje.Descartado, v.Validar(Origen, Anidado(30)).Tipo);
    }

    [Prueba]
    public void ElTextoDelErrorTiene200CaracteresYSinControles()
    {
        var v = Nuevo();
        var r = v.Validar(Origen, "{\"tipo\":\"error\",\"texto\":\"" + new string('a', 3000) + "\"}");
        Afirmar.Igual(TipoMensaje.Error, r.Tipo);
        Afirmar.Igual(200, r.Texto!.Length);
        _ahora += 100;
        var c = v.Validar(Origen, "{\"tipo\":\"error\",\"texto\":\"uno\\ndos\\u0000tres\\u001b[31m\"}");
        Afirmar.Igual<string?>("unodostres[31m", c.Texto);
        Afirmar.Igual("abc", ValidadorMensajes.Limpiar("a\tb\rc"));
    }

    [Prueba]
    public void UnaRafagaDeDiezMilQuedaAcotadaYAvisaUnaVez()
    {
        var log = new List<string>();
        var v = Nuevo(log);
        var aceptados = 0;
        for (var i = 0; i < 10_000; i++)
            if (v.Validar(Origen, "{\"tipo\":\"listo\"}").Tipo != TipoMensaje.Descartado) aceptados++;
        Afirmar.Verdadero(aceptados <= 25, "aceptados en una rafaga instantanea: " + aceptados);
        Afirmar.Igual(1, log.Count, "lineas de aviso");
        // Pasado un rato, vuelve a aceptar mensajes normales.
        _ahora += 2000;
        Afirmar.Igual(TipoMensaje.Listo, v.Validar(Origen, "{\"tipo\":\"listo\"}").Tipo);
    }

    [Prueba]
    public void LaCadenciaNormalNoSeCorta()
    {
        var v = Nuevo();
        for (var i = 0; i < 200; i++)
        {
            _ahora += 100; // 10 por segundo
            Afirmar.Igual(TipoMensaje.Listo, v.Validar(Origen, "{\"tipo\":\"listo\"}").Tipo);
        }
    }
}
