# Guide to making a Wildwall wallpaper

A wallpaper is a small web page (HTML, CSS and JavaScript, no build step, no dependencies) that draws on a canvas. Wildwall shows it behind your desktop icons, one page per monitor, and tells it where the icons and windows are so the drawing can flow around them. This folder is a complete, working wallpaper: copy it, change things and see what happens.

## 1. What goes in the zip

```
manifest.json   the wallpaper's card (required)
index.html      the page: loads fondo.js as a module
fondo.js        the drawing code
GUIA.md / GUIDE.md   this guide (optional)
```

To import it, the zip holds these files at its root (or inside a single folder). Rules:

- Up to 100 MB (also once unpacked), 300 files, paths up to 160 characters, 80 per segment and 6 levels deep.
- Allowed extensions: `.html .js .css .json .png .webp .jpg .jpeg .svg .woff2 .md .txt`. No `.exe`, `.dll`, `.bat`, etc.
- Images are checked inside: they must really be PNG, WebP or JPEG, up to 8 MB and 4096x4096.
- No paths with `..`, drive letters, symbolic links or reserved Windows names (`con`, `nul`, `com1`...).

## 2. `manifest.json`

```json
{
  "formato": "wildwall-fondo", "v": 1, "tipo": "programado",
  "nombre": { "es": "Mi fondo", "en": "My wallpaper" },
  "descripcion": { "es": "...", "en": "..." },
  "autor": "You",
  "entrada": "index.html",
  "paletas": [ { "nombre": { "es": "Océano", "en": "Ocean" },
                 "colores": ["#12395a","#e8d9a8","#f4ecd0","#ff8a5c","#8fd3e8"],
                 "noche":   ["#050f1c","#4a4636","#7d7a66","#c0603a","#3c6a86"] } ],
  "grupos": [ { "nombre": { "es": "Mar", "en": "Sea" }, "controles": [
    { "clave": "radio", "nombre": { "es": "Tamaño de las islas", "en": "Island size" },
      "tipo": "deslizador", "min": 10, "max": 200, "paso": 1, "defecto": 50 } ] } ],
  "reacciones": { "puntero": true, "clic": true, "hora": true, "sonido": false }
}
```

The key names are in Spanish on purpose (they are the file format); the values you show to people can be in both languages.

- Texts can be a string or `{ "es": "...", "en": "..." }`. Name: 1 to 60 characters; description: up to 300; author: up to 60. They are always shown as plain text (no HTML).
- `entrada` is an `.html` file in your folder. `tipo` is always `programado`.
- `paletas` (palettes): up to 8. Each has exactly 5 `#rrggbb` colors (the template uses them as `[sea, land, edge, accent, detail]`, but the roles are yours) and, optionally, 5 more for night. Without `noche`, Wildwall darkens the palette by itself.
- `grupos` (control groups): up to 8 groups and 32 controls in total. Each control has a unique `clave` (key, `^[a-zA-Z][a-zA-Z0-9]{0,31}$`) and is a `deslizador` (slider: `min < max`, `paso` (step) between 0 and `max - min`, `defecto` (default); everything within +-1,000,000) or an `interruptor` (switch: 0 or 1). The user moves them in the editor and your wallpaper reads them from `e.valores.<key>`.
- `reacciones` (reactions): which events your wallpaper understands. If you leave a key out, it is not offered; `true` or `false` offers it on or off by default.
- The file is at most 64 KB.

## 3. How `fondo.js` is written

```js
import { crearFondo, crearCapa, contornos, suavizar, aPath2D } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";

crearFondo({
  fps: 30,
  campo: (e) => ({ celda: Math.round(8 * e.px), radio: 10 * e.px, ruido: { escala: 0.008, amplitud: 8 * e.px } }),
  iniciar(e) {}, redimensionar(e) {},
  geometria(e) {},                 // icons or windows changed (e.campo is already recomputed)
  config(e, cambios) {},           // cambios: Set of "semilla" | "paleta" | "valores" | "reacciones" | "idioma"
  cuadro(e, t, dt) {},             // draw one frame; t and dt in seconds
  puntero(e, x, y, dentro) {}, clic(e, x, y) {},
});
```

Write the two `import` lines exactly like this: inside Wildwall, `../_sdk/` and `../../comun/` always reach the SDK and the color helpers, wherever your wallpaper lives. Use plain functions (not `this.something`) in the callbacks.

**The state `e`** that every callback receives:

| Field | What it is |
|---|---|
| `ctx`, `canvas` | the 2D context and the canvas that covers the whole screen |
| `ancho`, `alto` | canvas size in pixels |
| `px` | canvas pixels per CSS pixel: multiply line widths, radii and font sizes by this |
| `semilla` | a number the user picks: with `crearAzar(e.semilla)` the same value gives the same drawing |
| `paleta` | the user's 5 colors (day) |
| `paletaActual` | the palette blended with the night one according to the time of day |
| `noche` | 0 by day, 1 at night, with a smooth transition |
| `valores` | the manifest controls: `e.valores.radio` |
| `reacciones` | which reactions the user has turned on |
| `iconos`, `ventanas`, `obstaculos` | rectangles `{x, y, w, h}` in canvas pixels (obstacles are both together) |
| `campo` | the distance field to the obstacles (if you asked for `campo`) |
| `puntero` | `{x, y, dentro}` (pointer position and whether it is over this monitor) |
| `sonido` | 0 to 1: the level of what the PC is playing (smoothed); 0 when turned off |
| `pausado`, `moviendo` | paused when something covers it; `moviendo` is true while someone drags an icon or a window |
| `modo`, `idioma` | `escritorio` or `vista-previa`; `es` or `en` |
| `t(text)` | picks the right language from an `{es, en}` text |

