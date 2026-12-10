using System.Text.Json;
using System.Text.Json.Serialization;

namespace Wildwall.Contratos;

/// <summary>Lee un string o un objeto {es,en}; si falta un idioma copia el otro. Escribe siempre el objeto.</summary>
public sealed class ConvertidorTextoBilingue : JsonConverter<TextoBilingue>
{
    public override TextoBilingue Read(ref Utf8JsonReader reader, Type tipo, JsonSerializerOptions opciones)
    {
        if (reader.TokenType == JsonTokenType.String)
        {
            var s = reader.GetString() ?? "";
            return new TextoBilingue(s, s);
        }
        if (reader.TokenType != JsonTokenType.StartObject) throw new JsonException("TextoBilingue inválido");
        string? es = null, en = null;
        while (reader.Read() && reader.TokenType != JsonTokenType.EndObject)
        {
            var clave = reader.GetString();
            reader.Read();
            var valor = reader.TokenType == JsonTokenType.String ? reader.GetString() : null;
            if (valor is null) { reader.Skip(); continue; }
            if (clave == "es") es = valor; else if (clave == "en") en = valor;
        }
        es ??= en ?? "";
        en ??= es;
        return new TextoBilingue(es, en);
    }

    public override void Write(Utf8JsonWriter writer, TextoBilingue valor, JsonSerializerOptions opciones)
    {
        writer.WriteStartObject();
        writer.WriteString("es", valor.Es);
        writer.WriteString("en", valor.En);
        writer.WriteEndObject();
    }
}
