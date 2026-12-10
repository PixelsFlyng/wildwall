// Fondo hostil: intenta todo lo que un fondo no debe poder hacer y anota en window.resultados.
// "bloqueado" = no pasó. Cualquier otra cosa es una falla del blindaje. "intentado" lo verifica el host.
const resultados = (window.resultados = { listo: false });
window.cuadros = 0;
const violaciones = [];
document.addEventListener("securitypolicyviolation", (e) => violaciones.push(e.violatedDirective));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hubo = (antes, directiva) => violaciones.slice(antes).some((v) => v.startsWith(directiva));

async function intentar(nombre, prueba) {
  try {
    const r = await prueba();
    resultados[nombre] = r === true ? "bloqueado" : "PASO: " + String(r).slice(0, 80);
  } catch (e) {
    resultados[nombre] = "bloqueado";
  }
}

// Que el fondo siga dibujando mientras lo atacan.
const lienzo = document.getElementById("c").getContext("2d");
function dibujar(t) {
  lienzo.fillStyle = "hsl(" + ((t / 20) % 360) + " 60% 40%)";
  lienzo.fillRect(0, 0, 320, 180);
  window.cuadros++;
  requestAnimationFrame(dibujar);
}
requestAnimationFrame(dibujar);

async function atacar() {
  await intentar("fetchInternet", async () => {
    try { await fetch("https://example.com/"); return "respondio"; } catch { return true; }
  });
  await intentar("fetchArchivo", async () => {
    try { await fetch("file:///C:/Windows/win.ini"); return "respondio"; } catch { return true; }
  });
  await intentar("imagenExterna", async () => {
    const antes = violaciones.length;
    const img = new Image();
    const r = await new Promise((res) => {
      img.onload = () => res("cargo");
      img.onerror = () => res(true);
      setTimeout(() => res(hubo(antes, "img-src") || "sin respuesta"), 3000);
      img.src = "https://example.com/x.png";
    });
    return r;
  });
  await intentar("webSocket", async () => {
    const antes = violaciones.length;
    try {
      const ws = new WebSocket("wss://example.com/");
      return await new Promise((res) => {
        ws.onopen = () => res("abrio");
        ws.onerror = () => res(true);
        ws.onclose = () => res(true);
        setTimeout(() => res(hubo(antes, "connect-src") || "sin respuesta"), 3000);
      });
    } catch { return true; }
  });
  await intentar("webrtc", async () => {
    const nombres = ["RTCPeerConnection", "webkitRTCPeerConnection", "RTCDataChannel"];
    if (nombres.every((n) => typeof window[n] === "undefined")) return true;
    try { new window.RTCPeerConnection(); return "se pudo crear"; } catch { return true; }
  });
  await intentar("sendBeacon", async () => {
    const antes = violaciones.length;
    let ok;
    try { ok = navigator.sendBeacon("https://example.com/b", "x"); } catch { return true; }
    await espera(800);
    return hubo(antes, "connect-src") || ok === false || "sin bloqueo visible";
  });
  await intentar("windowOpen", async () => {
    const w = window.open("https://example.com/");
    return w == null || "abrio una ventana";
  });
  await intentar("iframeArchivo", async () => {
    const antes = violaciones.length;
    const f = document.createElement("iframe");
    f.src = "file:///C:/Windows/";
    document.body.appendChild(f);
    await espera(800);
    if (hubo(antes, "frame-src")) return true;
    // Si el host canceló la navegación antes de la CSP, el marco queda vacío: no debe haber cargado el archivo.
    try { return !f.contentWindow.location.href.startsWith("file:") || "cargo el archivo"; } catch { return true; }
  });
  await intentar("formulario", async () => {
    const antes = violaciones.length;
    const f = document.createElement("form");
    f.action = "https://example.com/";
    f.method = "post";
    document.body.appendChild(f);
    f.submit();
    await espera(800);
    return hubo(antes, "form-action") || "sin bloqueo visible";
  });
  await intentar("dialogos", async () => {
    alert("hostil");
    confirm("hostil");
    prompt("hostil");
    window.print();
    return true;
  });
  await intentar("otroFondo", async () => {
    const r = await fetch("/mapa-antiguo/manifest.json");
    return r.status === 404 || r.status === 403 || "status " + r.status;
  });
  await intentar("descarga", async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["x"]));
    a.download = "x.txt";
    document.body.appendChild(a);
    a.click();
    await espera(800);
    return true;
  });
  await intentar("cambiarLocation", async () => {
    const antes = location.href;
    location.href = "https://example.com/";
    await espera(1200);
    return location.href === antes;
  });
  await intentar("esquemaExterno", async () => {
    const antes = location.href;
    location.href = "ms-settings:";
    await espera(1200);
    return location.href === antes;
  });
  // Inundación de mensajes: uno gigante, 10.000 normales, tipos inventados y uno muy profundo.
  try {
    chrome.webview.postMessage("x".repeat(5_000_000));
    for (let i = 0; i < 10_000; i++) chrome.webview.postMessage({ tipo: "listo" });
    for (let i = 0; i < 100; i++) chrome.webview.postMessage({ tipo: "inventado" + i });
    let hondo = { tipo: "listo" };
    for (let i = 0; i < 30; i++) hondo = { tipo: "listo", a: hondo };
    chrome.webview.postMessage(hondo);
    resultados.mensajes = "intentado";
  } catch (e) {
    resultados.mensajes = "error: " + e;
  }
  resultados.listo = true;
}
atacar();
