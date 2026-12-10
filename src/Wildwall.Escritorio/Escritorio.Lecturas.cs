using Microsoft.Win32;
using Wildwall.Contratos;
using Wildwall.Escritorio.Nativo;
using Temporizador = System.Windows.Forms.Timer;

namespace Wildwall.Escritorio;

// Las lecturas: ventanas y pausa (sondeo de 10 Hz, 30 Hz mientras se arrastra una ventana y 2 Hz con todo pausado),
// íconos (gancho de eventos sobre el Explorador + respaldo de 1 s), puntero y clic (sondeo de 33 ms, sin ganchos de mouse),
// sonido (pico cada 33 ms) y energía (cada 30 s y al avisar Windows).
public sealed partial class Escritorio
{
    readonly LectorVentanas lector = new();
    readonly List<Rect> ventanasZ = [];
    readonly List<Cubriente> cubrientes = [];
    readonly UltimosValores iconos = new(), ventanas = new();
    readonly SeguimientoPausa pausas = new();
    readonly EstadoArrastre arrastre = new();
    readonly ArrastreIconos arrastreIc = new();
    bool bloqueada, apagada, pantallaCompleta, arrastrando, leerPuntero, leerSonido;
    bool enAhorro = Energia.EnAhorro();
    long proximaConsulta;
    float ultimoSonido = -1;

    LectorIconos? lectorIconos;
    LectorSonido? sonido;
    SeguidorPuntero? seguidor;
    readonly Temporizador tVentanas = new() { Interval = 100 };
    readonly Temporizador tIconos = new() { Interval = 1000 };
    readonly Temporizador tAgrupar = new() { Interval = 100 };
    readonly Temporizador tPuntero = new() { Interval = 33 };
    readonly Temporizador tSonido = new() { Interval = 33 };
    readonly Temporizador tEnergia = new() { Interval = 30000 };
    readonly Temporizador tBoton = new() { Interval = 40 };

    // Los delegados de los ganchos se guardan en campos para que el recolector no los junte mientras Windows los llama.
    WinEventProc? procIconos, procVentanas;
    nint ganchoIconos;
    nint[] ganchosVentanas = [];

    public bool EnAhorro => enAhorro;

    public bool Arrastrando => arrastrando;

    public bool ArrastrandoIcono => arrastreIc.Activo;

    public bool LeerPuntero
    {
        get => leerPuntero;
        set { leerPuntero = value; if (iniciado && !detenido) AjustarTemporizadores(); }
    }

    public bool LeerSonido
    {
        get => leerSonido;
        set
        {
            if (leerSonido == value) return;
            leerSonido = value;
            if (value) sonido ??= new LectorSonido();
            else { sonido?.Dispose(); sonido = null; ultimoSonido = -1; }
            if (iniciado && !detenido) AjustarTemporizadores();
        }
    }

    public bool Pausado(string idMonitor)
    {
        int i = monitores.FindIndex(m => m.Info.Id == idMonitor);
        return pausas[i];
    }

    public IReadOnlyList<Rect> Iconos(string idMonitor) => iconos.Obtener(idMonitor);

    public IReadOnlyList<Rect> Ventanas(string idMonitor) => ventanas.Obtener(idMonitor);

    void IniciarLecturas()
    {
        seguidor = new SeguidorPuntero((id, x, y, d) => Puntero?.Invoke(id, x, y, d), (id, x, y) => Clic?.Invoke(id, x, y));
        lectorIconos = new LectorIconos(r => contexto!.Post(_ => AlLeerIconos(r), null));
        tVentanas.Tick += (_, _) => SondearVentanas();
        tIconos.Tick += (_, _) => lectorIconos?.Pedir();
        tAgrupar.Tick += (_, _) => { tAgrupar.Stop(); lectorIconos?.Pedir(); };
        tPuntero.Tick += (_, _) => SondearPuntero();
        tSonido.Tick += (_, _) => SondearSonido();
        tEnergia.Tick += (_, _) => RevisarEnergia();
        tBoton.Tick += (_, _) => SondearBoton();
        SystemEvents.PowerModeChanged += AlCambiarEnergia;

        procIconos = AlEventoIconos;
        procVentanas = AlEventoVentana;
        ganchosVentanas =
        [
            Win32.SetWinEventHook(Win32.EVENT_SYSTEM_FOREGROUND, Win32.EVENT_SYSTEM_FOREGROUND, 0, procVentanas, 0, 0, Win32.WINEVENT_OUTOFCONTEXT),
            Win32.SetWinEventHook(Win32.EVENT_SYSTEM_MOVESIZESTART, Win32.EVENT_SYSTEM_MOVESIZEEND, 0, procVentanas, 0, 0, Win32.WINEVENT_OUTOFCONTEXT),
            Win32.SetWinEventHook(Win32.EVENT_SYSTEM_MINIMIZESTART, Win32.EVENT_SYSTEM_MINIMIZEEND, 0, procVentanas, 0, 0, Win32.WINEVENT_OUTOFCONTEXT),
        ];
        tVentanas.Start();
        tEnergia.Start();
    }

