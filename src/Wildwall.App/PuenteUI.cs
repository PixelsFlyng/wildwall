using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>F7: ejecuta las acciones que pide la interfaz de ajustes, ya validadas, y contesta. Hilo de UI.</summary>
public sealed class PuenteUI
{
    private const string OrigenUi = "https://" + PoliticaRecursos.HostUi + "/";

    private readonly Orquestador _o;
    private readonly IWin32Window _dueno;
    private readonly Action<string> _publicar;
    private readonly Func<Rect, Vista, Task<byte[]?>> _capturar;

    /// <param name="publicar">Manda un JSON a la interfaz (PostWebMessageAsJson).</param>
    /// <param name="capturar">Captura una zona (px CSS, con el tamaño de la vista para la escala) de la ventana de ajustes y la devuelve como PNG de 640x360.</param>
    public PuenteUI(Orquestador o, IWin32Window dueno, Action<string> publicar, Func<Rect, Vista, Task<byte[]?>> capturar)
    {
        _o = o; _dueno = dueno; _publicar = publicar; _capturar = capturar;
    }

    public void EnviarEstado() =>
        _publicar(JsonSerializer.Serialize(new { evento = "estado", datos = EstadoUI.Construir(_o) }, Json.Opciones));

    /// <summary>El evento "rendimiento": solo números y banderas armados por el host.</summary>
    public void EnviarRendimiento(DatosRendimiento d) =>
        _publicar(JsonSerializer.Serialize(new { evento = "rendimiento", datos = new { fps = d.Fps, enAhorro = d.EnAhorro, pausado = d.Pausado } }, Json.Opciones));

    public async Task RecibirAsync(string? origen, string? json)
    {
        if (origen is null || !origen.StartsWith(OrigenUi, StringComparison.Ordinal)) return;
        var lectura = ValidadorAcciones.Leer(json);
        if (lectura.Peticion is not { } p)
        {
            if (lectura.Id is { } id) Responder(id, Resultado<object?>.Mal(lectura.Error ?? Codigos.DatosInvalidos));
            return;
        }
        await Task.Yield(); // salir del manejador del evento antes de abrir diálogos
        Resultado<object?> r;
        try { r = await EjecutarAsync(p); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or JsonException or System.ComponentModel.Win32Exception)
        {
            _o.Registro.Error("Falló la acción " + p.Accion + ": " + ex.GetType().Name);
            r = Resultado<object?>.Mal(Codigos.DiscoError);
        }
        Responder(p.Id, r);
    }

    private void Responder(long id, Resultado<object?> r)
    {
        object sobre = r.Ok ? new { id, ok = true, datos = r.Valor } : new { id, ok = false, error = r.Error };
        _publicar(JsonSerializer.Serialize(sobre, Json.Opciones));
    }

    private static Resultado<object?> Bien(object? datos = null) => Resultado<object?>.Bien(datos);
    private static Resultado<object?> Mal(string codigo) => Resultado<object?>.Mal(codigo);
    private static Resultado<object?> De(Resultado r) => r.Ok ? Bien() : Mal(r.Error ?? Codigos.DiscoError);
    private static Resultado<object?> De<T>(Resultado<T> r, Func<T, object?> datos) =>
        r.Ok ? Bien(datos(r.Valor!)) : Mal(r.Error ?? Codigos.DiscoError);

    private async Task<Resultado<object?>> EjecutarAsync(Peticion p)
    {
        var d = p.Datos;
        string fondo, nombre;
        switch (p.Accion)
        {
            case "estado":
                return Bien(EstadoUI.Construir(_o));

            case "fondo.aplicar":
                if (!ValidadorAcciones.TryTexto(d, "monitor", out var monitor) || !ValidadorAcciones.EsId(monitor)
                    || !ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                return De(_o.AplicarFondo(monitor, fondo));

            case "fondo.config":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo) || !ValidadorAcciones.TryConfigParcial(d, out var parcial)) return Mal(Codigos.DatosInvalidos);
                if (_o.Biblioteca.Buscar(fondo) is null) return Mal(Codigos.FondoNoExiste);
                return Bien(_o.GuardarConfig(fondo, ValidadorAcciones.Aplicar(_o.ConfigActual(fondo), parcial)));

            case "fondo.nuevo":
                if (!ValidadorAcciones.TryNombre(d, "nombre", out nombre)) return Mal(Codigos.NombreInvalido);
                return De(_o.Biblioteca.Nuevo(nombre), id => { _o.ConfigActual(id); _o.NotificarCambio(); return new { fondo = id }; });

            case "fondo.duplicar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                if (_o.Biblioteca.Buscar(fondo) is null) return Mal(Codigos.FondoNoExiste);
                var origen = _o.ConfigActual(fondo);
                return De(_o.Biblioteca.Duplicar(fondo, origen), id => { _o.GuardarConfig(id, origen); return new { fondo = id }; });

            case "fondo.renombrar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                if (!ValidadorAcciones.TryNombre(d, "nombre", out nombre)) return Mal(Codigos.NombreInvalido);
                var renombrado = _o.Biblioteca.Renombrar(fondo, nombre);
                if (renombrado.Ok) _o.NotificarCambio();
                return De(renombrado);

            case "fondo.borrar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                var borrado = _o.Biblioteca.Borrar(fondo);
                if (borrado.Ok) _o.FondoBorrado(fondo);
                return De(borrado);

            case "fondo.importar":
                return Importar();

            case "fondo.exportar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                return Exportar(fondo);

            case "capas.leer":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                return De(_o.Biblioteca.LeerCapas(fondo), capas => new { capas });

            case "capas.guardar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo) || d.ValueKind != JsonValueKind.Object
                    || !d.TryGetProperty("capas", out var crudo) || crudo.ValueKind != JsonValueKind.Object) return Mal(Codigos.DatosInvalidos);
                var guardadas = _o.Biblioteca.GuardarCapas(fondo, JsonNode.Parse(crudo.GetRawText()));
                if (guardadas.Ok) _o.CapasCambiaron(fondo, guardadas.Valor!);
                return De(guardadas, capas => new { capas });

