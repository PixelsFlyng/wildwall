using Wildwall.Contratos;

namespace Wildwall.Escritorio;

/// <summary>Cuentas de rectángulos en píxeles físicos. Pura: la usan el escritorio y las pruebas.</summary>
internal static class Geometria
{
    public const int Margen = 200;
    public const int TopeVentanas = 64;
    public const int TopeIconos = 500;

    public static Rect DesdeBordes(int izquierda, int arriba, int derecha, int abajo) =>
        new(izquierda, arriba, Math.Max(0, derecha - izquierda), Math.Max(0, abajo - arriba));

    public static bool Intersectar(Rect a, Rect b, out Rect interseccion)
    {
        int x1 = Math.Max(a.X, b.X), y1 = Math.Max(a.Y, b.Y);
        int x2 = Math.Min(a.X + a.W, b.X + b.W), y2 = Math.Min(a.Y + a.H, b.Y + b.H);
        interseccion = x2 > x1 && y2 > y1 ? new Rect(x1, y1, x2 - x1, y2 - y1) : default;
        return x2 > x1 && y2 > y1;
    }

    public static long Area(Rect r) => (long)r.W * r.H;

    public static bool Contiene(Rect r, int x, int y) => x >= r.X && y >= r.Y && x < r.X + r.W && y < r.Y + r.H;

    /// <summary>true si la ventana tapa el monitor entero (pantalla completa).</summary>
    public static bool Cubre(Rect ventana, Rect monitor) =>
        ventana.X <= monitor.X && ventana.Y <= monitor.Y &&
        ventana.X + ventana.W >= monitor.X + monitor.W && ventana.Y + ventana.H >= monitor.Y + monitor.H;

    /// <summary>Pasa de pantalla virtual a relativo a la esquina del monitor.</summary>
    public static Rect Relativo(Rect pantalla, Rect monitor) =>
        new(pantalla.X - monitor.X, pantalla.Y - monitor.Y, pantalla.W, pantalla.H);

    /// <summary>Recorta un rect relativo al monitor ± el margen. null si queda vacío.</summary>
    public static Rect? Recortar(Rect relativo, Rect monitor)
    {
        var zona = new Rect(-Margen, -Margen, monitor.W + 2 * Margen, monitor.H + 2 * Margen);
        return Intersectar(relativo, zona, out var r) ? r : null;
    }

    /// <summary>El monitor con más superficie en común (como MonitorFromWindow), o -1.</summary>
    public static int MonitorMayor(Rect r, IReadOnlyList<Rect> monitores)
    {
        int mejor = -1; long mayor = 0;
        for (int i = 0; i < monitores.Count; i++)
            if (Intersectar(r, monitores[i], out var c) && Area(c) > mayor) { mayor = Area(c); mejor = i; }
        return mejor;
    }

    public static int MonitorDelPunto(int x, int y, IReadOnlyList<Rect> monitores)
    {
        for (int i = 0; i < monitores.Count; i++)
            if (Contiene(monitores[i], x, y)) return i;
        return -1;
    }

    /// <summary>Cada ventana va a todos los monitores que toca, relativa y recortada; se conserva el orden Z.</summary>
    public static List<Rect>[] AsignarVentanas(IReadOnlyList<Rect> ventanas, IReadOnlyList<Rect> monitores, int tope = TopeVentanas)
    {
        var res = Listas(monitores.Count);
        foreach (var v in ventanas)
            for (int i = 0; i < monitores.Count; i++)
            {
                if (res[i].Count >= tope || !Intersectar(v, monitores[i], out _)) continue;
                if (Recortar(Relativo(v, monitores[i]), monitores[i]) is { } r) res[i].Add(r);
            }
        return res;
    }

    /// <summary>Cada ícono va al monitor que contiene su centro.</summary>
    public static List<Rect>[] AsignarIconos(IReadOnlyList<Rect> iconos, IReadOnlyList<Rect> monitores, int tope = TopeIconos)
    {
        var res = Listas(monitores.Count);
        foreach (var r in iconos)
        {
            int i = MonitorDelPunto(r.X + r.W / 2, r.Y + r.H / 2, monitores);
            if (i >= 0 && res[i].Count < tope) res[i].Add(Relativo(r, monitores[i]));
        }
        return res;
    }

    static List<Rect>[] Listas(int n)
    {
        var res = new List<Rect>[n];
        for (int i = 0; i < n; i++) res[i] = [];
        return res;
    }
}
