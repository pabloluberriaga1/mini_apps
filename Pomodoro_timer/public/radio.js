// Radio de la sala (experimento 🧪): música de YouTube que suena sincronizada para todos.
// - La cola está en rooms/{code}/cola: cualquiera de la sala agrega temas pegando un link.
// - Lo que suena está en rooms/{code}/musica/estado: { cur, playing, manual, offset, startedAt, votos, modo }.
//   Cada navegador calcula en qué segundo tiene que estar con la hora del servidor (ahora()).
// - Saltar es por votos: con más de la mitad de los presentes pasa al siguiente. El anfitrión,
//   los moderadores y el creador saltan directo. Con el reloj bloqueado, las reglas solo dejan
//   avanzar, pausar y cambiar el modo a ellos (los demás votan y agregan).
// - La música es independiente del reloj: suena siempre que haya un tema y nadie la pause a mano.
// - Escuchar es de cada uno: hasta que tocás "Escuchar", YouTube no se carga en tu navegador.
// - Los cambios que pueden pisarse (pasar de tema, pausar) van en transacciones: si varios
//   navegadores lo intentan a la vez, se aplica una sola vez.

const VID = /^[A-Za-z0-9_-]{11}$/;
const MAX_COLA = 50;

// Saca el id de un link de YouTube (watch, youtu.be, shorts, embed, music). null si no es un video.
export function idDeYoutube(texto) {
  const s = String(texto || "").trim();
  if (VID.test(s)) return s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (h === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (h === "youtube.com" || h === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else { const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/); if (m) id = m[2]; }
  }
  return id && VID.test(id) ? id : null;
}