    /// <summary>Gancho fuera de contexto solo sobre el proceso del Explorador; se filtra a su SysListView32.</summary>
    void EngancharIconos()
    {
        if (ganchoIconos != 0) Win32.UnhookWinEvent(ganchoIconos);
        ganchoIconos = 0;
        var lista = enganche?.Lista ?? 0;
        if (lista == 0 || procIconos == null) return;
        Win32.GetWindowThreadProcessId(lista, out var proceso);
        if (proceso == 0) return;
        ganchoIconos = Win32.SetWinEventHook(Win32.EVENT_OBJECT_CREATE, Win32.EVENT_OBJECT_LOCATIONCHANGE, 0, procIconos, proceso, 0, Win32.WINEVENT_OUTOFCONTEXT);
    }

    void AlEventoIconos(nint gancho, uint evento, nint hwnd, int idObjeto, int idHijo, uint hilo, uint tiempo)
    {
        if (!detenido && hwnd != 0 && hwnd == enganche?.Lista && !tAgrupar.Enabled) tAgrupar.Start();
    }

    void AlEventoVentana(nint gancho, uint evento, nint hwnd, int idObjeto, int idHijo, uint hilo, uint tiempo)
    {
        if (detenido) return;
        if (evento == Win32.EVENT_SYSTEM_MOVESIZESTART) arrastre.Empezo(Environment.TickCount64);
        else if (evento == Win32.EVENT_SYSTEM_MOVESIZEEND) arrastre.Termino();
        SondearVentanas();
    }

    void SondearVentanas()
    {
        if (detenido || !iniciado) return;
        var ahora = Environment.TickCount64;
        if (ahora >= proximaConsulta)
        {
            proximaConsulta = ahora + 1000;
            pantallaCompleta = Win32.SHQueryUserNotificationState(out var q) == 0
                               && q is Win32.QUNS_RUNNING_D3D_FULL_SCREEN or Win32.QUNS_PRESENTATION_MODE;
        }
        lector.Leer(ventanasZ, cubrientes);
        var pausa = DecisionPausa.Decidir(limites, cubrientes, bloqueada, apagada, pantallaCompleta);
        var asignadas = Geometria.AsignarVentanas(ventanasZ, limites);
        var lista = monitores;
        var cambiaron = pausas.Aplicar(pausa, out var reanudo);
        for (int i = 0; i < lista.Count && i < pausas.Cantidad; i++)
        {
            var id = lista[i].Info.Id;
            if (ventanas.Actualizar(id, asignadas[i])) VentanasCambiaron?.Invoke(id, ventanas.Obtener(id));
            if (cambiaron.Contains(i)) PausaCambio?.Invoke(id, pausas[i]);
            if (!ReferenceEquals(lista, monitores)) return;   // un manejador rehízo el enganche
        }
        if (reanudo) lectorIconos?.Pedir();
        ActualizarArrastre();
        AjustarTemporizadores();
    }

    /// <summary>Avisa (en el hilo de UI) solo cuando cambia. El estado vuelve a false solo a los 30 s sin el fin.</summary>
    void ActualizarArrastre()
    {
        var ahora = arrastre.Activo(Environment.TickCount64);
        if (ahora == arrastrando) return;
        arrastrando = ahora;
        ArrastreCambio?.Invoke(ahora);
    }

    void AjustarTemporizadores()
    {
        bool todo = pausas.Todo;
        int intervalo = todo ? 500 : arrastrando ? 33 : 100;
        if (tVentanas.Interval != intervalo) tVentanas.Interval = intervalo;
        tIconos.Enabled = tBoton.Enabled = !todo && enganche != null;
        bool puntero = leerPuntero && !todo;
        if (tPuntero.Enabled && !puntero) seguidor?.Soltar();
        tPuntero.Enabled = puntero;
        tSonido.Enabled = leerSonido && !todo;
    }

