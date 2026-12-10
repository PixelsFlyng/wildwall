namespace Wildwall.Contratos;

/// <summary>Códigos de error que viajan a la interfaz (nunca llevan rutas ni trazas).</summary>
public static class Codigos
{
    public const string ZipInvalido = "zip.invalido";
    public const string ZipMuyGrande = "zip.muyGrande";
    public const string ZipDemasiadosArchivos = "zip.demasiadosArchivos";
    public const string ZipRutaInvalida = "zip.rutaInvalida";
    public const string ZipTipoNoPermitido = "zip.tipoNoPermitido";
    public const string ManifiestoInvalido = "manifiesto.invalido";
    public const string ConfigInvalida = "config.invalida";
    public const string CapasInvalidas = "capas.invalidas";
    public const string ImagenInvalida = "imagen.invalida";
    public const string ImagenLimite = "imagen.limite";
    public const string BaseNoExiste = "base.noExiste";
    public const string FondoNoExiste = "fondo.noExiste";
    public const string FondoNoEditable = "fondo.noEditable";
    public const string FondoNoExportable = "fondo.noExportable";
    public const string FondoLimite = "fondo.limite";
    public const string NombreInvalido = "nombre.invalido";
    public const string DiscoError = "disco.error";
    public const string Cancelado = "cancelado";
    public const string AccionInvalida = "accion.invalida";
    public const string DatosInvalidos = "datos.invalidos";
}
