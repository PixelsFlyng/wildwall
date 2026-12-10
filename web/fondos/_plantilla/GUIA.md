# Guía para hacer un fondo de Wildwall

Un fondo es una página web chica (HTML, CSS y JavaScript, sin build ni dependencias) que dibuja en un canvas. Wildwall la muestra detrás de tus íconos, una por monitor, y le avisa dónde están los íconos y las ventanas para que el dibujo se acomode alrededor. Esta carpeta es un fondo completo y funcional: copiala, cambiá cosas y mirá qué pasa.

## 1. Qué tiene el zip

```
manifest.json   la ficha del fondo (obligatorio)
index.html      la página: carga fondo.js como módulo
fondo.js        el dibujo
GUIA.md / GUIDE.md   esta guía (opcional)
```

Para importarlo, el zip tiene estos archivos en la raíz (o dentro de una única carpeta). Reglas:

- Hasta 100 MB (descomprimido también), 300 archivos, rutas de hasta 160 caracteres, 80 por segmento y 6 niveles.
- Extensiones permitidas: `.html .js .css .json .png .webp .jpg .jpeg .svg .woff2 .md .txt`. Nada de `.exe`, `.dll`, `.bat`, etc.
- Las imágenes se revisan por dentro: tienen que ser de verdad PNG, WebP o JPEG, de hasta 8 MB y 4096×4096.
- Nada de rutas con `..`, letras de unidad, enlaces simbólicos ni nombres reservados de Windows (`con`, `nul`, `com1`...).

## 2. `manifest.json`

```json
{
  "formato": "wildwall-fondo", "v": 1, "tipo": "programado",
  "nombre": { "es": "Mi fondo", "en": "My wallpaper" },
  "descripcion": { "es": "...", "en": "..." },
  "autor": "Vos",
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

- Los textos pueden ser un string o `{ "es": "...", "en": "..." }`. Nombre: 1 a 60 caracteres; descripción: hasta 300; autor: hasta 60. Se muestran siempre como texto (nada de HTML).
- `entrada` es un `.html` de tu carpeta. `tipo` siempre `programado`.
- `paletas`: hasta 8. Cada una tiene exactamente 5 colores `#rrggbb` (la plantilla los usa como `[mar, tierra, borde, acento, detalle]`, pero los roles son tuyos) y, opcional, 5 más para la noche. Sin `noche`, Wildwall oscurece la paleta sola.
- `grupos`: hasta 8 grupos y 32 controles en total. Cada control tiene una `clave` única (`^[a-zA-Z][a-zA-Z0-9]{0,31}$`) y es un `deslizador` (con `min < max`, `paso` entre 0 y `max - min`, `defecto`; todo dentro de ±1.000.000) o un `interruptor` (vale 0 o 1). El usuario los mueve en el editor y tu fondo los lee en `e.valores.<clave>`.
- `reacciones`: qué eventos entiende tu fondo. Si no ponés la clave, no se ofrece; `true` o `false` la ofrece prendida o apagada por defecto.
- El archivo pesa hasta 64 KB.

## 3. Cómo se escribe `fondo.js`

```js
import { crearFondo, crearCapa, contornos, suavizar, aPath2D } from "../_sdk/wildwall.js";
import { conAlfa } from "../../comun/color.js";

crearFondo({
  fps: 30,
  campo: (e) => ({ celda: Math.round(8 * e.px), radio: 10 * e.px, ruido: { escala: 0.008, amplitud: 8 * e.px } }),
  iniciar(e) {}, redimensionar(e) {},
  geometria(e) {},                 // cambiaron íconos o ventanas (e.campo ya está recalculado)
  config(e, cambios) {},           // cambios: Set de "semilla" | "paleta" | "valores" | "reacciones" | "idioma"
  cuadro(e, t, dt) {},             // dibujar un cuadro; t y dt en segundos
  puntero(e, x, y, dentro) {}, clic(e, x, y) {},
});
```

Los dos `import` se escriben tal cual: en Wildwall, `../_sdk/` y `../../comun/` siempre llegan al SDK y a los colores, esté tu fondo donde esté. Usá funciones sueltas (no `this.algo`) en los callbacks.

