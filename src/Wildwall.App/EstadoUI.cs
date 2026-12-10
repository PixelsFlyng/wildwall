using System.Reflection;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>El Estado de F7 que se le manda a la interfaz de ajustes.</summary>
public static class EstadoUI
{
    public static readonly string Version = Assembly.GetExecutingAssembly().GetName().Version?.ToString(3) ?? "1.0.0";

    public static object Construir(Orquestador o)
    {
        var ajustes = o.Ajustes;
        var monitores = o.Escritorio.Lienzos.Select(l =>
        {
            var m = l.Monitor;
            var a = ajustes.Monitores.TryGetValue(m.Id, out var am) ? am : new AjustesMonitor(o.Biblioteca.IdPorDefecto, new Rotacion(false, [], 15));
            return new
            {
                id = m.Id, numero = m.Numero, ancho = m.Limites.W, alto = m.Limites.H, escala = m.Escala, principal = m.Principal,
                fondo = a.Fondo, rotacion = a.Rotacion, pausado = o.Pausado(m.Id),
            };
        }).ToList();

        var fondos = o.Biblioteca.Listar().Select(f => new
        {
            id = f.Id, origen = f.Origen, manifiesto = f.Manifiesto, entrada = f.Entrada, recursos = f.Recursos,
            miniatura = Miniatura(f), config = o.ConfigActual(f.Id),
        }).ToList();

        return new
        {
            idioma = o.Idioma, version = Version, urlFondos = "https://" + PoliticaRecursos.HostFondos + "/",
            monitores, general = ajustes.General, arranque = o.Arranque.Activo, horaSimulada = o.HoraSimulada,
            pausaManual = o.PausaManual, pausado = o.TodoPausado, enAhorro = o.EnAhorro, fps = o.Fps, fondos,
        };
    }

    /// <summary>"mapa-antiguo/miniatura.png?v=123" o null si el fondo no tiene.</summary>
    private static string? Miniatura(FondoInfo f)
    {
        if (string.IsNullOrEmpty(f.Miniatura)) return null;
        var nombre = f.Miniatura;
        var q = nombre.IndexOf('?');
        if (q >= 0) nombre = nombre[..q];
        nombre = nombre.Replace('\\', '/');
        nombre = nombre[(nombre.LastIndexOf('/') + 1)..];
        return nombre.Length == 0 ? null : f.Id + "/" + nombre + "?v=" + f.Version;
    }
}
