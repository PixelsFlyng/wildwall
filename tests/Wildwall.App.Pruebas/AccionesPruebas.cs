using System.Text.Json;
using Wildwall.Contratos;
using Wildwall.Pruebas;

namespace Wildwall.App.Pruebas;

public sealed class AccionesPruebas
{
    private static JsonElement Datos(string json) => JsonDocument.Parse(json).RootElement.Clone();

    [Prueba]
    public void LeeUnSobreValido()
    {
        var l = ValidadorAcciones.Leer("{\"id\":7,\"accion\":\"fondo.aplicar\",\"datos\":{\"monitor\":\"todos\",\"fondo\":\"cosmos\"}}");
        Afirmar.Verdadero(l.Peticion is not null, "peticion");
        Afirmar.Igual(7L, l.Peticion!.Id);
        Afirmar.Igual("fondo.aplicar", l.Peticion.Accion);
    }

    [Prueba]
    public void UnaAccionDesconocidaEsAccionInvalidaYConservaElId()
    {
        foreach (var accion in new[] { "formatear.disco", "fondo.aplicar ", "FONDO.APLICAR", "", "__proto__", "fondo.aplicar;calc" })
        {
            var l = ValidadorAcciones.Leer("{\"id\":3,\"accion\":\"" + accion + "\"}");
            Afirmar.Igual(Codigos.AccionInvalida, l.Error, accion);
            Afirmar.Igual<long?>(3, l.Id);
            Afirmar.Verdadero(l.Peticion is null);
        }
    }

    [Prueba]
    public void LosSobresRarosSeRechazan()
    {
        foreach (var json in new[] { null, "", "no es json", "[]", "5", "{}", "{\"id\":-1,\"accion\":\"estado\"}", "{\"id\":1.5,\"accion\":\"estado\"}",
                     "{\"id\":\"1\",\"accion\":\"estado\"}", "{\"id\":1,\"accion\":\"estado\"" })
            Afirmar.Igual(Codigos.DatosInvalidos, ValidadorAcciones.Leer(json).Error, json ?? "null");
    }

    [Prueba]
    public void UnaAccionQueNoEsTextoEsAccionInvalida()
    {
        Afirmar.Igual(Codigos.AccionInvalida, ValidadorAcciones.Leer("{\"id\":1,\"accion\":5}").Error);
        Afirmar.Igual(Codigos.AccionInvalida, ValidadorAcciones.Leer("{\"id\":1}").Error);
    }

    [Prueba]
    public void UnMensajeDeMasDe512KbSeDescarta()
    {
        var enorme = "{\"id\":1,\"accion\":\"estado\",\"datos\":\"" + new string('x', ValidadorAcciones.MaximoMensaje) + "\"}";
        Afirmar.Igual(Codigos.DatosInvalidos, ValidadorAcciones.Leer(enorme).Error);
    }

    [Prueba]
    public void UnJsonMuyProfundoSeDescarta()
    {
        var profundo = "{\"id\":1,\"accion\":\"estado\",\"datos\":" + string.Concat(Enumerable.Repeat("[", 200)) + new string(']', 200) + "}";
        Afirmar.Igual(Codigos.DatosInvalidos, ValidadorAcciones.Leer(profundo).Error);
    }