// Saca el id de una playlist de un link de YouTube (youtube.com/playlist?list=…). null si no es una playlist.
export function idDePlaylist(texto) {
  let u; try { u = new URL(String(texto || "").trim()); } catch (e) { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.hostname.replace(/^(www|m|music)\./, "");
  const id = u.searchParams.get("list");
  return (h === "youtube.com" && u.pathname === "/playlist" && id && /^[A-Za-z0-9_-]{10,64}$/.test(id)) ? id : null;
}

export const BASE = () => ({ cur: null, playing: false, manual: false, offset: 0, startedAt: 0, votos: [], modo: "siempre", updatedAt: 0 });
export function normEstado(e) {
  const b = BASE(), d = Object.assign(b, e || {});
  if (!Array.isArray(d.votos)) d.votos = [];
  d.modo = "siempre"; // la música es independiente del reloj (salas viejas que quedaron en "foco" se corrigen solas)
  if (typeof d.offset !== "number") d.offset = 0;
  if (typeof d.startedAt !== "number") d.startedAt = 0;
  d.playing = !!d.playing; d.manual = !!d.manual;
  if (d.cur && (typeof d.cur !== "object" || !VID.test(d.cur.vid || ""))) d.cur = null;
  return d;
}
// Segundo del tema en el que está la sala
export const posicion = (e, t) => !e || !e.cur ? 0 : e.playing ? e.offset + Math.max(0, t - e.startedAt) / 1000 : e.offset;
// ¿Tendría que estar sonando? Hay un tema y nadie la pausó a mano. No depende del reloj de la sala.
export const debeSonar = e => !!(e && e.cur && !e.manual);
// Votos para saltar: más de la mitad de los presentes
export const necesarios = n => Math.floor(Math.max(1, n) / 2) + 1;

// Íconos de línea de un solo color (toman el color del texto): se ven parejos en modo claro y oscuro, sin emojis a color
const svg = (d, lleno) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="${lleno ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BOCINA = '<path d="M11 5 6 9H3v6h3l5 4z"/>';
const ICO = {
  nota: svg('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  suena: svg(BOCINA + '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mudo: svg(BOCINA + '<path d="m16 9 5 6M21 9l-5 6"/>'),
  vol: svg(BOCINA + '<path d="M15.5 8.5a5 5 0 0 1 0 7"/>'),
  pausa: svg('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', true),
  play: svg('<path d="M7 4.5v15l13-7.5z"/>', true),
  saltar: svg('<path d="M5 5v14l10-7z"/><path d="M19 5v14"/>', true),
  lupa: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  basura: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  arriba: svg('<path d="M5 4h14M12 20V9M6 14l6-6 6 6"/>')
};

export function crearRadio({ el, store, toast, track = () => {}, ahora, uid, nick, modera, bloqueada, claveBusqueda = () => "" }) {
  let db = null, raiz = null, offs = [], est = BASE(), cola = [], reloj = null, presentes = 1;
  let yt = null, ytCargando = null, escuchando = false, ultimoVid = null, avanzando = false, timer = 0;
  const intentos = {};
  const VISIBLES = 3; let colaCompleta = false;
  let vol = (() => { const v = +store.get("cucu.radio.vol"); return v >= 0 && v <= 1 && store.get("cucu.radio.vol") !== null ? v : 0.6; })();

  // ---------- armado (una vez, para que el campo de texto no pierda el foco) ----------
  // Mini reproductor fijo abajo a la izquierda: cerrado es una píldora (tema + escuchar); abierto, el panel con la cola.
  // Solo audio: el video de YouTube queda fuera de pantalla para no distraer.
  el.innerHTML = `
    <div class="rbar">
      <button class="rtoggle" type="button" aria-expanded="false" aria-label="Abrir la radio" title="Radio de la sala (R)">${ICO.nota}</button>
      <span class="rmini muted"></span>
      <button class="rlisten" type="button"></button>
    </div>
    <div class="rbody hidden">
      <div class="rnow"><div class="rt"></div><div class="rs muted"></div><div class="rprog hidden" aria-hidden="true"><i></i></div></div>
      <div class="rctl">
        <button class="rico rpause" type="button"></button>
        <button class="rico rskip" type="button"></button>
        <button class="rico rvolbtn" type="button" aria-label="Volumen" title="Volumen" aria-expanded="false">${ICO.vol}</button>
        <input type="range" class="rvol hidden" min="0" max="1" step="0.05" aria-label="Volumen de la radio">
      </div>
      <form class="radd"><span class="rlupa" aria-hidden="true">${ICO.lupa}</span><input class="t" maxlength="300" placeholder="Nombre, artista o link (Enter)" autocomplete="off" enterkeyhint="search" aria-label="Pedir un tema por nombre, artista o link"></form>
      <ul class="rres hidden" aria-label="Resultados"></ul>
      <div class="rqhead hidden"><span class="rqn muted"></span><button class="rclear" type="button" title="Sacar todos los temas de la cola">${ICO.basura}<span>Vaciar</span></button></div>
      <ol class="rqueue"></ol>
    </div>
    <div class="rplayer" aria-hidden="true"><div></div></div>`;
  const q = s => el.querySelector(s);
  const titulo = q(".rnow .rt"), sub = q(".rnow .rs"), playerBox = q(".rplayer");
  const bListen = q(".rlisten"), bPause = q(".rpause"), bSkip = q(".rskip"), ulCola = q(".rqueue");
  const prog = q(".rprog"), qHead = q(".rqhead"), qN = q(".rqn"), bClear = q(".rclear");
  const inp = q(".radd input"), volEl = q(".rvol"), bVol = q(".rvolbtn"), ulRes = q(".rres"), bToggle = q(".rtoggle"), mini = q(".rmini"), cuerpo = q(".rbody");
  volEl.value = vol;
  // Aviso corto dentro de la píldora (en vez de un cartel flotante que tapa la pantalla)
  let avisoTxt = "", avisoHasta = 0, avisoT = 0;
  function aviso(txt) { avisoTxt = txt; avisoHasta = Date.now() + 3000; clearTimeout(avisoT); avisoT = setTimeout(render, 3100); render(); }
  function abrir(si) {
    el.classList.toggle("abierta", si); cuerpo.classList.toggle("hidden", !si);
    bToggle.setAttribute("aria-expanded", String(si)); bToggle.setAttribute("aria-label", si ? "Cerrar la radio" : "Abrir la radio");
    store.set("cucu.radio.abierta", si ? "1" : "0");
    render(); // también al cerrar: la píldora vuelve a mostrar el tema al instante
  }

  const refEstado = () => db.doc(`${raiz}/musica/estado`);
  const puedeManejar = () => !bloqueada() || modera();
  const yaVote = () => est.votos.includes(uid());

  // ---------- dibujo ----------
  function render() {
    const c = est.cur;
    // Una línea con el estado: ▶/⏸, el segundo en que va la sala y el tema (o el último aviso)
    // (con el panel abierto el tema ya se ve abajo, así que la barra solo muestra los avisos)
    mini.textContent = avisoHasta > Date.now() ? avisoTxt
      : el.classList.contains("abierta") ? "Radio"
      : c ? `${est.playing ? "▶" : "⏸"} ${mmss(posicion(est, ahora()))} · ${c.title || "Video de YouTube"}` : "Radio";
    bListen.innerHTML = escuchando ? ICO.suena : ICO.mudo;
    const lbl = escuchando ? "Dejar de escuchar" : "Escuchar la radio de la sala";
    bListen.title = lbl; bListen.setAttribute("aria-label", lbl);
    bListen.classList.toggle("on", escuchando);
    if (!el.classList.contains("abierta")) return; // cerrada: solo se mantiene la píldora
    titulo.textContent = c ? c.title || "Video de YouTube" : "No está sonando nada";
    const t = ahora();
    sub.textContent = !c ? (cola.length ? "Arrancando el próximo tema…" : "Agregá un tema para empezar")
      : (est.playing ? "▶ Sonando" : est.manual ? "⏸ Pausada por alguien de la sala" : "⏸ En pausa")
        + (c.nick ? ` · lo puso ${c.nick}` : "") + (c.dur ? ` · ${mmss(posicion(est, t))} / ${mmss(c.dur)}` : "");
    bPause.innerHTML = est.manual ? ICO.play : ICO.pausa;
    const lp = est.manual ? "Reanudar" : "Pausar"; bPause.title = lp; bPause.setAttribute("aria-label", lp);
    bPause.disabled = !c || !puedeManejar();
    const n = necesarios(presentes), directo = modera() || n <= 1;
    bSkip.disabled = !c || (!modera() && yaVote());
    bSkip.innerHTML = ICO.saltar + (directo ? "" : `<span class="rv">${est.votos.length}/${n}</span>`);
    const ls = directo ? "Saltar" : `Votar para saltar (${est.votos.length}/${n})`; bSkip.title = ls; bSkip.setAttribute("aria-label", ls);
    // Barra fina de avance del tema (solo cuando se conoce su duración)
    const pd = c && c.dur > 0 ? Math.min(100, posicion(est, t) / c.dur * 100) : null;
    prog.classList.toggle("hidden", pd === null); if (pd !== null) prog.firstElementChild.style.width = pd + "%";
    // Encabezado de la cola: cuántos temas hay y "Vaciar lista" (si se puede sacar al menos alguno)
    const puedeSacar = x => x.by === uid() || modera() || !bloqueada();
    qHead.classList.toggle("hidden", !cola.length);
    qN.textContent = cola.length === 1 ? "1 tema en cola" : `${cola.length} temas en cola`;
    qN.title = "Próximos temas";
    bClear.classList.toggle("hidden", !cola.some(puedeSacar));
    ulCola.innerHTML = "";
    if (!cola.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "Sumá música a la sala"; ulCola.appendChild(li); }
    // Solo los próximos 3; el resto se despliega a pedido (para que la cola no se coma el panel)
    const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
    const btn = (ico, titulo, fn, cls = "") => {
      const b = mk("button", "rx " + cls); b.innerHTML = ico; b.type = "button"; b.title = titulo; b.setAttribute("aria-label", titulo); b.onclick = fn; return b;
    };
    (colaCompleta ? cola : cola.slice(0, VISIBLES)).forEach((x, i) => {
      const li = mk("li", "rit"), cuerpoTema = mk("div", "rtx"), acc = mk("span", "ra");
      cuerpoTema.append(mk("div", "rtt", x.title || "Video de YouTube"), mk("div", "rnk", x.nick ? `lo puso ${x.nick}` : ""));
      li.title = (x.title || "") + (x.nick ? ` · lo puso ${x.nick}` : "");
      if (modera() && i > 0) acc.appendChild(btn(ICO.arriba, "Poner primero en la cola", () => subir(x), "rup"));
      if (puedeSacar(x)) acc.appendChild(btn(ICO.x, "Sacar de la cola", () => quitar(x), "rdel"));
      li.append(mk("span", "rn", String(i + 1)), cuerpoTema, acc);
      ulCola.appendChild(li);
    });
    if (cola.length > VISIBLES) {
      const li = document.createElement("li"), b = document.createElement("button");
      li.className = "mas"; b.type = "button"; b.className = "rmas";
      b.textContent = colaCompleta ? "Ver menos" : `Ver ${cola.length - VISIBLES} más`;
      b.onclick = () => { colaCompleta = !colaCompleta; render(); };
      li.appendChild(b); ulCola.appendChild(li);
    }
  }
  const mmss = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  // ---------- escrituras ----------
  // Pasa al siguiente tema de la cola, solo si lo que suena sigue siendo "desde" (así no se salta dos veces)
  async function avanzar(desde) {
    if (avanzando || !db) return; avanzando = true;
    const sig = cola[0] || null;
    try {
      await db.tx(async t => {
        const s = await t.get(refEstado()), e = normEstado(s.exists ? s.data() : null);
        if ((e.cur ? e.cur.id : null) !== desde) return;
        let nuevo = null;
        if (sig) {
          const r = db.doc(`${raiz}/cola/${sig.id}`), qs = await t.get(r);
          if (qs.exists) { const x = qs.data(); nuevo = { id: sig.id, vid: x.vid, title: x.title || "", by: x.by || "", nick: x.nick || "", dur: 0 }; t.delete(r); }
        }
        const n = Object.assign(e, { cur: nuevo, manual: false, votos: [], offset: 0, startedAt: ahora(), updatedAt: ahora() });
        n.playing = debeSonar(n, reloj);
        t.set(refEstado(), n);
      });
    } catch (e) { /* sin permiso (sala bloqueada) o conflicto: lo hace otro */ }
    finally { avanzando = false; }
  }
  // Cambia lo que sea (pausa a mano, modo) y recalcula si suena, guardando en qué segundo quedó
  async function cambiar(fn) {
    if (!db) return false;
    try {
      await db.tx(async t => {
        const s = await t.get(refEstado()), e = normEstado(s.exists ? s.data() : null), T = ahora();
        // Al frenar, se guarda el segundo que de verdad está sonando acá (el reproductor va un poco atrás del reloj de la sala
        // por la carga y el buffering). Si no, al reanudar la sala sigue desde un segundo adelantado y el reproductor da un salto.
        // Solo al frenar: si la música sigue sonando (por ejemplo al anotar la duración del tema), el reloj de la sala no se toca,
        // si no, los demás reproductores quedan adelantados y se corrigen hacia atrás ("va y vuelve").
        const pos0 = posicion(e, T), loc = e.playing ? posicionLocal() : null, antes = JSON.stringify([e.manual, e.modo, e.cur && e.cur.dur, e.playing]);
        if (fn(e) === false) return;
        const suena = debeSonar(e);
        if (antes === JSON.stringify([e.manual, e.modo, e.cur && e.cur.dur, suena])) return;
        const pos = !suena && loc !== null && Math.abs(loc - pos0) < 8 ? loc : pos0;
        Object.assign(e, { playing: suena, offset: pos, startedAt: T, updatedAt: T });
        t.set(refEstado(), e);
      });
      return true;
    } catch (e) { return false; }
  }
  // Las tareas automáticas se reintentan como mucho cada 3 s (si no hay permiso, no se insiste en loop)
  const intentar = (k, fn) => { const t = Date.now(); if (t - (intentos[k] || 0) < 3000) return; intentos[k] = t; fn(); };

  // Lo que cualquiera con permiso hace solo: pasar de tema al terminar, arrancar la cola, contar votos y seguir al reloj
  function ajustar() {
    if (!db) return;
    const T = ahora(), c = est.cur;
    if (c && c.dur > 0 && est.playing && posicion(est, T) >= c.dur + 1) return intentar("fin", () => avanzar(c.id));
    if (!c && cola.length) return intentar("cola", () => avanzar(null));
    if (c && est.votos.length >= necesarios(presentes)) return intentar("votos", () => avanzar(c.id));
    if (c && debeSonar(est, reloj) !== est.playing && puedeManejar()) intentar("reloj", () => cambiar(() => {}));
  }

  async function tituloDe(vid) {
    try {
      const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + vid));
      if (r.ok) { const j = await r.json(); if (j && typeof j.title === "string") return j.title.slice(0, 150); }
    } catch (e) {}
    return "Video de YouTube";
  }
  // Devuelve true si el tema quedó en la cola. Con "mantener", la lista de resultados sigue abierta (para sumar varios).
  async function agregarVid(vid, titulo, mantener) {
    if (!db) return false;
    if (cola.length >= MAX_COLA) { toast(`Ya hay ${MAX_COLA} temas esperando`); return false; }
    if (!mantener) { inp.value = ""; ocultarResultados(); }
    try {
      const title = titulo || await tituloDe(vid);
      await db.collection(`${raiz}/cola`).add({ vid, title, by: uid(), nick: String(nick() || "").slice(0, 30), at: ahora() });
      aviso("✓ +1 en la cola"); track("radio_tema");
      return true;
    } catch (e) { toast("No se pudo agregar el tema"); return false; }
  }
  const idNuevo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // Poner un tema primero (anfitrión y moderadores). Las reglas no dejan editar un tema, así que se reemplaza
  // en una sola transacción: se borra y se crea de nuevo con un lugar antes del primero, conservando título y nombre.
  async function subir(x) {
    if (!db || !cola.length || cola[0].id === x.id) return;
    const ruta = raiz, primero = cola[0].at;
    try {
      await db.tx(async t => {
        const viejo = db.doc(`${ruta}/cola/${x.id}`), s = await t.get(viejo);
        if (!s.exists) return;
        const d = s.data();
        t.delete(viejo);
        t.set(db.collection(`${ruta}/cola`).doc(idNuevo()), { vid: d.vid, title: d.title || "", by: uid(), nick: d.nick || "", at: primero - 1 });
      });
      aviso("⤒ Puesto primero");
    } catch (e) { toast("No se pudo mover el tema"); }
  }

  // ---------- pedir por nombre o artista (YouTube Data API; la clave va en firebase-config.js) ----------
  // Cada búsqueda cuesta 100 de las 10.000 unidades diarias gratis del proyecto, así que se guarda 24 h en el navegador.
  const decodificar = s => { const d = new DOMParser().parseFromString(String(s || ""), "text/html"); return (d.documentElement.textContent || "").slice(0, 150); };
  async function buscarVideos(texto) {
    const k = claveBusqueda();
    if (!k) throw new Error("sin-clave");
    const ck = "cucu.radio.q." + texto.toLowerCase().slice(0, 100);
    try { const c = JSON.parse(store.get(ck) || "null"); if (c && Array.isArray(c.r) && Date.now() - c.t < 864e5) return c.r; } catch (e) {}
    const url = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=5&q="
      + encodeURIComponent(texto) + "&key=" + encodeURIComponent(k);
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status === 403 ? "cupo" : "busqueda");
    const j = await r.json();
    const res = (j.items || []).filter(x => x.id && VID.test(x.id.videoId || ""))
      .map(x => ({ vid: x.id.videoId, title: decodificar(x.snippet && x.snippet.title), canal: decodificar(x.snippet && x.snippet.channelTitle).slice(0, 60) }));
    if (res.length) store.set(ck, JSON.stringify({ t: Date.now(), r: res }));
    return res;
  }
  function ocultarResultados() { ulRes.innerHTML = ""; ulRes.classList.add("hidden"); }
  function mostrarResultados(res, consulta) {
    ulRes.innerHTML = "";
    if (!res.length) { ocultarResultados(); return toast(`No encontré nada para “${consulta.slice(0, 40)}”`); }
    res.forEach(x => {
      const li = document.createElement("li"), b = document.createElement("button"), m = document.createElement("span"), t = document.createElement("span"), c = document.createElement("small");
      b.type = "button"; b.className = "rpick"; b.setAttribute("aria-label", "Agregar a la cola: " + x.title);
      m.className = "rm"; m.textContent = "＋"; t.textContent = x.title; c.textContent = x.canal || "";
      b.append(m, t, c);
      // El tilde confirma cuál agregaste y la lista queda abierta por si querés sumar otro
      b.onclick = async () => {
        if (b.classList.contains("ok")) return;
        b.classList.add("ok"); m.textContent = "✓";
        if (!(await agregarVid(x.vid, x.title, true))) { b.classList.remove("ok"); m.textContent = "＋"; }
      };
      li.appendChild(b); ulRes.appendChild(li);
    });
    ulRes.classList.remove("hidden");
  }
  // Playlist de YouTube: se leen sus videos (1 unidad de cupo por 50 temas) y se suman a la cola en orden, hasta llenarla
  async function agregarPlaylist(id) {
    if (!db) return;
    const k = claveBusqueda();
    if (!k) return toast("Para agregar playlists falta activar la clave de YouTube: por ahora pegá videos sueltos");
    const libres = MAX_COLA - cola.length;
    if (libres <= 0) return toast(`Ya hay ${MAX_COLA} temas esperando`);
    inp.value = ""; ocultarResultados(); aviso("Leyendo la playlist…");
    let items;
    try {
      const r = await fetch("https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId="
        + encodeURIComponent(id) + "&key=" + encodeURIComponent(k));
      if (!r.ok) throw new Error(r.status === 404 ? "no-existe" : r.status === 403 ? "cupo" : "api");
      const j = await r.json();
      items = (j.items || []).map(x => ({ vid: x.snippet && x.snippet.resourceId && x.snippet.resourceId.videoId, title: decodificar(x.snippet && x.snippet.title) }))
        .filter(x => VID.test(x.vid || "") && !/^(private|deleted) video$/i.test(x.title));
    } catch (e) {
      return toast(e.message === "no-existe" ? "No encontré esa playlist (o es privada)" : e.message === "cupo" ? "Se acabaron las búsquedas de hoy: pegá videos sueltos" : "No se pudo leer la playlist");
    }
    if (!items.length) return toast("Esa playlist está vacía o es privada");
    const tomar = items.slice(0, libres), ruta = raiz, base = ahora();
    let puestos = 0;
    for (let i = 0; i < tomar.length; i++) {
      if (!db || raiz !== ruta) break; // se salió de la sala mientras tanto
      try { await db.collection(`${ruta}/cola`).add({ vid: tomar[i].vid, title: tomar[i].title || "Video de YouTube", by: uid(), nick: String(nick() || "").slice(0, 30), at: base + i }); puestos++; }
      catch (e) { break; }
    }
    if (!puestos) return toast("No se pudo agregar la playlist");
    track("radio_playlist", { temas: puestos });
    if (puestos < items.length) toast(`Se agregaron ${puestos} temas: la cola admite hasta ${MAX_COLA}`);
    aviso(`✓ +${puestos} en la cola`);
  }

  // Como un bot de música: link de YouTube → se agrega directo; playlist → se agregan todos sus temas; link de Spotify o texto → se busca y se elige
  async function pedir(texto) {
    const pl = idDePlaylist(texto);
    if (pl) return agregarPlaylist(pl);
    const vid = idDeYoutube(texto);
    if (vid) return agregarVid(vid);
    if (/youtu/.test(texto) && /list=/.test(texto)) return toast("No pude leer esa lista: pegá el link de la playlist (youtube.com/playlist?list=…)");
    let consulta = texto;
    if (/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\//.test(texto)) return toast("Las playlists de Spotify no se pueden leer: pegá una de YouTube o pedí los temas por nombre");
    if (/^https:\/\/open\.spotify\.com\//.test(texto)) {
      try {
        const r = await fetch("https://open.spotify.com/oembed?url=" + encodeURIComponent(texto));
        const j = await r.json();
        if (!j || typeof j.title !== "string" || !j.title) throw new Error("spotify");
        consulta = j.title.slice(0, 100);
      } catch (e) { return toast("No pude leer ese link de Spotify: escribí el nombre del tema"); }
    } else if (/^https?:\/\//.test(texto)) return toast("Pegá un link de YouTube o escribí el nombre del tema");
    try { mostrarResultados(await buscarVideos(consulta), consulta); }
    catch (e) {
      toast(e.message === "sin-clave" ? "Pedir por nombre todavía no está activado: pegá el link del video de YouTube"
        : e.message === "cupo" ? "Se acabaron las búsquedas de hoy: pegá el link del video de YouTube" : "No se pudo buscar ahora");
    }
  }
  async function quitar(x) {
    try { await db.doc(`${raiz}/cola/${x.id}`).delete(); } catch (e) { toast("No podés sacar ese tema"); }
  }
  // Saca todos los temas de la cola (lo que está sonando sigue hasta que termine o se salte).
  // Con la sala bloqueada solo se pueden sacar los propios, y se avisa cuántos quedaron.
  async function vaciar() {
    if (!db || !cola.length) return;
    const ruta = raiz, lista = cola.slice();
    if (!window.confirm(`¿Vaciar la lista? Se sacan ${lista.length} ${lista.length === 1 ? "tema" : "temas"} de la cola. Lo que está sonando sigue.`)) return;
    let fallos = 0;
    await Promise.all(lista.map(x => db.doc(`${ruta}/cola/${x.id}`).delete().catch(() => { fallos++; })));
    track("radio_vaciar", { temas: lista.length - fallos });
    aviso(fallos ? `Se sacaron ${lista.length - fallos}; ${fallos} no se pudieron` : "✓ Lista vaciada");
  }
  async function saltar() {
    if (!est.cur) return;
    if (modera() || necesarios(presentes) <= 1) { await avanzar(est.cur.id); track("radio_saltar", { como: "directo" }); return; }
    try { await refEstado().update({ votos: db.arrayUnion(uid()), updatedAt: ahora() }); track("radio_saltar", { como: "voto" }); }
    catch (e) { toast("No se pudo votar"); }
  }

  // ---------- reproductor de YouTube ----------
  function cargarApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytCargando) return ytCargando;
    ytCargando = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { try { if (prev) prev(); } catch (e) {} res(); };
      const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => { ytCargando = null; rej(new Error("yt")); };
      document.head.appendChild(s);
    });
    return ytCargando;
  }
  async function escuchar() {
    escuchando = true; render();
    try { await cargarApi(); } catch (e) { escuchando = false; render(); return toast("No se pudo cargar YouTube"); }
    if (!escuchando) return;
    if (!yt) {
      const slot = document.createElement("div"); playerBox.firstElementChild.replaceWith(slot);
      yt = await new Promise(res => {
        const p = new window.YT.Player(slot, {
          width: "100%", height: "200",
          playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, fs: 0, iv_load_policy: 3 },
          events: { onReady: () => res(p), onStateChange: alCambiarPlayer, onError: alFallar }
        });
      });
    }
    ultimoVid = null; yt.setVolume(Math.round(vol * 100)); sincronizar(); track("radio_escuchar");
  }
  function dejar() {
    escuchando = false; ultimoVid = null;
    if (yt) { try { yt.destroy(); } catch (e) {} yt = null; playerBox.innerHTML = "<div></div>"; }
    render();
  }
  // Segundo real del reproductor de este navegador; null si no está escuchando o no está sonando el tema de la sala
  function posicionLocal() {
    try {
      const c = est.cur;
      if (!yt || !escuchando || !c || ultimoVid !== c.vid || typeof yt.getCurrentTime !== "function") return null;
      if (yt.getPlayerState() !== window.YT.PlayerState.PLAYING) return null;
      const s = yt.getCurrentTime();
      return s > 0 ? s : null;
    } catch (e) { return null; }
  }
  // Pone el reproductor en el tema y el segundo de la sala. Para que suene fluido (sin saltos hacia atrás y adelante):
  // solo se corrige un desfase grande (más de 4 s), solo con el reproductor ya andando y como mucho cada 10 s.
  // Un desfase de uno o dos segundos entre oyentes no se nota y no vale la pena cortar el audio.
  const TOLERANCIA = 4, ESPERA_AJUSTE = 10000;
  let ultimoAjuste = 0;
  const puedeAjustar = () => Date.now() - ultimoAjuste > ESPERA_AJUSTE;
  const ajustado = () => { ultimoAjuste = Date.now(); };
  function sincronizar() {
    if (!yt || !escuchando || typeof yt.getPlayerState !== "function") return;
    const YT = window.YT.PlayerState, c = est.cur;
    if (!c) { if (ultimoVid) { try { yt.stopVideo(); } catch (e) {} ultimoVid = null; } return; }
    const pos = posicion(est, ahora());
    if (ultimoVid !== c.vid) {
      ultimoVid = c.vid; ajustado();
      if (est.playing) yt.loadVideoById({ videoId: c.vid, startSeconds: pos }); else yt.cueVideoById({ videoId: c.vid, startSeconds: pos });
      return;
    }
    const st = yt.getPlayerState(), cur = yt.getCurrentTime() || 0;
    if (est.playing) {
      // Recién cargando o con buffering no se toca nada: si se pidiera otro salto, se recarga y vuelve a quedar atrás
      if (st === YT.PLAYING && Math.abs(cur - pos) > TOLERANCIA && puedeAjustar()) { ajustado(); yt.seekTo(pos + 0.5, true); }
      if (st !== YT.PLAYING && st !== YT.BUFFERING && st !== YT.ENDED && (st !== YT.UNSTARTED || puedeAjustar())) yt.playVideo();
    } else {
      if (st === YT.PLAYING || st === YT.BUFFERING) yt.pauseVideo();
      if (st === YT.PAUSED && Math.abs(cur - pos) > TOLERANCIA && puedeAjustar()) { ajustado(); yt.seekTo(pos, true); }
    }
  }
  function alCambiarPlayer(ev) {
    const YT = window.YT.PlayerState, c = est.cur;
    if (!c) return;
    // La duración la anota el primero que la conoce (sirve para pasar de tema aunque nadie esté escuchando)
    if (ev.data === YT.PLAYING && !c.dur) {
      const d = Math.round(yt.getDuration() || 0), id = c.id;
      if (d > 0) cambiar(e => { if (!e.cur || e.cur.id !== id || e.cur.dur) return false; e.cur.dur = d; });
    }
    if (ev.data === YT.ENDED) avanzar(c.id);
  }
  function alFallar() {
    const c = est.cur; if (!c) return;
    toast("Ese video no se puede reproducir acá: pasa al siguiente");
    avanzar(c.id);
  }

  // ---------- eventos de la interfaz ----------
  bListen.onclick = () => escuchando ? dejar() : escuchar();
  bToggle.onclick = () => abrir(!el.classList.contains("abierta"));
  bClear.onclick = vaciar;
  bVol.onclick = () => { const ver = volEl.classList.toggle("hidden") === false; bVol.setAttribute("aria-expanded", String(ver)); if (ver) volEl.focus(); };
  abrir(store.get("cucu.radio.abierta") === "1");
  bPause.onclick = async () => {
    const quiero = !est.manual;
    if (!(await cambiar(e => { if (!e.cur) return false; e.manual = quiero; }))) toast("Con el reloj bloqueado, solo el anfitrión y los moderadores pausan la radio");
  };
  bSkip.onclick = saltar;
  q(".radd").onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) pedir(v); };
  inp.addEventListener("keydown", e => { if (e.key === "Escape") ocultarResultados(); });
  volEl.oninput = () => { vol = +volEl.value; store.set("cucu.radio.vol", String(vol)); if (yt && yt.setVolume) yt.setVolume(Math.round(vol * 100)); };

  // ---------- conexión con la sala ----------
  function conectar(base, code) {
    desconectar();
    db = base; raiz = "rooms/" + code; est = BASE(); cola = [];
    el.classList.remove("hidden");
    offs.push(refEstado().onSnapshot(s => { est = normEstado(s.exists ? s.data() : null); render(); sincronizar(); ajustar(); }, () => {}));
    offs.push(db.collection(`${raiz}/cola`).orderBy("at", "asc").limit(MAX_COLA).onSnapshot(s => {
      cola = s.docs.map(x => Object.assign({ id: x.id }, x.data())).filter(x => VID.test(x.vid || ""));
      render(); ajustar();
    }, () => {}));
    timer = setInterval(() => { render(); sincronizar(); ajustar(); }, 2000);
    render();
  }
  function desconectar() {
    offs.forEach(f => { try { f(); } catch (e) {} }); offs = [];
    clearInterval(timer); timer = 0;
    if (escuchando || yt) dejar();
    db = null; raiz = null; est = BASE(); cola = [];
    ocultarResultados(); clearTimeout(avisoT); avisoHasta = 0;
    el.classList.add("hidden");
  }

  return {
    conectar, desconectar, render,
    // Atajo de teclado: abre o cierra el panel (solo si la radio está activa en esta sala)
    alternar() { if (!el.classList.contains("hidden")) abrir(!el.classList.contains("abierta")); },
    // La radio no depende del reloj de la sala; se deja para no tocar a quien la llama
    reloj() {},
    // Cuántas personas distintas hay en la sala (para contar votos)
    presentes(n) { presentes = Math.max(1, n || 1); if (db) { render(); ajustar(); } }
  };
}
