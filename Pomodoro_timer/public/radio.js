// Radio de la sala (experimento 🧪): música de YouTube que suena sincronizada para todos.
// - La cola está en rooms/{code}/cola: cualquiera de la sala agrega temas pegando un link.
// - Lo que suena está en rooms/{code}/musica/estado: { cur, playing, manual, offset, startedAt, votos, modo }.
//   Cada navegador calcula en qué segundo tiene que estar con la hora del servidor (ahora()).
// - Saltar es por votos: con más de la mitad de los presentes pasa al siguiente. El anfitrión,
//   los moderadores y el creador saltan directo. Con el reloj bloqueado, las reglas solo dejan
//   avanzar, pausar y cambiar el modo a ellos (los demás votan y agregan).
// - Modo "foco": suena con el reloj corriendo en Estudio y se pausa en las pausas. Modo "siempre": no sigue al reloj.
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

export const BASE = () => ({ cur: null, playing: false, manual: false, offset: 0, startedAt: 0, votos: [], modo: "foco", updatedAt: 0 });
export function normEstado(e) {
  const b = BASE(), d = Object.assign(b, e || {});
  if (!Array.isArray(d.votos)) d.votos = [];
  if (d.modo !== "siempre") d.modo = "foco";
  if (typeof d.offset !== "number") d.offset = 0;
  if (typeof d.startedAt !== "number") d.startedAt = 0;
  d.playing = !!d.playing; d.manual = !!d.manual;
  if (d.cur && (typeof d.cur !== "object" || !VID.test(d.cur.vid || ""))) d.cur = null;
  return d;
}
// Segundo del tema en el que está la sala
export const posicion = (e, t) => !e || !e.cur ? 0 : e.playing ? e.offset + Math.max(0, t - e.startedAt) / 1000 : e.offset;
// ¿Tendría que estar sonando? (según el modo, el reloj de la sala y la pausa a mano)
export const debeSonar = (e, reloj) => !!(e && e.cur && !e.manual && (e.modo === "siempre" || (reloj && reloj.phase === "focus" && reloj.running)));
// Votos para saltar: más de la mitad de los presentes
export const necesarios = n => Math.floor(Math.max(1, n) / 2) + 1;