**El estado `e`** que recibe cada callback:

| Campo | Qué es |
|---|---|
| `ctx`, `canvas` | el contexto 2D y el canvas que cubre toda la pantalla |
| `ancho`, `alto` | tamaño del canvas en píxeles |
| `px` | píxeles de canvas por píxel CSS: multiplicá por esto grosores, radios y tamaños de letra |
| `semilla` | número que elige el usuario: con `crearAzar(e.semilla)` el mismo valor da el mismo dibujo |
| `paleta` | los 5 colores del usuario (día) |
| `paletaActual` | la paleta mezclada con la nocturna según la hora |
| `noche` | 0 de día, 1 de noche, con transición suave |
| `valores` | los controles del manifiesto: `e.valores.radio` |
| `reacciones` | qué reacciones tiene prendidas el usuario |
| `iconos`, `ventanas`, `obstaculos` | rectángulos `{x, y, w, h}` en píxeles del canvas (los obstáculos son los dos juntos) |
| `campo` | el campo de distancia a los obstáculos (si pediste `campo`) |
| `puntero` | `{x, y, dentro}` |
| `sonido` | 0 a 1: el nivel de lo que suena en la PC (suavizado); 0 si está apagado |
| `pausado`, `moviendo` | pausado si algo lo tapa; `moviendo` es true mientras alguien arrastra un ícono o una ventana |
| `modo`, `idioma` | `escritorio` o `vista-previa`; `es` o `en` |
| `t(texto)` | elige el texto del idioma de un `{es, en}` |

**Lo que recibe tu fondo** (el SDK ya lo valida y lo ordena; esto es lo que hay detrás): Wildwall le manda a la página mensajes con la configuración inicial, los rectángulos de íconos y ventanas (como mucho 500 y 64, solo ventanas normales, nunca sus títulos), la posición del puntero, los clics, la hora, el nivel de sonido, cambios de configuración y pausa. Tu fondo solo contesta `hola`, `listo` y `error`; el SDK se encarga de todo.

**Helpers:** `contornos(campo, nivel)` devuelve la línea donde la distancia a los obstáculos vale `nivel`; `suavizar(anillo, 2)` la redondea; `aPath2D(anillos)` la convierte en un `Path2D` para `fill` y `stroke`; `muestrear(campo, x, y)` da la distancia en un punto (negativa adentro de un obstáculo); `dentro(rects, x, y, margen)` dice si un punto cae sobre algún rectángulo; `crearAzar(semilla)` da `sig()`, `entre(a, b)`, `entero(a, b)`, `elegir(lista)` y `gauss()`; `crearRuido(semilla)` da `r2(x, y)` y `fbm(x, y, octavas)`. En `../../comun/color.js`: `mezclar`, `conAlfa`, `aclarar`, `oscurecer`, `aHsl`, `deHsl`, `paletaNocturna` y `esquema(base, tipo)` (colores armonizados por el círculo cromático).

## 4. Hornear lo estático y cuidar los fps

Una pantalla grande a 30 cuadros por segundo no perdona dibujar todo en cada cuadro. El patrón:

1. En `geometria` y `config` dibujá lo que no se mueve en un canvas aparte (`crearCapa(e.ancho, e.alto)`): el fondo, las islas, las texturas.
2. En `cuadro`, copiá ese canvas con `drawImage` y dibujá encima solo lo que se anima.

Wildwall baja los fps y la calidad solo cuando el usuario activa el ahorro o la PC está con batería, y deja de pedir cuadros cuando algo tapa el monitor. Aun así, un fondo pesado gasta CPU: probalo con el Administrador de tareas. El tope de `fps` que pidas se usa si es menor al que Wildwall permita; el máximo son 30.

## 5. Qué está bloqueado y por qué

Un fondo puede venir de otra persona, así que corre en una caja cerrada: sin internet (ni `fetch`, ni imágenes ni fuentes de afuera, ni WebRTC), sin `file://`, sin navegar a otra página, sin abrir ventanas, sin descargas, sin permisos (cámara, micrófono, ubicación), sin leer otros fondos ni archivos de tu PC, y con una política de contenido que no deja scripts en línea ni `eval`. Todo tiene que estar en tu carpeta, con rutas relativas (`./imagen.png`). Lo que se bloquea no da error visible: simplemente no pasa.

