namespace Wildwall.Contratos;

public sealed record Rotacion(bool Activa, IReadOnlyList<string> Fondos, int Minutos);
public sealed record AjustesMonitor(string Fondo, Rotacion Rotacion);
public sealed record General(int FpsMax, double Calidad, bool Ahorro, bool AhorroConBateria, string? Idioma = null);
public sealed record Ajustes(int V, General General, IReadOnlyDictionary<string, AjustesMonitor> Monitores, IReadOnlyDictionary<string, ConfigFondo> Fondos);
