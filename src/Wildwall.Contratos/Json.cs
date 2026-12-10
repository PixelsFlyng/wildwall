using System.Text.Json;

namespace Wildwall.Contratos;

public static class Json
{
    /// <summary>camelCase, profundidad máxima 16, sin comentarios ni comas finales.</summary>
    public static JsonSerializerOptions Opciones { get; } = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        MaxDepth = 16,
        ReadCommentHandling = JsonCommentHandling.Disallow,
        AllowTrailingCommas = false,
        Converters = { new ConvertidorTextoBilingue() },
    };
}