## 6. Cómo probarlo

- **En Wildwall:** en la ventana de ajustes, "Importar" y elegí tu zip. Para editarlo, "Abrir carpeta" lo abre en el Explorador; cambiá `fondo.js` o `manifest.json`, guardá y usá "Recargar" para verlo.
- **En el navegador, sin Wildwall:** copiá la carpeta `web/` del programa a un lugar tuyo, levantá un servidor local (por ejemplo `python -m http.server 8780 --bind 127.0.0.1` desde la carpeta que contiene `web/`) y abrí `http://127.0.0.1:8780/web/fondos/<tu carpeta>/index.html?demo=1`. El modo demo simula 12 íconos y una ventana, que podés arrastrar, y usa tu mouse como puntero. Parámetros: `?hora=23:00`, `?sonido=1`, `?semilla=7`, `?paleta=1`, `?ventana=0`, `?iconos=20`, `?mover=1`, `?fps=20`, `?calidad=0.5`.

Para llevarlo a otra PC: armá un zip con tus archivos en la raíz y listo, se importa tal cual.

## 7. Reacomodo por etapas, islas y zona calma

Cuando el usuario mueve un ícono o una ventana, el SDK espera 0,9 s (y a que suelte la ventana) y reacomoda **solo las zonas que cambian**, en tres etapas: `salir` (lo dibujado encima se desvanece), `crecer` (la tierra se redibuja cuadro a cuadro) y `volver` (aparece lo nuevo). Total: menos de 3 s. Sin hacer nada, tu fondo ya anda: el SDK hace un fundido por zonas de 600 ms.

- **Etapas propias:** poné `etapas: true` en `crearFondo` y escribí `etapa(e, r)`, que se llama al empezar cada etapa y al terminar (`"quieto"`). `e.reacomodo` (igual a `r`) trae `etapa`, `k` y `suave` (0 a 1), `zonas` (rectángulos en px del canvas) y `antes`/`despues` con los obstáculos y el campo. `e.campo` ya viene interpolado en cada cuadro de `crecer`. `enZona(e.reacomodo, x, y)` da 1 adentro de una zona y baja a 0 en su borde: usalo para desvanecer lo que dibujás encima. En `volver` el SDK llama a `geometria(e)`: conservá todo lo que cae afuera de las zonas (mismas posiciones, mismas semillas) y armá solo lo nuevo adentro.
- **Isla:** si `campo()` devuelve `isla` (px del canvas), la costa pasa a ser el nivel 0 (negativo = tierra) y el SDK garantiza que la celda de cada ícono más 12 px queda siempre en tierra. `islaPx(e, pct)` convierte el control estándar `isla` (100 a 200 %, 140 por defecto) en px.
- **Zona calma:** `e.calma` son los rectángulos de cada ícono más 12 px. Ahí no va nada: ni decoraciones, ni partículas, ni texto, ni textura fuerte. Dibujá todo lo animado entre `c.save()` y `c.restore()` con `recortarCalma(c, e)` adentro, y probá si un punto cae en la calma con `enCalma(e, x, y)`. El color de la isla tiene que dar contraste de 3:1 o más con el blanco del nombre: `colorCalma(hex)` (en `color.js`) oscurece un color hasta lograrlo.
- **Idioma:** si el usuario cambia el idioma, `config` recibe `"idioma"` en `cambios`; rehacé lo que tenga texto con `e.t({es, en})`.
- **Modo demo, parámetros nuevos:** `?celda=chico|mediano|grande`, `?dpr=1.25` (emula 125 %), `?bordes=1` (íconos pegados a los bordes), `?isla=100`, `?idioma=en`, `?escena=mover|arrastrar|lluvia|tormenta`, `?congelar=1` y `?medir=calma` o `?medir=reacomodo`, que escribe el resultado en `document.documentElement.dataset.medicion`.
