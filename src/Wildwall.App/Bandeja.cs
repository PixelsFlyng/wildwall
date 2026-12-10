using System.Drawing;

namespace Wildwall.App;

/// <summary>Ícono de la bandeja del sistema y su menú.</summary>
public sealed class Bandeja : IDisposable
{
    private readonly NotifyIcon _icono;
    private readonly ToolStripMenuItem _abrir, _pausa, _siguiente, _salir;
    private readonly Orquestador _o;

    public Bandeja(Orquestador o, Action abrir, Action salir)
    {
        _o = o;
        var menu = new ContextMenuStrip();
        _abrir = new ToolStripMenuItem { Font = new Font(SystemFonts.MenuFont ?? SystemFonts.DefaultFont, FontStyle.Bold) };
        _abrir.Click += (_, _) => abrir();
        _pausa = new ToolStripMenuItem();
        _pausa.Click += (_, _) => o.AlternarPausa();
        _siguiente = new ToolStripMenuItem();
        _siguiente.Click += (_, _) => o.SiguienteFondo();
        _salir = new ToolStripMenuItem();
        _salir.Click += (_, _) => salir();
        menu.Items.AddRange([_abrir, _pausa, _siguiente, new ToolStripSeparator(), _salir]);
        AplicarTextos();
        o.IdiomaCambio += _ => AplicarTextos();
        menu.Opening += (_, _) => Refrescar();

        _icono = new NotifyIcon { Icon = Marca.Icono(SystemInformation.SmallIconSize.Width), Text = "Wildwall", ContextMenuStrip = menu, Visible = true };
        _icono.DoubleClick += (_, _) => abrir();
    }

    private void Refrescar() =>
        _pausa.Text = Textos.De(_o.PausaManual ? "bandeja.reanudar" : "bandeja.pausar", _o.Idioma);

    /// <summary>Todos los textos del menú, en el idioma actual (también cuando cambia en vivo).</summary>
    private void AplicarTextos()
    {
        var idioma = _o.Idioma;
        _abrir.Text = Textos.De("bandeja.abrir", idioma);
        _siguiente.Text = Textos.De("bandeja.siguiente", idioma);
        _salir.Text = Textos.De("bandeja.salir", idioma);
        Refrescar();
    }

    public void Globo(string clave)
    {
        _icono.BalloonTipTitle = "Wildwall";
        _icono.BalloonTipText = Textos.De(clave, _o.Idioma);
        _icono.ShowBalloonTip(5000);
    }

    public void Dispose()
    {
        _icono.Visible = false;
        _icono.ContextMenuStrip?.Dispose();
        _icono.Dispose();
    }
}
