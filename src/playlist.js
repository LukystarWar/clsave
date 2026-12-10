// Playlist e canal (T14 a T16): lista de itens para marcar, "Últimos N" e "Só novos".
import { t } from "./textos.js";

const $ = (id) => document.getElementById(id);
let lista = null; // { titulo, itens: [...], eh_canal }
let aoMudar = () => {};

export const ativa = () => lista !== null;
export const tituloLista = () => lista?.titulo || "";
export const soNovos = () => $("so-novos").checked;

const marcas = () => [...$("lista-itens").querySelectorAll("input")];
export function selecionados() {
  if (!lista) return [];
  return marcas().filter((c) => c.checked).map((c) => lista.itens[Number(c.value)]);
}

// Marca os N primeiros da lista (N vazio = todos); com "Só novos" desmarca o que já foi baixado.
function aplicarSelecao() {
  const n = parseInt($("pl-ultimos").value, 10);
  marcas().forEach((c, i) => {
    const item = lista.itens[i];
    c.checked = (!(n > 0) || i < n) && !(soNovos() && item.ja_baixado);
  });
  aoMudar();
}

export function montarPlaylist(info, quandoMudar) {
  lista = info;
  aoMudar = quandoMudar;
  $("so-novos").checked = false;
  $("pl-ultimos").value = info.eh_canal ? "10" : "";
  const alvo = $("lista-itens");
  alvo.innerHTML = "";
  info.itens.forEach((it, i) => {
    const l = document.createElement("label");
    l.className = "marca";
    const cx = document.createElement("input"); cx.type = "checkbox"; cx.value = String(i);
    cx.addEventListener("change", () => aoMudar());
    const n = document.createElement("span"); n.className = "it-n"; n.textContent = String(it.indice).padStart(3, "0");
    const nome = document.createElement("span"); nome.className = "it-titulo"; nome.textContent = it.titulo; nome.title = it.titulo;
    const ext = document.createElement("i"); ext.dataset.jaBaixado = it.ja_baixado ? "1" : "";
    ext.textContent = it.ja_baixado ? `(${t("ja_baixado")})` : it.duracao;
    l.append(cx, n, nome, ext);
    alvo.appendChild(l);
  });
  $("bloco-playlist").hidden = false;
  aplicarSelecao();
}

export function limparPlaylist() {
  lista = null;
  $("bloco-playlist").hidden = true;
  $("lista-itens").innerHTML = "";
}

// Troca de idioma: refaz só o texto "(já baixado)".
export function redesenharPlaylist() {
  if (!lista) return;
  $("lista-itens").querySelectorAll("i").forEach((i) => { if (i.dataset.jaBaixado) i.textContent = `(${t("ja_baixado")})`; });
}

export function iniciarPlaylist() {
  $("pl-todos").addEventListener("click", () => { marcas().forEach((c) => (c.checked = true)); aoMudar(); });
  $("pl-nenhum").addEventListener("click", () => { marcas().forEach((c) => (c.checked = false)); aoMudar(); });
  $("pl-ultimos").addEventListener("input", () => { if (lista) aplicarSelecao(); });
  $("so-novos").addEventListener("change", () => { if (lista) aplicarSelecao(); });
}
