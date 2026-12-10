// Vista "✂ Ferramentas" (0.4.0): cortar, comprimir, foto do quadro, converter, vertical 9:16, volume igual, modo estudo e álbum.
// A origem é um link ou um arquivo do computador (campo, "Escolher arquivo" ou arrastar para a janela).
import { t, erro, getIdioma } from "./textos.js";
import { lerTempo } from "./opcoes.js";

const $ = (id) => document.getElementById(id);
let invoke, pastaAtual, aoAbrir, aoEnfileirar;
let atual = ""; // ferramenta escolhida
let infoArquivo = null; // { caminho, nome, duracao } do arquivo local lido

const SO_LINK = ["estudo", "album"];
const CAMPOS = { comprimir: "f-comprimir", quadro: "f-quadro", converter: "f-converter", cortar: "f-cortar", estudo: "f-estudo" };
const fmt = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
const eCaminho = (v) => /^[a-zA-Z]:[\\/]/.test(v) || v.startsWith("\\\\");
const nomeDe = (c) => c.split(/[\\/]/).pop();

function escolher(f) {
  atual = f;
  document.querySelectorAll(".ferr").forEach((b) => b.classList.toggle("ativa", b.dataset.f === f));
  $("ferr-corpo").hidden = false;
  for (const [k, id] of Object.entries(CAMPOS)) $(id).hidden = k !== f;
  if (f === "estudo" && !$("ferr-idioma").value) $("ferr-idioma").value = getIdioma();
  $("ferr-status").textContent = SO_LINK.includes(f) ? t("so_link_aviso") : "";
}

async function lerArquivo(caminho) {
  infoArquivo = null;
  $("ferr-info").textContent = t("ler_arquivo");
  try {
    const i = await invoke("info_arquivo", { caminho });
    infoArquivo = { caminho, nome: nomeDe(caminho), duracao: i.duracao };
    $("ferr-info").textContent = [infoArquivo.nome, fmt(i.duracao), i.tem_video ? `${i.largura}x${i.altura}` : ""].filter(Boolean).join(" · ");
  } catch (e) { $("ferr-info").textContent = erro(e); }
}

// Chamada pelo arrastar da janela, por "Escolher arquivo" e pelos testes (window.clsave.soltarArquivos).
export async function soltarArquivos(caminhos) {
  if (!caminhos?.length) return;
  aoAbrir();
  $("ferr-corpo").hidden = false;
  $("ferr-origem").value = caminhos[0];
  await lerArquivo(caminhos[0]);
}

function pedido() {
  const origem = $("ferr-origem").value.trim();
  if (!origem) return null;
  const local = eCaminho(origem);
  const base = { origem, pasta: pastaAtual(), navegador: "nenhum", tipo: "video", titulo: local ? nomeDe(origem).replace(/\.[^.]+$/, "") : "" };
  switch (atual) {
    case "comprimir": return { ...base, ferramenta: "comprimir", mb: Number($("ferr-mb").value) };
    case "quadro": return { ...base, ferramenta: "quadro", quadro_em: $("ferr-quadro").value.trim() };
    case "converter": return { ...base, ferramenta: "converter", formato: $("ferr-formato").value };
    case "vertical": case "volume": return { ...base, ferramenta: atual };
    case "estudo": return { ...base, ferramenta: "estudo", legendas: { idioma: $("ferr-idioma").value.trim() || getIdioma(), auto: true, embutir: false } };
    case "album": return { ...base, tipo: "audio", audio: "mp3", album: true };
    case "cortar": {
      const trecho = { inicio: $("ferr-ini").value.trim(), fim: $("ferr-fim").value.trim() };
      // Arquivo local: o ffmpeg corta; link: o próprio download corta (mesmo que "Mais opções").
      return local ? { ...base, ferramenta: "cortar", trecho } : { ...base, trecho };
    }
  }
  return null;
}

// Devolve o texto do problema ("" se pode adicionar).
function problema(p) {
  if (!atual) return "";
  if (!p) return t("origem_ph");
  const local = eCaminho(p.origem);
  if (SO_LINK.includes(atual) && local) return t("so_link_aviso");
  if (atual === "quadro" && lerTempo($("ferr-quadro").value) === null) return t("instante_ruim");
  if (atual === "cortar") {
    const ini = $("ferr-ini").value.trim() ? lerTempo($("ferr-ini").value) : 0, fim = $("ferr-fim").value.trim() ? lerTempo($("ferr-fim").value) : null;
    if (ini === null || ($("ferr-fim").value.trim() && fim === null)) return t("form_trecho");
    if (fim !== null && fim <= ini) return t("ordem_trecho");
    if (!$("ferr-ini").value.trim() && !$("ferr-fim").value.trim()) return t("form_trecho");
  }
  return "";
}

export function iniciarFerramentas({ invocar, pasta, abrir, enfileirado }) {
  invoke = invocar; pastaAtual = pasta; aoAbrir = abrir; aoEnfileirar = enfileirado;
  document.querySelectorAll(".ferr").forEach((b) => b.addEventListener("click", () => escolher(b.dataset.f)));
  $("ferr-origem").addEventListener("change", () => {
    const v = $("ferr-origem").value.trim();
    infoArquivo = null; $("ferr-info").textContent = "";
    if (eCaminho(v)) lerArquivo(v);
  });
  $("ferr-escolher").addEventListener("click", async () => {
    const c = await window.__TAURI__.dialog.open({ multiple: false });
    if (c) soltarArquivos([c]);
  });
  $("ferr-add").addEventListener("click", async () => {
    const p = pedido();
    const motivo = problema(p);
    if (motivo) { $("ferr-status").textContent = motivo; return; }
    $("ferr-add").disabled = true;
    try { await invoke("enfileirar", { pedidos: [p] }); $("ferr-status").textContent = t("adicionado"); aoEnfileirar(); }
    catch (e) { $("ferr-status").textContent = erro(e); }
    $("ferr-add").disabled = false;
  });
  // Arrastar um arquivo do Windows para a janela.
  try {
    window.__TAURI__.webview.getCurrentWebview().onDragDropEvent((e) => { if (e.payload.type === "drop") soltarArquivos(e.payload.paths); });
  } catch { /* sem arrastar: ainda há o campo e o botão */ }
}
