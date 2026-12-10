using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;

namespace Wildwall.Escritorio;

/// <summary>Recorre las ventanas de nivel superior en orden Z (de arriba hacia abajo). Solo rectángulos: nunca títulos.</summary>
internal sealed class LectorVentanas
{
    readonly List<nint> hwnds = new(256);
    readonly EnumWindowsProc juntar;

    /// <summary>Los lienzos propios: no cuentan como ventanas.</summary>
    public HashSet<nint> Lienzos { get; set; } = [];

    public LectorVentanas() => juntar = (h, _) => { hwnds.Add(h); return true; };

    /// <param name="ventanas">Las que van al fondo como borde, en pantalla virtual.</param>
    /// <param name="cubrientes">Las que pueden pausar un monitor.</param>
    public void Leer(List<Rect> ventanas, List<Cubriente> cubrientes)
    {
        ventanas.Clear();
        cubrientes.Clear();
        hwnds.Clear();
        Win32.EnumWindows(juntar, 0);
        foreach (var h in hwnds)
        {
            var d = new VentanaReal(h, Lienzos);
            switch (FiltroVentanas.Clasificar(ref d))
            {
                case TipoVentana.Ventana: ventanas.Add(d.Marco); cubrientes.Add(new Cubriente(d.Marco, false)); break;
                case TipoVentana.SinMarco: cubrientes.Add(new Cubriente(d.Marco, false)); break;
                case TipoVentana.Maximizada: cubrientes.Add(new Cubriente(d.Marco, true)); break;
            }
        }
        hwnds.Clear();
    }

    /// <summary>Lee cada dato de la ventana recién cuando el filtro lo pide, y una sola vez.</summary>
    struct VentanaReal(nint h, HashSet<nint> lienzos) : IDatosVentana
    {
        uint? estiloEx;
        Rect? marco;

        public readonly bool Visible => Win32.IsWindowVisible(h);
        public readonly bool Minimizada => Win32.IsIconic(h);
        public readonly bool EsLienzo => lienzos.Contains(h);
        public readonly uint Estilo => Win32.LeerEstilo(h, Win32.GWL_STYLE);
        public uint EstiloEx => estiloEx ??= Win32.LeerEstilo(h, Win32.GWL_EXSTYLE);
        public readonly bool ClaseExcluida => Win32.EsClase(h, FiltroVentanas.ClasesExcluidas);
        public readonly bool Oculta => Win32.DwmGetWindowAttribute(h, Win32.DWMWA_CLOAKED, out int c, sizeof(int)) == 0 && c != 0;
        public readonly bool Maximizada => Win32.IsZoomed(h);

        public Rect Marco => marco ??= LeerMarco();

        readonly Rect LeerMarco()
        {
            if (Win32.DwmGetWindowAttribute(h, Win32.DWMWA_EXTENDED_FRAME_BOUNDS, out RECT r, System.Runtime.InteropServices.Marshal.SizeOf<RECT>()) != 0
                && !Win32.GetWindowRect(h, out r))
                return default;
            return Geometria.DesdeBordes(r.Left, r.Top, r.Right, r.Bottom);
        }
    }
}
