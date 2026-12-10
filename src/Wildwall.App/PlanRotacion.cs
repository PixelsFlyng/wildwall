using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>C19: decide cuándo y a qué fondo rota un monitor. Pura: el reloj y la pausa entran por parámetro.</summary>
public sealed class PlanRotacion
{
    private Rotacion _rotacion = new(false, [], 15);
    private DateTime _proximo = DateTime.MaxValue;
    private bool _vencido;

    /// <summary>Se llama al cambiar la rotación del monitor y al cambiar de fondo a mano.</summary>
    public void Configurar(Rotacion rotacion, DateTime ahora)
    {
        _rotacion = rotacion;
        _vencido = false;
        _proximo = rotacion.Activa ? ahora.AddMinutes(Math.Clamp(rotacion.Minutos, 1, 1440)) : DateTime.MaxValue;
    }

    /// <summary>El fondo al que hay que pasar ahora, o null si todavía no toca (o el monitor está pausado).</summary>
    public string? Avanzar(DateTime ahora, bool pausado, string actual, Func<string, bool> existe)
    {
        if (!_rotacion.Activa) return null;
        if (ahora >= _proximo) _vencido = true;
        if (!_vencido || pausado) return null;
        _vencido = false;
        _proximo = ahora.AddMinutes(Math.Clamp(_rotacion.Minutos, 1, 1440));
        return Siguiente(actual, existe);
    }

    /// <summary>El que sigue en la lista (saltea los que ya no existen), o null si no hay otro.</summary>
    public string? Siguiente(string actual, Func<string, bool> existe)
    {
        var lista = _rotacion.Fondos;
        if (lista.Count == 0) return null;
        var indice = -1;
        for (var i = 0; i < lista.Count; i++) if (lista[i] == actual) { indice = i; break; }
        for (var paso = 1; paso <= lista.Count; paso++)
        {
            var candidato = lista[(indice + paso + lista.Count) % lista.Count];
            if (candidato != actual && existe(candidato)) return candidato;
        }
        return null;
    }
}