    [Prueba]
    public void LosIdsDeFondoSoloAdmitenMinusculasDigitosYGuiones()
    {
        foreach (var bueno in new[] { "cosmos", "mapa-antiguo", "u-1a2b3c4d", "a" })
            Afirmar.Verdadero(ValidadorAcciones.TryId(Datos("{\"fondo\":\"" + bueno + "\"}"), "fondo", out _), bueno);
        foreach (var malo in new[] { "", "../x", "..\\\\x", "A", "con espacio", "a/b", "a.b", "<script>", "a%2e", new string('a', 41), "u_1", "ñandú" })
            Afirmar.Verdadero(!ValidadorAcciones.TryId(Datos("{\"fondo\":\"" + malo + "\"}"), "fondo", out _), malo);
        Afirmar.Verdadero(!ValidadorAcciones.TryId(Datos("{\"fondo\":5}"), "fondo", out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryId(Datos("{}"), "fondo", out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryId(Datos("[]"), "fondo", out _));
    }

    [Prueba]
    public void UnNombreConScriptEsDatoYSeConservaTalCual()
    {
        Afirmar.Verdadero(ValidadorAcciones.TryNombre(Datos("{\"nombre\":\"  <script>alert(1)</script>  \"}"), "nombre", out var nombre));
        Afirmar.Igual("<script>alert(1)</script>", nombre);
        Afirmar.Verdadero(ValidadorAcciones.TryNombre(Datos("{\"nombre\":\"Mi fondo \\\"raro\\\" 🌊\"}"), "nombre", out _));
    }

    [Prueba]
    public void LosNombresVaciosLargosOConControlesSeRechazan()
    {
        foreach (var json in new[] { "{\"nombre\":\"\"}", "{\"nombre\":\"   \"}", "{\"nombre\":\"" + new string('a', 41) + "\"}",
                     "{\"nombre\":\"a\\nb\"}", "{\"nombre\":\"a\\u0000b\"}", "{\"nombre\":null}", "{\"nombre\":7}", "{}" })
            Afirmar.Verdadero(!ValidadorAcciones.TryNombre(Datos(json), "nombre", out _), json);
        Afirmar.Verdadero(ValidadorAcciones.TryNombre(Datos("{\"nombre\":\"" + new string('a', 40) + "\"}"), "nombre", out _));
    }

    [Prueba]
    public void LaConfigParcialSeMezclaSobreLaActual()
    {
        Afirmar.Verdadero(ValidadorAcciones.TryConfigParcial(Datos(
            "{\"config\":{\"semilla\":99,\"valores\":{\"radio\":80},\"reacciones\":{\"sonido\":true,\"inventada\":true}}}"), out var p));
        var actual = new ConfigFondo(1, ["#000000", "#111111", "#222222", "#333333", "#444444"],
            new Dictionary<string, double> { ["radio"] = 60, ["otro"] = 5 }, new Reacciones(true, true, true, false));
        var nueva = ValidadorAcciones.Aplicar(actual, p);
        Afirmar.Igual(99, nueva.Semilla);
        Afirmar.Igual(80.0, nueva.Valores["radio"]);
        Afirmar.Igual(5.0, nueva.Valores["otro"]);
        Afirmar.Verdadero(nueva.Reacciones.Sonido && nueva.Reacciones.Puntero);
        Afirmar.Igual("#222222", nueva.Paleta[2]);
    }

    [Prueba]
    public void LaConfigParcialRechazaTiposRarosYClavesInvalidas()
    {
        foreach (var json in new[]
        {
            "{\"config\":{\"semilla\":-1}}", "{\"config\":{\"semilla\":1.5}}", "{\"config\":{\"semilla\":\"1\"}}", "{\"config\":{\"semilla\":99999999999}}",
            "{\"config\":{\"paleta\":[\"#fff\"]}}", "{\"config\":{\"paleta\":[\"#000000\",\"#000000\",\"#000000\",\"#000000\",\"red\"]}}",
            "{\"config\":{\"paleta\":\"#000000\"}}", "{\"config\":{\"valores\":{\"a b\":1}}}", "{\"config\":{\"valores\":{\"__proto__\":1}}}",
            "{\"config\":{\"valores\":{\"x\":\"1\"}}}", "{\"config\":{\"valores\":{\"x\":1e12}}}", "{\"config\":{\"reacciones\":{\"clic\":\"si\"}}}",
            "{\"config\":5}", "{}",
        })
            Afirmar.Verdadero(!ValidadorAcciones.TryConfigParcial(Datos(json), out _), json);
    }

    [Prueba]
    public void LosColoresSeNormalizanAMinusculas()
    {
        Afirmar.Verdadero(ValidadorAcciones.TryConfigParcial(Datos(
            "{\"config\":{\"paleta\":[\"#AABBCC\",\"#000000\",\"#000000\",\"#000000\",\"#FFFFFF\"]}}"), out var p));
        Afirmar.Igual("#aabbcc", p.Paleta![0]);
    }

    [Prueba]
    public void GeneralRotacionMinutosYRectangulo()
    {
        var actual = new General(30, 1, false, true);
        Afirmar.Verdadero(ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"fpsMax\":20,\"ahorro\":true}}"), actual, out var g));
        Afirmar.Igual(20, g.FpsMax);
        Afirmar.Verdadero(g.Ahorro && g.AhorroConBateria);
        Afirmar.Verdadero(!ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"fpsMax\":\"20\"}}"), actual, out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryGeneral(Datos("{\"general\":{\"ahorro\":1}}"), actual, out _));