    void AlLeerIconos(List<Rect>? leidos)
    {
        if (detenido || leidos == null) return;
        // La lectura de después de soltar cierra el arrastre antes de avisar los rects, así el primer aviso ya va con arrastrando=false.
        var paso = arrastreIc.AlLlegarLectura(Environment.TickCount64);
        AplicarArrastreIc(paso, false);
        var asignados = Geometria.AsignarIconos(leidos, limites);
        var lista = monitores;
        var cambios = new bool[Math.Min(lista.Count, asignados.Length)];
        for (int i = 0; i < cambios.Length; i++)
        {
            var id = lista[i].Info.Id;
            if (cambios[i] = iconos.Actualizar(id, asignados[i])) { IconosCambiaron?.Invoke(id, iconos.Obtener(id)); }
            if (!ReferenceEquals(lista, monitores)) return;
        }
        if (ArrastreIconos.AvisarFin(paso, cambios)) ArrastreIconoCambio?.Invoke(false);
    }

    /// <summary>Solo se mira el botón principal y qué ventana hay bajo el cursor; no se guarda nada ni se lee el teclado.</summary>
    void SondearBoton()
    {
        if (detenido || !iniciado) return;
        int tecla = Win32.GetSystemMetrics(Win32.SM_SWAPBUTTON) != 0 ? Win32.VK_RBUTTON : Win32.VK_LBUTTON;
        bool boton = (Win32.GetAsyncKeyState(tecla) & 0x8000) != 0;
        bool sobre = boton && !arrastreIc.Apretado && Win32.GetCursorPos(out var p) && EsEscritorio(Win32.WindowFromPoint(p));
        AplicarArrastreIc(arrastreIc.Avanzar(boton, sobre, false, Environment.TickCount64), true);
    }

    void AplicarArrastreIc(ArrastreIconos.Paso paso, bool avisar)
    {
        if (paso.PedirLectura) lectorIconos?.Pedir();
        if (avisar && (paso.Empezo || paso.Termino)) ArrastreIconoCambio?.Invoke(paso.Empezo);
    }

    void SondearPuntero()
    {
        if (detenido || seguidor == null || !Win32.GetCursorPos(out var p)) return;
        string? id = null;
        int x = 0, y = 0;
        int i = Geometria.MonitorDelPunto(p.X, p.Y, limites);
        if (i >= 0 && !pausas[i] && EsEscritorio(Win32.WindowFromPoint(p)))
        {
            id = monitores[i].Info.Id;
            x = p.X - limites[i].X;
            y = p.Y - limites[i].Y;
        }
        // Del teclado y el mouse solo se mira si el botón izquierdo está apretado; no se guarda nada.
        bool boton = (Win32.GetAsyncKeyState(Win32.VK_LBUTTON) & 0x8000) != 0;
        seguidor.Paso(id, x, y, boton);
    }

    /// <summary>El cursor está sobre el escritorio: la lista de íconos, su SHELLDLL_DefView o un lienzo (o algo adentro).</summary>
    bool EsEscritorio(nint hwnd)
    {
        var e = enganche;
        if (hwnd == 0 || e == null) return false;
        if (hwnd == e.Lista || hwnd == e.DefView) return true;
        var propios = nativos;
        for (int nivel = 0; nivel < 6 && hwnd != 0; nivel++)
        {
            foreach (var l in propios)
                if (l.Handle == hwnd) return true;
            hwnd = Win32.GetAncestor(hwnd, Win32.GA_PARENT);
        }
        return false;
    }

    void SondearSonido()
    {
        if (detenido || sonido?.Leer() is not { } nivel) return;
        var q = MathF.Round(nivel * 100f) / 100f;
        if (q == ultimoSonido) return;
        ultimoSonido = q;
        Sonido?.Invoke(q);
    }

    void RevisarEnergia()
    {
        var ahora = Energia.EnAhorro();
        if (ahora == enAhorro) return;
        enAhorro = ahora;
        AhorroCambio?.Invoke(ahora);
    }

    void AlCambiarEnergia(object? origen, PowerModeChangedEventArgs e) =>
        contexto?.Post(_ => { if (!detenido) RevisarEnergia(); }, null);

    void DetenerLecturas()
    {
        foreach (var t in new[] { tVentanas, tIconos, tAgrupar, tPuntero, tSonido, tEnergia, tBoton }) t.Stop();
        if (ganchoIconos != 0) Win32.UnhookWinEvent(ganchoIconos);
        ganchoIconos = 0;
        foreach (var g in ganchosVentanas)
            if (g != 0) Win32.UnhookWinEvent(g);
        ganchosVentanas = [];
        lectorIconos?.Dispose();
        lectorIconos = null;
    }

    void LiberarLecturas()
    {
        foreach (var t in new[] { tVentanas, tIconos, tAgrupar, tPuntero, tSonido, tEnergia, tBoton }) t.Dispose();
        sonido?.Dispose();
        sonido = null;
    }
}
