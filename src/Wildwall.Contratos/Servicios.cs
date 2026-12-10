using System.Text.Json.Nodes;

namespace Wildwall.Contratos;

public interface IRutas
{
    string Datos { get; }
    string Fondos { get; }
    string Temporal { get; }
    string Original { get; }
    string WebView { get; }
    string Registro { get; }
    string App { get; }
    string Web { get; }
    string Assets { get; }
}

/// <summary>Sin datos sensibles ni rutas del usuario.</summary>
public interface IRegistro
{
    void Info(string texto);
    void Error(string texto);
}

public interface IRepositorioAjustes
{
    Ajustes Cargar();
    Resultado Guardar(Ajustes ajustes);
    Ajustes Normalizar(Ajustes ajustes);
}

public interface IArranque
{
    bool Activo { get; }
    Resultado Cambiar(bool activo, string rutaExe);
    void Reparar(string rutaExe);
}

public interface IBiblioteca
{
    /// <summary>"mapa-antiguo".</summary>
    string IdPorDefecto { get; }
    /// <summary>Fábrica primero (orden fijo), después propios por fecha.</summary>
    IReadOnlyList<FondoInfo> Listar();
    FondoInfo? Buscar(string id);
    /// <summary>Ruta canónica dentro de la carpeta del fondo, o null.</summary>
    string? RutaArchivo(string id, string relativa);
    ConfigFondo ConfigPorDefecto(string id);
    ConfigFondo NormalizarConfig(string id, ConfigFondo? config);
    Resultado<string> Nuevo(string nombre);
    Resultado<string> Duplicar(string id, ConfigFondo config);
    Resultado Renombrar(string id, string nombre);
    Resultado Borrar(string id);
    Resultado<FondoImportado> Importar(string rutaZip);
    Resultado Exportar(string id, ConfigFondo config, string rutaZip);
    Resultado<JsonObject> LeerCapas(string id);
    Resultado<JsonObject> GuardarCapas(string id, JsonNode? capas);
    Resultado<string> AgregarImagen(string id, string rutaImagen);
    Resultado GuardarMiniatura(string id, byte[] png);
    Resultado GuardarPlantilla(string rutaZip);
}