        Afirmar.Verdadero(ValidadorAcciones.TryRotacion(Datos("{\"rotacion\":{\"activa\":true,\"minutos\":15,\"fondos\":[\"a\",\"b\"]}}"), out var r));
        Afirmar.Igual(2, r.Fondos.Count);
        Afirmar.Verdadero(!ValidadorAcciones.TryRotacion(Datos("{\"rotacion\":{\"activa\":true,\"minutos\":15,\"fondos\":[\"a\",\"a\"]}}"), out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryRotacion(Datos("{\"rotacion\":{\"activa\":true,\"minutos\":15,\"fondos\":[\"../x\"]}}"), out _));
        var veintiuno = string.Join(",", Enumerable.Range(0, 21).Select(i => "\"f" + i + "\""));
        Afirmar.Verdadero(!ValidadorAcciones.TryRotacion(Datos("{\"rotacion\":{\"activa\":true,\"minutos\":15,\"fondos\":[" + veintiuno + "]}}"), out _));

        Afirmar.Verdadero(ValidadorAcciones.TryMinutos(Datos("{\"minutos\":null}"), out var m) && m is null);
        Afirmar.Verdadero(ValidadorAcciones.TryMinutos(Datos("{\"minutos\":1439}"), out m) && m == 1439);
        Afirmar.Verdadero(!ValidadorAcciones.TryMinutos(Datos("{\"minutos\":1440}"), out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryMinutos(Datos("{\"minutos\":-1}"), out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryMinutos(Datos("{}"), out _));

        Afirmar.Verdadero(ValidadorAcciones.TryRect(Datos("{\"rect\":{\"x\":10,\"y\":20,\"w\":640.4,\"h\":360}}"), out var rect));
        Afirmar.Igual(640, rect.W);
        Afirmar.Verdadero(!ValidadorAcciones.TryRect(Datos("{\"rect\":{\"x\":-1,\"y\":0,\"w\":10,\"h\":10}}"), out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryRect(Datos("{\"rect\":{\"x\":0,\"y\":0,\"w\":0,\"h\":10}}"), out _));
        Afirmar.Verdadero(!ValidadorAcciones.TryRect(Datos("{\"rect\":{\"x\":0,\"y\":0,\"w\":99999,\"h\":10}}"), out _));
    }

    [Prueba]
    public void TodasLasAccionesDeF7EstanEnLaLista()
    {
        foreach (var accion in new[] { "estado", "fondo.aplicar", "fondo.config", "fondo.nuevo", "fondo.duplicar", "fondo.renombrar", "fondo.borrar",
                     "fondo.importar", "fondo.exportar", "capas.leer", "capas.guardar", "imagen.agregar", "miniatura.capturar", "general.guardar", "pausa.cambiar",
                     "arranque.cambiar", "rotacion.guardar", "hora.simular", "plantilla.guardar", "carpeta.abrir" })
            Afirmar.Verdadero(ValidadorAcciones.Acciones.Contains(accion), accion);
        Afirmar.Igual(20, ValidadorAcciones.Acciones.Count);
    }
}
