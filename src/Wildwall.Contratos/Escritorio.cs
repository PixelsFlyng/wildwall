namespace Wildwall.Contratos;

/// <summary>Rectángulo en píxeles físicos, relativo a la esquina del monitor (o de la pantalla virtual en InfoMonitor).</summary>
public readonly record struct Rect(int X, int Y, int W, int H);

/// <summary>Id = "m-" + 8 hex. Limites en píxeles físicos de la pantalla virtual.</summary>
public sealed record InfoMonitor(string Id, int Numero, Rect Limites, double Escala, bool Principal);

/// <summary>Ventana hija detrás de los íconos; su cliente mide W x H del monitor.</summary>
public sealed record Lienzo(InfoMonitor Monitor, nint Hwnd);
