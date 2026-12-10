namespace Wildwall.Escritorio;

/// <summary>Hay una ventana en el bucle de mover o cambiar tamaño. Vuelve a false sola si pasan 30 s sin el aviso de fin. Pura.</summary>
internal sealed class EstadoArrastre
{
    public const long TopeMs = 30_000;
    long inicio = -1;

    public void Empezo(long ahoraMs) => inicio = ahoraMs;

    public void Termino() => inicio = -1;

    public bool Activo(long ahoraMs)
    {
        if (inicio >= 0 && ahoraMs - inicio > TopeMs) inicio = -1;
        return inicio >= 0;
    }
}