            case "imagen.agregar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                var imagen = Dialogos.Abrir(_dueno, Textos.De("dialogo.imagen", _o.Idioma));
                return imagen is null ? Mal(Codigos.Cancelado) : De(_o.Biblioteca.AgregarImagen(fondo, imagen), img => new { imagen = img });

            case "miniatura.capturar":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo) || !ValidadorAcciones.TryRect(d, out var rect)
                    || !ValidadorAcciones.TryVista(d, out var vista)) return Mal(Codigos.DatosInvalidos);
                var png = await _capturar(rect, vista);
                if (png is null) return Mal(Codigos.DiscoError);
                var miniatura = _o.Biblioteca.GuardarMiniatura(fondo, png);
                if (miniatura.Ok) _o.NotificarCambio();
                return De(miniatura);

            case "general.guardar":
                if (!ValidadorAcciones.TryGeneral(d, _o.Ajustes.General, out var general)) return Mal(Codigos.DatosInvalidos);
                return Bien(_o.GuardarGeneral(general));

            case "pausa.cambiar":
                if (!ValidadorAcciones.TryBool(d, "pausado", out var pausado)) return Mal(Codigos.DatosInvalidos);
                _o.PonerPausa(pausado);
                return Bien(new { pausado = _o.PausaManual });

            case "arranque.cambiar":
                if (!ValidadorAcciones.TryBool(d, "activo", out var activo)) return Mal(Codigos.DatosInvalidos);
                var cambio = _o.Arranque.Cambiar(activo, Environment.ProcessPath ?? "");
                _o.NotificarCambio();
                return cambio.Ok ? Bien(new { activo = _o.Arranque.Activo }) : Mal(cambio.Error ?? Codigos.DiscoError);

            case "rotacion.guardar":
                if (!ValidadorAcciones.TryTexto(d, "monitor", out var mon) || !ValidadorAcciones.EsId(mon)
                    || !ValidadorAcciones.TryRotacion(d, out var rotacion)) return Mal(Codigos.DatosInvalidos);
                return De(_o.GuardarRotacion(mon, rotacion), r => r);

            case "hora.simular":
                if (!ValidadorAcciones.TryMinutos(d, out var minutos)) return Mal(Codigos.DatosInvalidos);
                _o.SimularHora(minutos);
                return Bien();

            case "plantilla.guardar":
                var rutaPlantilla = Dialogos.Guardar(_dueno, Textos.De("dialogo.plantilla", _o.Idioma), "wildwall-plantilla.zip");
                return rutaPlantilla is null ? Mal(Codigos.Cancelado) : De(_o.Biblioteca.GuardarPlantilla(rutaPlantilla));

            case "carpeta.abrir":
                if (!ValidadorAcciones.TryId(d, "fondo", out fondo)) return Mal(Codigos.DatosInvalidos);
                return AbrirCarpeta(fondo);

            default:
                return Mal(Codigos.AccionInvalida);
        }
    }

    private Resultado<object?> Importar()
    {
        var ruta = Dialogos.Abrir(_dueno, Textos.De("dialogo.importar", _o.Idioma));
        if (ruta is null) return Mal(Codigos.Cancelado);
        var r = _o.Biblioteca.Importar(ruta);
        if (!r.Ok || r.Valor is null) return Mal(r.Error ?? Codigos.ZipInvalido);
        // La config que venía en el zip se guarda en los ajustes (la biblioteca ya la validó).
        if (r.Valor.Config is { } config) _o.GuardarConfig(r.Valor.Id, config); else _o.ConfigActual(r.Valor.Id);
        _o.NotificarCambio();
        return Bien(new { fondo = r.Valor.Id });
    }

    private Resultado<object?> Exportar(string fondo)
    {
        var info = _o.Biblioteca.Buscar(fondo);
        if (info is null) return Mal(Codigos.FondoNoExiste);
        var texto = _o.Idioma == "es" ? info.Manifiesto.Nombre.Es : info.Manifiesto.Nombre.En;
        var limpio = string.Concat(texto.Where(c => !char.IsControl(c) && Array.IndexOf(Path.GetInvalidFileNameChars(), c) < 0)).Trim();
        var ruta = Dialogos.Guardar(_dueno, Textos.De("dialogo.exportar", _o.Idioma), (limpio.Length == 0 ? fondo : limpio) + ".zip");
        if (ruta is null) return Mal(Codigos.Cancelado);
        return De(_o.Biblioteca.Exportar(fondo, _o.ConfigActual(fondo), ruta));
    }

    /// <summary>Solo fondos propios; el único proceso que lanza la app: explorer.exe con ruta completa y la carpeta como argumento.</summary>
    private Resultado<object?> AbrirCarpeta(string fondo)
    {
        if (_o.Biblioteca.Buscar(fondo) is not { Origen: "propio" }) return Mal(Codigos.FondoNoEditable);
        var carpeta = Path.GetFullPath(Path.Combine(_o.Rutas.Fondos, fondo));
        if (!Directory.Exists(carpeta)) return Mal(Codigos.FondoNoExiste);
        var explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
        var inicio = new ProcessStartInfo(explorer) { UseShellExecute = false };
        inicio.ArgumentList.Add(carpeta);
        using var proceso = Process.Start(inicio);
        return Bien();
    }
}
