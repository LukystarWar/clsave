// Predefinições (T24, D15): quatro fixas e as do usuário (localStorage.predefinicoes). Aplicar muda a aba, a qualidade,
// o formato e as opções de "Depois de baixar".
import { t, getIdioma } from "./textos.js";

const $ = (id) => document.getElementById(id);
const FIXAS = {
  celular: { tipo: "video", altura: 720, container: "mp4" },
  tv: { tipo: "video", altura: 0, container: "mp4", legenda: true },
  musica: { tipo: "audio", audio: "mp3", qualidade: "0", volume: true },
  whatsapp: { tipo: "video", altura: 720, container: "mp4", mb: 16 },
};
const doUsuario = () => { try { return JSON.parse(localStorage.getItem("predefinicoes") || "[]"); } catch { return []; } };
const guardar = (l) => localStorage.setItem("predefinicoes", JSON.stringify(l));

export function montarPredefinicoes() {
  const sel = $("predef"), atual = sel.value;
  sel.innerHTML = `<option value="">${t("nenhuma")}</option>` +
    Object.keys(FIXAS).map((k) => `<option value="f:${k}">${t("p_" + k)}</option>`).join("") +
    doUsuario().map((p) => `<option value="u:${p.nome.replace(/"/g, "&quot;")}">★ ${p.nome.replace(/</g, "&lt;")}</option>`).join("");
  sel.value = [...sel.options].some((o) => o.value === atual) ? atual : "";
}

function escolherAltura(alvo) {
  const ops = [...$("altura").options].map((o) => Number(o.value)).filter((v) => v > 0 && v <= alvo);
  $("altura").value = alvo > 0 && ops.length ? String(Math.max(...ops)) : "0";
}

function aplicar(p) {
  document.querySelector(`.aba[data-tipo="${p.tipo}"]`).click();
  if (p.tipo === "video") {
    escolherAltura(p.altura || 0);
    if (p.container) $("container").value = p.container;
  } else {
    if (p.audio) $("audio").value = p.audio;
    if (p.qualidade) $("qualidade").value = p.qualidade;
    $("audio").dispatchEvent(new Event("change"));
  }
  $("pos-volume").checked = !!p.volume;
  $("pos-mb").value = String(p.mb || 0);
  $("embutir").checked = false;
  if (p.legenda && !$("bloco-legendas").hidden) {
    // Legenda no idioma da tela, se o vídeo a tem (de preferência a feita por pessoas).
    const l = getIdioma();
    const op = [...$("legendas").options].find((o) => o.value === "man:" + l) || [...$("legendas").options].find((o) => o.value === "auto:" + l);
    if (op) { $("legendas").value = op.value; $("legendas").dispatchEvent(new Event("change")); $("embutir").checked = true; }
  }
  $("pos-volume").dispatchEvent(new Event("change"));
}

function atual() {
  const tipo = document.querySelector(".aba.ativa").dataset.tipo;
  return {
    tipo, altura: Number($("altura").value || 0), container: $("container").value, audio: $("audio").value, qualidade: $("qualidade").value,
    volume: $("pos-volume").checked, mb: Number($("pos-mb").value || 0),
  };
}

export function iniciarPredefinicoes() {
  montarPredefinicoes();
  $("predef").addEventListener("change", () => {
    const v = $("predef").value;
    if (v.startsWith("f:")) aplicar(FIXAS[v.slice(2)]);
    else if (v.startsWith("u:")) { const p = doUsuario().find((x) => x.nome === v.slice(2)); if (p) aplicar(p); }
  });
  $("predef-salvar").addEventListener("click", () => {
    $("bloco-predef-nome").hidden = false;
    $("predef-nome").focus();
  });
  const confirmar = () => {
    const nome = $("predef-nome").value.trim();
    if (!nome) return;
    const lista = doUsuario().filter((p) => p.nome !== nome);
    lista.push({ nome, ...atual() });
    guardar(lista);
    $("predef-nome").value = ""; $("bloco-predef-nome").hidden = true;
    montarPredefinicoes();
    $("predef").value = "u:" + nome;
  };
  $("predef-ok").addEventListener("click", confirmar);
  $("predef-nome").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); confirmar(); } });
}
