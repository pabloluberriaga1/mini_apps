// Elige la pantalla según el link:
//
//   tempo-740b2.web.app/          → inicio (crear o entrar a una sala)
//   tempo-740b2.web.app/#ideas    → ideas y bugs
//   tempo-740b2.web.app/#ensayo   → la sala "ensayo"

import { limpiarId } from "./salas.js";
import { mostrarInicio } from "./inicio.js";
import { mostrarIdeas } from "./ideas.js";
import { abrirSala } from "./sala.js";

const ruta = limpiarId(location.hash.slice(1));
const mostrar = (...ids) => ids.forEach((id) => { document.getElementById(id).hidden = false; });

if (!ruta) {
  mostrar("v-inicio");
  mostrarInicio();
} else if (ruta === "ideas") {
  mostrar("v-ideas");
  document.getElementById("ir-ideas").setAttribute("aria-current", "page");
  mostrarIdeas();
} else {
  mostrar("v-sala", "pie-sala", "copiar");
  abrirSala(ruta);
}

// ---------- Modo claro / oscuro ----------
// Sin elegir nada sigue al sistema; el botón lo fija y queda guardado.

const botonTema = document.getElementById("tema");
const sistemaOscuro = matchMedia("(prefers-color-scheme: dark)");
const esOscuro = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : sistemaOscuro.matches;
};
function pintarBotonTema() {
  botonTema.setAttribute("aria-label", esOscuro() ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
}
botonTema.addEventListener("click", () => {
  const t = esOscuro() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("tempo:tema", t); } catch {}
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute("media");
    m.content = t === "dark" ? "#161A30" : "#E9ECF3";
  });
  pintarBotonTema();
});
sistemaOscuro.addEventListener("change", pintarBotonTema);
pintarBotonTema();

// Cada pantalla arranca limpia: cambiar de sala recarga la página.
window.addEventListener("hashchange", () => location.reload());
