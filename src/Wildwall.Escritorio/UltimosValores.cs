using Wildwall.Contratos;

namespace Wildwall.Escritorio;

/// <summary>Lo último que se emitió por monitor: un evento sale solo si la lista cambió.</summary>
internal sealed class UltimosValores
{
    readonly Dictionary<string, Rect[]> valores = new(StringComparer.Ordinal);

    /// <summary>Guarda la lista y devuelve true si es distinta de la anterior.</summary>
    public bool Actualizar(string id, IReadOnlyList<Rect> nuevos)
    {
        if (valores.TryGetValue(id, out var viejos) && Iguales(viejos, nuevos)) return false;
        valores[id] = [.. nuevos];
        return true;
    }

    public IReadOnlyList<Rect> Obtener(string id) => valores.TryGetValue(id, out var v) ? v : [];

    public void Limpiar() => valores.Clear();

    static bool Iguales(Rect[] a, IReadOnlyList<Rect> b)
    {
        if (a.Length != b.Count) return false;
        for (int i = 0; i < a.Length; i++)
            if (a[i] != b[i]) return false;
        return true;
    }
}