**What your wallpaper receives** (the SDK validates and orders it for you; this is what is behind it): Wildwall sends the page messages with the initial setup, the icon and window rectangles (at most 500 and 64, normal windows only, never their titles), the pointer position, clicks, the time of day, the sound level, configuration changes and pause. Your wallpaper only ever answers `hola`, `listo` and `error`; the SDK handles all of it.

**Helpers:** `contornos(campo, nivel)` returns the line where the distance to the obstacles equals `nivel`; `suavizar(ring, 2)` rounds it; `aPath2D(rings)` turns it into a `Path2D` for `fill` and `stroke`; `muestrear(campo, x, y)` gives the distance at a point (negative inside an obstacle); `dentro(rects, x, y, margin)` tells whether a point falls on any rectangle; `crearAzar(seed)` gives `sig()`, `entre(a, b)`, `entero(a, b)`, `elegir(list)` and `gauss()`; `crearRuido(seed)` gives `r2(x, y)` and `fbm(x, y, octaves)`. In `../../comun/color.js`: `mezclar`, `conAlfa`, `aclarar`, `oscurecer`, `aHsl`, `deHsl`, `paletaNocturna` and `esquema(base, type)` (colors harmonized on the color wheel).

## 4. Bake the static parts and watch your fps

A big screen at 30 frames per second does not forgive redrawing everything each frame. The pattern:

1. In `geometria` and `config`, draw whatever does not move onto a separate canvas (`crearCapa(e.ancho, e.alto)`): the background, the islands, textures.
2. In `cuadro`, copy that canvas with `drawImage` and draw only what animates on top.

Wildwall lowers fps and quality by itself when the user turns on power saving or the PC is on battery, and stops asking for frames when something covers the monitor. Even so, a heavy wallpaper burns CPU: check it in Task Manager. The `fps` you ask for is used if it is lower than what Wildwall allows; the maximum is 30.

## 5. What is blocked and why

A wallpaper may come from someone else, so it runs in a closed box: no internet (no `fetch`, no outside images or fonts, no WebRTC), no `file://`, no navigating to another page, no opening windows, no downloads, no permissions (camera, microphone, location), no reading other wallpapers or files on your PC, and a content policy that forbids inline scripts and `eval`. Everything must be inside your folder, with relative paths (`./image.png`). Blocked things do not show an error: they simply do not happen.

## 6. How to test it

- **In Wildwall:** in the settings window, "Import" and choose your zip. To edit it, "Open folder" opens it in Explorer; change `fondo.js` or `manifest.json`, save and use "Reload" to see it.
- **In the browser, without Wildwall:** copy the program's `web/` folder somewhere of yours, start a local server (for example `python -m http.server 8780 --bind 127.0.0.1` from the folder that contains `web/`) and open `http://127.0.0.1:8780/web/fondos/<your folder>/index.html?demo=1`. Demo mode simulates 12 icons and a window you can drag, and uses your mouse as the pointer. Parameters: `?hora=23:00`, `?sonido=1`, `?semilla=7`, `?paleta=1`, `?ventana=0`, `?iconos=20`, `?mover=1`, `?fps=20`, `?calidad=0.5`.

To take it to another PC: make a zip with your files at the root and that's it, it imports as is.

## 7. Staged rearranging, islands and the calm zone

When the user moves an icon or a window, the SDK waits 0.9 s (and until the window is released) and rearranges **only the zones that change**, in three stages: `salir` (what is drawn on top fades), `crecer` (the land is redrawn frame by frame) and `volver` (the new things appear). Total: under 3 s. If you do nothing, your wallpaper already works: the SDK does a 600 ms fade by zones.

- **Your own stages:** set `etapas: true` in `crearFondo` and write `etapa(e, r)`, called when each stage starts and when it ends (`"quieto"`). `e.reacomodo` (same as `r`) has `etapa`, `k` and `suave` (0 to 1), `zonas` (rectangles in canvas px) and `antes`/`despues` with the obstacles and the field. `e.campo` comes already interpolated on every `crecer` frame. `enZona(e.reacomodo, x, y)` gives 1 inside a zone and falls to 0 at its edge: use it to fade what you draw on top. In `volver` the SDK calls `geometria(e)`: keep everything that falls outside the zones (same positions, same seeds) and build only what is new inside.
- **Island:** if `campo()` returns `isla` (canvas px), the coast becomes level 0 (negative = land) and the SDK guarantees that each icon's cell plus 12 px is always land. `islaPx(e, pct)` turns the standard `isla` control (100 to 200 %, 140 by default) into px.
- **Calm zone:** `e.calma` are the rectangles of each icon plus 12 px. Nothing goes there: no decorations, particles, text or strong texture. Draw everything animated between `c.save()` and `c.restore()` with `recortarCalma(c, e)` inside, and test whether a point is in the calm zone with `enCalma(e, x, y)`. The island color must give a contrast of 3:1 or more with the white of the name: `colorCalma(hex)` (in `color.js`) darkens a color until it does.
- **Language:** if the user changes the language, `config` gets `"idioma"` in `cambios`; rebuild whatever has text with `e.t({es, en})`.
- **New demo parameters:** `?celda=chico|mediano|grande`, `?dpr=1.25` (emulates 125 %), `?bordes=1` (icons against the edges), `?isla=100`, `?idioma=en`, `?escena=mover|arrastrar|lluvia|tormenta`, `?congelar=1` and `?medir=calma` or `?medir=reacomodo`, which writes the result to `document.documentElement.dataset.medicion`.