export function crearRadio({ el, store, toast, track = () => {}, ahora, uid, nick, modera, bloqueada }) {
  let db = null, raiz = null, offs = [], est = BASE(), cola = [], reloj = null, presentes = 1;
  let yt = null, ytCargando = null, escuchando = false, ultimoVid = null, avanzando = false, timer = 0;
  const intentos = {};
  let vol = (() => { const v = +store.get("cucu.radio.vol"); return v >= 0 && v <= 1 && store.get("cucu.radio.vol") !== null ? v : 0.6; })();

  // ---------- armado (una vez, para que el campo de texto no pierda el foco) ----------
  el.innerHTML = `
    <div class="rhead"><h3>🎵 Radio de la sala <span class="exp">🧪 experimento</span></h3></div>
    <div class="rnow"><div class="rt"></div><div class="rs muted"></div></div>
    <div class="rplayer hidden"><div></div></div>
    <div class="rctl">
      <button class="btn small rlisten" type="button"></button>
      <button class="btn small ghost rpause" type="button"></button>
      <button class="btn small ghost rskip" type="button"></button>
    </div>
    <label class="f rvolw">Volumen <input type="range" class="rvol" min="0" max="1" step="0.05"></label>
    <form class="radd"><input class="t" maxlength="300" placeholder="Pegá un link de YouTube" autocomplete="off" aria-label="Link de YouTube"><button class="btn small" type="submit">Agregar</button></form>
    <h4 class="rqh">Cola</h4>
    <ol class="rqueue"></ol>
    <label class="toggle"><span>Solo mientras estudian<small>Suena con el reloj corriendo en Estudio y se pausa en las pausas.</small></span><input type="checkbox" class="sw rmodo"></label>
    <p class="muted rnote">Cada uno elige si escucha. La sincronización la maneja la sala: si alguien pausa o salta, cambia para todos.</p>`;
  const q = s => el.querySelector(s);
  const titulo = q(".rnow .rt"), sub = q(".rnow .rs"), playerBox = q(".rplayer");
  const bListen = q(".rlisten"), bPause = q(".rpause"), bSkip = q(".rskip"), ulCola = q(".rqueue"), sModo = q(".rmodo");
  const inp = q(".radd input"), volEl = q(".rvol");
  volEl.value = vol;

  const refEstado = () => db.doc(`${raiz}/musica/estado`);
  const puedeManejar = () => !bloqueada() || modera();
  const yaVote = () => est.votos.includes(uid());

  // ---------- dibujo ----------
  function render() {
    const c = est.cur;
    titulo.textContent = c ? c.title || "Video de YouTube" : "No está sonando nada";
    const t = ahora();
    sub.textContent = !c ? (cola.length ? "Arrancando el próximo tema…" : "Agregá un tema para empezar")
      : (est.playing ? "▶ Sonando" : est.manual ? "⏸ Pausada por alguien de la sala" : est.modo === "foco" ? "⏸ Vuelve cuando arranque el Estudio" : "⏸ En pausa")
        + (c.nick ? ` · lo puso ${c.nick}` : "") + (c.dur ? ` · ${mmss(posicion(est, t))} / ${mmss(c.dur)}` : "");
    bListen.textContent = escuchando ? "🔇 Dejar de escuchar" : "🔊 Escuchar";
    bListen.classList.toggle("ghost", escuchando);
    bPause.textContent = est.manual ? "▶ Reanudar" : "⏸ Pausar";
    bPause.disabled = !c || !puedeManejar();
    const n = necesarios(presentes);
    bSkip.disabled = !c || (!modera() && yaVote());
    bSkip.textContent = modera() || n <= 1 ? "⏭ Saltar" : `⏭ Votar para saltar (${est.votos.length}/${n})`;
    sModo.checked = est.modo === "foco"; sModo.disabled = !puedeManejar();
    playerBox.classList.toggle("hidden", !escuchando);
    ulCola.innerHTML = "";
    if (!cola.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "La cola está vacía."; ulCola.appendChild(li); }
    cola.forEach(x => {
      const li = document.createElement("li"), tx = document.createElement("span"), de = document.createElement("small");
      tx.textContent = x.title || "Video de YouTube"; de.textContent = x.nick ? ` · ${x.nick}` : "";
      li.append(tx, de);
      if (x.by === uid() || modera() || !bloqueada()) {
        const del = document.createElement("button"); del.type = "button"; del.className = "linkbtn"; del.textContent = "✕";
        del.setAttribute("aria-label", "Sacar de la cola"); del.onclick = () => quitar(x);
        li.appendChild(del);
      }
      ulCola.appendChild(li);
    });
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
        const pos = posicion(e, T), antes = JSON.stringify([e.manual, e.modo, e.cur && e.cur.dur, e.playing]);
        if (fn(e) === false) return;
        const suena = debeSonar(e, reloj);
        if (antes === JSON.stringify([e.manual, e.modo, e.cur && e.cur.dur, suena])) return;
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
  async function agregar(texto) {
    const vid = idDeYoutube(texto);
    if (!vid) return toast(/list=/.test(texto) ? "Por ahora van videos sueltos, no listas enteras" : "Pegá el link de un video de YouTube");
    if (cola.length >= MAX_COLA) return toast(`La cola está llena (${MAX_COLA} temas)`);
    inp.value = "";
    try {
      const title = await tituloDe(vid);
      await db.collection(`${raiz}/cola`).add({ vid, title, by: uid(), nick: String(nick() || "").slice(0, 30), at: ahora() });
      toast("🎵 Tema agregado a la cola"); track("radio_tema");
    } catch (e) { toast("No se pudo agregar el tema"); }
  }
  async function quitar(x) {
    try { await db.doc(`${raiz}/cola/${x.id}`).delete(); } catch (e) { toast("No podés sacar ese tema"); }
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
  // Pone el reproductor en el tema y el segundo de la sala (corrige si se corrió más de 2,5 s)
  function sincronizar() {
    if (!yt || !escuchando || typeof yt.getPlayerState !== "function") return;
    const YT = window.YT.PlayerState, c = est.cur;
    if (!c) { if (ultimoVid) { try { yt.stopVideo(); } catch (e) {} ultimoVid = null; } return; }
    const pos = posicion(est, ahora());
    if (ultimoVid !== c.vid) {
      ultimoVid = c.vid;
      if (est.playing) yt.loadVideoById({ videoId: c.vid, startSeconds: pos }); else yt.cueVideoById({ videoId: c.vid, startSeconds: pos });
      return;
    }
    const st = yt.getPlayerState(), cur = yt.getCurrentTime() || 0;
    if (est.playing) {
      if (st !== YT.BUFFERING && Math.abs(cur - pos) > 2.5) yt.seekTo(pos, true);
      if (st !== YT.PLAYING && st !== YT.BUFFERING && st !== YT.ENDED) yt.playVideo();
    } else {
      if (st === YT.PLAYING || st === YT.BUFFERING) yt.pauseVideo();
      if (Math.abs(cur - pos) > 2.5) yt.seekTo(pos, true);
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
  bPause.onclick = async () => {
    const quiero = !est.manual;
    if (!(await cambiar(e => { if (!e.cur) return false; e.manual = quiero; }))) toast("Con el reloj bloqueado, solo el anfitrión y los moderadores pausan la radio");
  };
  bSkip.onclick = saltar;
  sModo.onchange = async () => {
    const m = sModo.checked ? "foco" : "siempre";
    if (!(await cambiar(e => { e.modo = m; }))) { sModo.checked = est.modo === "foco"; toast("No tenés permiso para cambiar eso"); }
  };
  q(".radd").onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) agregar(v); };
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
    el.classList.add("hidden");
  }

  return {
    conectar, desconectar, render,
    // El reloj de la sala cambió (fase, corriendo o parado)
    reloj(d) { reloj = d ? { phase: d.phase, running: !!d.running } : null; if (db) ajustar(); },
    // Cuántas personas distintas hay en la sala (para contar votos)
    presentes(n) { presentes = Math.max(1, n || 1); if (db) { render(); ajustar(); } }
  };
}
