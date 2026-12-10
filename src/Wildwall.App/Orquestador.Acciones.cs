using System.Text.Json.Nodes;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>Lo que la bandeja y la interfaz de ajustes le piden al orquestador.</summary>
public sealed partial class Orquestador
{
    public void NotificarCambio() => Cambio?.Invoke();

    public Resultado AplicarFondo(string monitor, string fondo)
    {
        if (Biblioteca.Buscar(fondo) is null) return Resultado.Mal(Codigos.FondoNoExiste);
        IEnumerable<string> ids;
        if (monitor == "todos") ids = _ajustes.Monitores.Keys.ToList();
        else if (_ajustes.Monitores.ContainsKey(monitor)) ids = [monitor];
        else return Resultado.Mal(Codigos.DatosInvalidos);
        ConfigActual(fondo);
        foreach (var id in ids) PonerFondo(id, fondo, reiniciarPlan: true);
        return Resultado.Bien;
    }

    /// <summary>Guarda la config (ya normalizada por la biblioteca) y la manda en vivo a las vistas que muestran ese fondo.</summary>
    public ConfigFondo GuardarConfig(string idFondo, ConfigFondo config)
    {
        var normalizada = Biblioteca.NormalizarConfig(idFondo, config);
        PonerConfig(idFondo, normalizada);
        _configSucia.Add(idFondo);
        _enviarConfig.Pedir();
        Cambio?.Invoke();
        return normalizada;
    }

    public void CapasCambiaron(string idFondo, JsonObject capas)
    {
        foreach (var v in _vistas.Values) if (v.Fondo.Id == idFondo) v.Capas(capas);
        Cambio?.Invoke();
    }

    /// <summary>Un fondo se borró: los monitores que lo usaban vuelven al de siempre y sale de las rotaciones.</summary>
    public void FondoBorrado(string idFondo)
    {
        var monitores = new Dictionary<string, AjustesMonitor>();
        foreach (var (id, m) in _ajustes.Monitores)
        {
            var fondos = m.Rotacion.Fondos.Where(f => f != idFondo).ToList();
            monitores[id] = m with { Rotacion = m.Rotacion with { Fondos = fondos } };
        }
        var configs = new Dictionary<string, ConfigFondo>(_ajustes.Fondos);
        configs.Remove(idFondo);
        _ajustes = _ajustes with { Monitores = monitores, Fondos = configs };
        foreach (var (id, m) in _ajustes.Monitores)
        {
            if (_planes.TryGetValue(id, out var plan)) plan.Configurar(m.Rotacion, DateTime.Now);
            if (m.Fondo == idFondo) PonerFondo(id, Biblioteca.IdPorDefecto, reiniciarPlan: true);
        }
        _guardar.Pedir();
        Cambio?.Invoke();
    }

    public General GuardarGeneral(General general)
    {
        _ajustes = Repositorio.Normalizar(_ajustes with { General = general });
        ActualizarIdioma();
        AplicarRendimiento();
        _guardar.Pedir();
        Cambio?.Invoke();
        return _ajustes.General;
    }

    public Resultado<Rotacion> GuardarRotacion(string monitor, Rotacion rotacion)
    {
        if (!_ajustes.Monitores.TryGetValue(monitor, out var actual)) return Resultado<Rotacion>.Mal(Codigos.DatosInvalidos);
        var monitores = new Dictionary<string, AjustesMonitor>(_ajustes.Monitores) { [monitor] = actual with { Rotacion = rotacion } };
        _ajustes = Repositorio.Normalizar(_ajustes with { Monitores = monitores });
        var guardada = _ajustes.Monitores[monitor].Rotacion;
        if (_planes.TryGetValue(monitor, out var plan)) plan.Configurar(guardada, DateTime.Now);
        _guardar.Pedir();
        Cambio?.Invoke();
        return Resultado<Rotacion>.Bien(guardada);
    }

    public void SimularHora(int? minutos)
    {
        _horaSimulada = minutos is { } m ? Math.Clamp(m, 0, 1439) : null;
        foreach (var v in _vistas.Values) v.Hora(Hora);
        Cambio?.Invoke();
    }

    public void AlternarPausa() => PonerPausa(!PausaManual);

    /// <summary>La pausa manual: la de "Pausar" de la bandeja y la de la interfaz de ajustes.</summary>
    public void PonerPausa(bool pausado)
    {
        if (PausaManual == pausado) return;
        PausaManual = pausado;
        foreach (var v in _vistas.Values) v.Pausar(Pausado(v.IdMonitor));
        ActualizarLecturas();
        Cambio?.Invoke();
    }

    /// <summary>El que sigue en la rotación del monitor o, si no tiene, en la biblioteca.</summary>
    public void SiguienteFondo()
    {
        var todos = Biblioteca.Listar().Select(f => f.Id).ToList();
        foreach (var (id, vista) in _vistas.ToList())
        {
            if (!_ajustes.Monitores.TryGetValue(id, out var m)) continue;
            string? siguiente = null;
            if (m.Rotacion.Activa && _planes.TryGetValue(id, out var plan))
                siguiente = plan.Siguiente(vista.Fondo.Id, f => Biblioteca.Buscar(f) is not null);
            if (siguiente is null && todos.Count > 1)
                siguiente = todos[(todos.IndexOf(vista.Fondo.Id) + 1) % todos.Count];
            if (siguiente is not null) PonerFondo(id, siguiente, reiniciarPlan: true);
        }
    }

    /// <summary>Un fondo cayó demasiadas veces: ese monitor vuelve al de siempre.</summary>
    public void FondoFallo(string idMonitor)
    {
        Registro.Error("Un fondo se detuvo por fallas repetidas; se vuelve al fondo por defecto.");
        Aviso?.Invoke("aviso.fondoFalla");
        PonerFondo(idMonitor, Biblioteca.IdPorDefecto, reiniciarPlan: true);
        if (_vistas.TryGetValue(idMonitor, out var v) && v.Fondo.Id == Biblioteca.IdPorDefecto) _ = RehacerAsync();
    }
}
