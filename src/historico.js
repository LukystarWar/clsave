// Histórico (T25): aba da vista Fila, com busca sem diferenciar acento nem maiúscula (feita no Rust).
import { t } from "./textos.js";

const $ = (id) => document.getElementById(id);
let invoke, atraso;

const dia = (ms) => new Date(ms).toLocaleString(undefined, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function atualizarHistorico() {
  const itens = await invoke("historico_listar", { busca: $("hist-busca").value, limite: 200 });
  const alvo = $("lista-hist");
  alvo.innerHTML = "";
  $("hist-vazio").hidden = itens.length > 0;
  for (const it of itens) {
    const el = document.createElement("article");
    el.className = "hist";
    el.dataset.id = it.id;
    const titulo = document.createElement("div"); titulo.className = "hist-titulo"; titulo.textContent = it.titulo || it.origem; titulo.title = it.titulo;
    const sub = document.createElement("div"); sub.className = "hist-sub"; sub.textContent = `${dia(it.quando)} · ${it.origem}`;
    const botoes = document.createElement("div"); botoes.className = "hist-botoes";
    const de_novo = document.createElement("button"); de_novo.type = "button"; de_novo.className = "link hist-de-novo"; de_novo.textContent = t("baixar_de_novo");
    de_novo.onclick = () => invoke("baixar_de_novo", { id: it.id });
    const pasta = document.createElement("button"); pasta.type = "button"; pasta.className = "link hist-pasta"; pasta.textContent = t("mostrar_pasta");
    pasta.onclick = () => invoke("mostrar_na_pasta", { caminho: it.arquivos[0] || "" });
    pasta.hidden = !it.arquivos.length;
    const tirar = document.createElement("button"); tirar.type = "button"; tirar.className = "link hist-tirar"; tirar.textContent = "✕"; tirar.title = t("remover_t");
    tirar.onclick = async () => { await invoke("historico_remover", { id: it.id }); atualizarHistorico(); };
    botoes.append(de_novo, pasta, tirar);
    el.append(titulo, sub, botoes);
    alvo.appendChild(el);
  }
}

export function mostrarAba(qual) {
  const hist = qual === "historico";
  $("painel-fila").hidden = hist;
  $("painel-historico").hidden = !hist;
  $("aba-fila").classList.toggle("ativa", !hist);
  $("aba-historico").classList.toggle("ativa", hist);
  if (hist) atualizarHistorico();
}

export const historicoAberto = () => !$("painel-historico").hidden;

export function iniciarHistorico(invocar) {
  invoke = invocar;
  $("aba-fila").addEventListener("click", () => mostrarAba("fila"));
  $("aba-historico").addEventListener("click", () => mostrarAba("historico"));
  $("hist-busca").addEventListener("input", () => { clearTimeout(atraso); atraso = setTimeout(atualizarHistorico, 120); });
  $("hist-limpar").addEventListener("click", async () => { await invoke("historico_limpar"); atualizarHistorico(); });
}
