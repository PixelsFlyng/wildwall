namespace Wildwall.Pruebas;

/// <summary>Marca un método público como prueba.</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class PruebaAttribute : Attribute { }

public sealed class AfirmacionFallida(string mensaje) : Exception(mensaje);

public static class Afirmar
{
    public static void Igual<T>(T esperado, T real, string? mensaje = null)
    {
        if (!EqualityComparer<T>.Default.Equals(esperado, real))
            throw new AfirmacionFallida($"{mensaje ?? "Igual"}: esperado <{esperado}>, real <{real}>");
    }

    public static void Verdadero(bool condicion, string? mensaje = null)
    {
        if (!condicion) throw new AfirmacionFallida(mensaje ?? "se esperaba verdadero");
    }

    public static void Falso(bool condicion, string? mensaje = null)
    {
        if (condicion) throw new AfirmacionFallida(mensaje ?? "se esperaba falso");
    }

    public static void Lanza<T>(Action accion, string? mensaje = null) where T : Exception
    {
        try { accion(); }
        catch (T) { return; }
        catch (Exception e) { throw new AfirmacionFallida($"{mensaje ?? "Lanza"}: se esperaba {typeof(T).Name} y llegó {e.GetType().Name}"); }
        throw new AfirmacionFallida($"{mensaje ?? "Lanza"}: se esperaba {typeof(T).Name} y no lanzó nada");
    }

    public static void Contiene(string texto, string parte, string? mensaje = null)
    {
        if (!texto.Contains(parte, StringComparison.Ordinal))
            throw new AfirmacionFallida($"{mensaje ?? "Contiene"}: <{texto}> no contiene <{parte}>");
    }
}
