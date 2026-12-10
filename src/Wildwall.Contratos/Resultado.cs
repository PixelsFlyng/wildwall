namespace Wildwall.Contratos;

public sealed record Resultado(bool Ok, string? Error)
{
    public static Resultado Bien { get; } = new(true, null);
    public static Resultado Mal(string codigo) => new(false, codigo);
}

public sealed record Resultado<T>(bool Ok, T? Valor, string? Error)
{
    public static Resultado<T> Bien(T valor) => new(true, valor, null);
    public static Resultado<T> Mal(string codigo) => new(false, default, codigo);
}
