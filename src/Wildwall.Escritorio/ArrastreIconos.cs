namespace Wildwall.Escritorio;

/// <summary>
/// Se arrastra un ícono: el botón principal se apretó sobre el escritorio. Al soltar pide leer los íconos y termina cuando
/// llega la lectura (o a los 300 ms); después pide dos lecturas más (250 y 700 ms), por si el Explorador acomoda tarde.
/// Vuelve a terminar solo a los 30 s apretado. Pura: el reloj y las lecturas las pone quien la usa.
/// </summary>
internal sealed class ArrastreIconos
{
    public const long TopeMs = 30_000, EsperaLecturaMs = 300, ExtraUnoMs = 250, ExtraDosMs = 700;

    public readonly record struct Paso(bool Empezo, bool PedirLectura, bool Termino);

    bool apretado, activo, esperando;
    long inicio, soltado = -1;
    int extras = 2;

    public bool Apretado => apretado;
    public bool Activo => activo;

    /// <summary>Llegó una lectura de íconos: si el arrastre estaba soltado, la lectura lo cierra.</summary>
    public Paso AlLlegarLectura(long ahoraMs) =>
        activo && !apretado ? Avanzar(false, false, true, ahoraMs) : default;

    /// <summary>El fin del arrastre va a todas las vistas, hayan cambiado o no los íconos de su monitor (C28 con varios monitores).</summary>
    public static bool AvisarFin(Paso paso, IReadOnlyList<bool> cambioPorMonitor) => paso.Termino;

    /// <param name="boton">El botón principal está apretado ahora.</param>
    /// <param name="sobreEscritorio">Solo importa al apretar: el cursor está sobre el escritorio.</param>
    /// <param name="llegoLectura">Llegó una lectura de íconos.</param>
    public Paso Avanzar(bool boton, bool sobreEscritorio, bool llegoLectura, long ahoraMs)
    {
        bool empezo = false, pedir = false, termino = false;

        if (boton && !apretado)
        {
            apretado = true;
            if (sobreEscritorio)
            {
                activo = true;
                esperando = false;
                inicio = ahoraMs;
                extras = 2;
                soltado = -1;
                empezo = true;
            }
        }
        else if (!boton && apretado)
        {
            apretado = false;
            if (activo)
            {
                esperando = true;
                soltado = ahoraMs;
                extras = 0;
                pedir = true;
            }
        }
        else if (apretado && activo && ahoraMs - inicio > TopeMs)
        {
            activo = false;
            termino = true;
        }

        if (esperando && !empezo && !pedir && (llegoLectura || ahoraMs - soltado >= EsperaLecturaMs))
        {
            esperando = false;
            activo = false;
            termino = true;
        }

        if (soltado >= 0 && !apretado && extras < 2)
        {
            long desde = ahoraMs - soltado;
            if (extras == 0 && desde >= ExtraUnoMs) { extras = 1; pedir = true; }
            if (extras == 1 && desde >= ExtraDosMs) { extras = 2; pedir = true; }
        }

        return new Paso(empezo, pedir, termino);
    }
}
