namespace Wildwall.Escritorio;

/// <summary>
/// Convierte las lecturas del puntero (cada 33 ms) en eventos: Puntero solo si cambió, dentro=false una sola vez
/// al salir del escritorio, y Clic cuando el botón izquierdo pasa de suelto a apretado sobre el escritorio. Pura.
/// </summary>
internal sealed class SeguidorPuntero(Action<string, int, int, bool> puntero, Action<string, int, int> clic)
{
    string? monitor;
    int x, y;
    bool dentro, boton;

    /// <param name="idMonitor">Monitor del cursor si está sobre el escritorio de un monitor sin pausa; si no, null.</param>
    public void Paso(string? idMonitor, int nx, int ny, bool botonApretado)
    {
        bool ahora = idMonitor != null;
        if (dentro && (!ahora || idMonitor != monitor))
        {
            puntero(monitor!, x, y, false);
            dentro = false;
        }
        if (ahora && (!dentro || nx != x || ny != y))
        {
            monitor = idMonitor; x = nx; y = ny; dentro = true;
            puntero(idMonitor!, nx, ny, true);
        }
        if (ahora && botonApretado && !boton) clic(idMonitor!, nx, ny);
        boton = botonApretado;
    }

    /// <summary>Al dejar de leer el puntero: si estaba adentro, avisa que salió.</summary>
    public void Soltar()
    {
        if (dentro) puntero(monitor!, x, y, false);
        dentro = false;
        boton = false;
    }
}
