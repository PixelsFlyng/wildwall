namespace Wildwall.Escritorio;

/// <summary>Qué monitores están pausados ahora y qué cambió con cada decisión nueva. Pura.</summary>
internal sealed class SeguimientoPausa
{
    bool[] pausados = [];

    public void Reiniciar(int monitores) => pausados = new bool[monitores];

    public bool this[int i] => i >= 0 && i < pausados.Length && pausados[i];

    public int Cantidad => pausados.Length;

    public bool Todo => pausados.Length == 0 || Array.TrueForAll(pausados, p => p);

    /// <summary>Aplica la decisión de <see cref="DecisionPausa"/>. <paramref name="reanudo"/>: antes estaban todos pausados y ahora no (hay que volver a pedir los íconos).</summary>
    public List<int> Aplicar(bool[] decision, out bool reanudo)
    {
        bool antes = Todo;
        var cambios = new List<int>();
        for (int i = 0; i < pausados.Length && i < decision.Length; i++)
            if (pausados[i] != decision[i])
            {
                pausados[i] = decision[i];
                cambios.Add(i);
            }
        reanudo = antes && !Todo;
        return cambios;
    }
}
