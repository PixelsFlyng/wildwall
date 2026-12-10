using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Wildwall.Contratos;

namespace Wildwall.App;

/// <summary>La ventana de ajustes: una WebView2 con la interfaz en HTML. Se desecha al cerrarla (libera su renderer).</summary>
public sealed class VentanaAjustes : Form
{
    public const string Url = "https://" + PoliticaRecursos.HostUi + "/index.html";

    private readonly Orquestador _o;
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(0x0A, 0x07, 0x10) };
    private readonly PuenteUI _puente;
    private readonly Diferido _estado;
    private bool _rendimientoPendiente;
    private Size _clienteCss;                      // área cliente en px CSS: se conserva entre pantallas con otro DPI
    private FormWindowState _estadoAnterior = FormWindowState.Normal;

    public VentanaAjustes(Orquestador o)
    {
        _o = o;
        Text = "Wildwall";
        Icon = Marca.Icono(32);
        BackColor = Color.FromArgb(0x0A, 0x07, 0x10);
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = TamanoVentana.InicialCliente(DeviceDpi, Screen.FromPoint(Cursor.Position).WorkingArea);
        MinimumSize = MinimoVentana(DeviceDpi);
        RecordarTamano();
        Controls.Add(_web);
        _puente = new PuenteUI(o, this, Publicar, CapturarAsync);
        Action<DatosRendimiento> alRendimiento = d =>
        {
            if (IsDisposed) return;
            if (_web.CoreWebView2 is null) _rendimientoPendiente = true;   // todavía no hay página: se manda con el estado
            else _puente.EnviarRendimiento(d);
        };
        o.RendimientoCambio += alRendimiento;
        _estado = new Diferido(30, () => { if (_web.CoreWebView2 is not null && !IsDisposed) _puente.EnviarEstado(); });
        o.Cambio += _estado.Pedir;
        HandleCreated += (_, _) => NativeMethods.BarraOscura(Handle);
        Shown += async (_, _) => { o.IniciarMedicion(); await IniciarWebAsync(); };
        // La página tiene que tener el foco del teclado y del mouse: al activarse la ventana se lo damos a la WebView2.
        Activated += (_, _) => { if (_web.CoreWebView2 is not null) _web.Focus(); };
        FormClosed += (_, _) => { o.Cambio -= _estado.Pedir; o.RendimientoCambio -= alRendimiento; o.DetenerMedicion(); _estado.Dispose(); };
    }

    // ---- tamaño estable entre pantallas (C25) ----

    /// <summary>El mínimo (820×560 px CSS de área cliente) como tamaño de ventana, con los bordes del DPI pedido.</summary>
    private Size MinimoVentana(int dpi) =>
        NativeMethods.VentanaParaCliente(TamanoVentana.MinimoCliente(dpi), CreateParams.Style, CreateParams.ExStyle, dpi);

    private void RecordarTamano()
    {
        if (WindowState == FormWindowState.Normal && DeviceDpi > 0)
            _clienteCss = new Size((int)Math.Round(ClientSize.Width * 96.0 / DeviceDpi), (int)Math.Round(ClientSize.Height * 96.0 / DeviceDpi));
    }

    /// <summary>Después de cambiar de DPI o de restaurar: el mismo tamaño en px CSS, sin pasar del 90 % de la pantalla donde está.</summary>
    private void ConservarTamano()
    {
        if (IsDisposed || WindowState != FormWindowState.Normal || _clienteCss.IsEmpty) return;
        var area = Screen.FromControl(this).WorkingArea;
        var minimo = TamanoVentana.MinimoCliente(DeviceDpi);
        var deseado = TamanoVentana.Px(_clienteCss.Width, _clienteCss.Height, DeviceDpi);
        var tamano = new Size(Math.Max(minimo.Width, Math.Min(deseado.Width, (int)(area.Width * 0.9))),
            Math.Max(minimo.Height, Math.Min(deseado.Height, (int)(area.Height * 0.9))));
        if (Math.Abs(tamano.Width - ClientSize.Width) > 3 || Math.Abs(tamano.Height - ClientSize.Height) > 3) ClientSize = tamano;
    }

    /// <summary>El mínimo nuevo se pone antes de que se aplique el rectángulo sugerido por Windows; si no, el cambio de pantalla lo achica o lo agranda mal.</summary>
    protected override void OnDpiChanged(DpiChangedEventArgs e)
    {
        MinimumSize = MinimoVentana(e.DeviceDpiNew);
        base.OnDpiChanged(e);
        BeginInvoke(() =>
        {
            if (IsDisposed) return;
            MinimumSize = MinimoVentana(DeviceDpi);
            ConservarTamano();
        });
    }

    protected override void OnResizeEnd(EventArgs e)
    {
        base.OnResizeEnd(e);
        RecordarTamano();
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        var restaurada = _estadoAnterior != FormWindowState.Normal && WindowState == FormWindowState.Normal;
        _estadoAnterior = WindowState;
        if (restaurada && IsHandleCreated) BeginInvoke(ConservarTamano);
    }

    /// <summary>La WebView2 de la interfaz (null hasta que arranca). Para las pruebas.</summary>
    public CoreWebView2? Nucleo => _web.CoreWebView2;

    public void Traer()
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Show();
        Activate();
    }

    private async Task IniciarWebAsync()
    {
        try
        {
            await _web.EnsureCoreWebView2Async(_o.Entorno);
            var core = _web.CoreWebView2;
            await Blindaje.AplicarAsync(core, false, url => url == Url || url.StartsWith(Url + "?", StringComparison.Ordinal), Blindaje.MarcoDeFondoPermitido);
            _o.Servidor.Conectar(core, () => new PerfilVista(true, new HashSet<string>()));
            core.WebMessageReceived += async (_, e) =>
            {
                string json;
                try { json = e.WebMessageAsJson; }
                catch (ArgumentException) { return; }
                await _puente.RecibirAsync(e.Source, json);
            };
            core.NavigationCompleted += (_, _) => { if (!IsDisposed && ContainsFocus) _web.Focus(); };
            core.Navigate(Url);
            if (_rendimientoPendiente) { _rendimientoPendiente = false; _estado.Pedir(); }   // el estado ya trae fps, ahorro y pausa
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException or ArgumentException)
        {
            _o.Registro.Error("No se pudo abrir la ventana de ajustes: " + ex.GetType().Name);
            Close();
        }
    }

    private void Publicar(string json)
    {
        if (!IsDisposed && _web.CoreWebView2 is not null) _web.CoreWebView2.PostWebMessageAsJson(json);
    }

    /// <summary>Captura la zona (px CSS; <paramref name="vista"/> es el innerWidth/innerHeight de la interfaz) de la ventana, la lleva a 640x360 y la devuelve como PNG.</summary>
    private async Task<byte[]?> CapturarAsync(Rect rect, Vista vista)
    {
        if (_web.CoreWebView2 is null || IsDisposed) return null;
        using var captura = new MemoryStream();
        await _web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, captura);
        captura.Position = 0;
        using var pantalla = new Bitmap(captura);
        var escala = Captura.Escala(pantalla.Width, vista.Ancho);
        var origen = Captura.Origen(rect, escala, pantalla.Width, pantalla.Height);
        if (origen.Width < 8 || origen.Height < 8) return null;
        using var miniatura = new Bitmap(640, 360, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(miniatura))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.DrawImage(pantalla, new Rectangle(0, 0, 640, 360), origen, GraphicsUnit.Pixel);
        }
        using var salida = new MemoryStream();
        miniatura.Save(salida, ImageFormat.Png);
        return salida.ToArray();
    }
}
