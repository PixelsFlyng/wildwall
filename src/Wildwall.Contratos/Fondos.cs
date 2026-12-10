using System.Text.Json.Serialization;

namespace Wildwall.Contratos;

[JsonConverter(typeof(ConvertidorTextoBilingue))]
public sealed record TextoBilingue(string Es, string En);

public sealed record Control(string Clave, TextoBilingue Nombre, string Tipo, double Min, double Max, double Paso, double Defecto);
public sealed record Grupo(TextoBilingue Nombre, IReadOnlyList<Control> Controles);
public sealed record Paleta(TextoBilingue Nombre, IReadOnlyList<string> Colores, IReadOnlyList<string>? Noche);
public sealed record ReaccionesManifiesto(bool? Puntero, bool? Clic, bool? Hora, bool? Sonido);

public sealed record Manifiesto(string Tipo, TextoBilingue Nombre, TextoBilingue Descripcion, string Autor,
    string? Entrada, string? Base, IReadOnlyList<Paleta> Paletas, IReadOnlyList<Grupo> Grupos, ReaccionesManifiesto Reacciones);

public sealed record Reacciones(bool Puntero, bool Clic, bool Hora, bool Sonido);
public sealed record ConfigFondo(int Semilla, IReadOnlyList<string> Paleta, IReadOnlyDictionary<string, double> Valores, Reacciones Reacciones);

/// <summary>Raices: primeras carpetas que su vista puede pedir (sin _sdk ni comun).</summary>
public sealed record FondoInfo(string Id, string Origen, Manifiesto Manifiesto, string Entrada, IReadOnlyList<string> Raices,
    string? Recursos, string? Miniatura, long Version);

public sealed record FondoImportado(string Id, ConfigFondo? Config);
