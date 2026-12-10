import { t, erro, getIdioma, setIdioma, TXT } from "./textos.js";
import { iniciarFila, redesenhar, temJobs, emAndamento } from "./fila.js";
import { montarOpcoes, limparOpcoes, aplicarTipo, aplicarModo, definirValidador, lerAgendamento, lerPos, lerLegendas, lerTrecho, lerCapitulos, sincronizar, iniciarOpcoes, textoBotao } from "./opcoes.js";
import { iniciarPredefinicoes, montarPredefinicoes } from "./predefinicoes.js";
import { iniciarHistorico, atualizarHistorico, historicoAberto } from "./historico.js";
import { iniciarFerramentas, soltarArquivos } from "./ferramentas.js";
import { montarPlaylist, limparPlaylist, redesenharPlaylist, selecionados, tituloLista, soNovos, ativa as playlistAtiva, iniciarPlaylist } from "./playlist.js";

// Os testes de interface podem definir window.__clsaveInvoke para espiar ou trocar as chamadas ao Rust.
const invoke = (...a) => (window.__clsaveInvoke || window.__TAURI__.core.invoke)(...a);
const { listen } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);

let tokenAnalise = 0;
let tipo = "video", alturasAtuais = [], versaoMotor = "", links = [], vista = "inicio", depsOk = false, buscando = false;
let depsEstado = { preparando: false, erro: null, item: "", pct: 0, pronto: false };

function aplicarIdioma(l) {
  setIdioma(l);
  document.documentElement.lang = { pt: "pt-BR", en: "en", es: "es" }[l];
  document.querySelectorAll("[data-i18n]").forEach((e) => (e.textContent = t(e.dataset.i18n)));
  document.querySelectorAll("[data-i18n-ph]").forEach((e) => (e.placeholder = t(e.dataset.i18nPh)));
  document.querySelectorAll("[data-i18n-title]").forEach((e) => { e.title = t(e.dataset.i18nTitle); });
  $("idioma").value = l;
  montarAlturas();
  textoBotao();
  mostrarVersao();
  mostrarAviso();
  mostrarNav();
  redesenhar();
  redesenharPlaylist();
  montarPredefinicoes();
  textoBaixar();
  if (links.length > 1) $("titulo").textContent = `${links.length} ${t("links")}`;
  $("buscar").textContent = t(buscando ? "buscando" : "buscar");
}
// "Baixar" vira "Baixar N itens" numa playlist; o botão desliga se nada está marcado.
function textoBaixar() {
  const n = playlistAtiva() ? selecionados().length : -1;
  $("baixar").textContent = n < 0 ? t("baixar") : n === 1 ? t("baixar_1") : t("baixar_n").replace("{n}", String(n));
}
function mudouSelecao() { textoBaixar(); sincronizar(); }
definirValidador(() => (playlistAtiva() && selecionados().length === 0 ? t("marque_item") : ""));
function montarAlturas() {
  const atual = $("altura").value;
  $("altura").innerHTML = `<option value="0">${t("melhor")}</option>` + alturasAtuais.map((h) => `<option value="${h}">${h}p</option>`).join("");
  if (atual) $("altura").value = atual;
}
function mostrarVersao() { $("versao").textContent = "yt-dlp " + (versaoMotor || t("sem_versao")); }

// Aviso do preparo (Fase 0): mostra o item e a porcentagem; se falhar, o erro traduzido e "Tentar de novo".
function mostrarAviso() {
  const e = depsEstado;
  const mostrar = !e.pronto && (e.preparando || e.erro);
  $("aviso").hidden = !mostrar;
  if (!mostrar) return;
  if (e.erro) { $("aviso-txt").textContent = erro(e.erro); $("tentar").hidden = false; }
  else { $("aviso-txt").textContent = `${t("preparando")}: ${e.item} ${Math.floor(e.pct)}%`; $("tentar").hidden = true; }
}
function aplicarDeps(e) {
  depsEstado = e; depsOk = e.ytdlp_ok;
  if (e.ytdlp) versaoMotor = e.ytdlp;
  $("buscar").disabled = buscando || !depsOk;
  mostrarVersao(); mostrarAviso();
}
async function atualizarDeps() { aplicarDeps(await invoke("deps_estado")); }
listen("deps", ({ payload: p }) => {
  if (p.estado === "baixando" || p.estado === "conferindo") {
    depsEstado = { ...depsEstado, preparando: true, erro: null, item: p.item, pct: p.pct };
    mostrarAviso();
  } else atualizarDeps();
});
$("tentar").addEventListener("click", async () => { depsEstado = { ...depsEstado, erro: null, preparando: true }; mostrarAviso(); await invoke("deps_preparar"); });

let pasta = localStorage.getItem("pasta") || "";
$("navegador").value = localStorage.getItem("navegador") || "nenhum";
$("navegador").addEventListener("change", () => localStorage.setItem("navegador", $("navegador").value));
async function mostrarPasta() { if (!pasta) pasta = await invoke("pasta_padrao"); $("pasta").textContent = "‪" + pasta; }
mostrarPasta();
$("pasta").addEventListener("click", async () => {
  const p = await window.__TAURI__.dialog.open({ directory: true, defaultPath: pasta || undefined });
  if (p) { pasta = p; localStorage.setItem("pasta", p); mostrarPasta(); }
});

document.querySelectorAll(".aba").forEach((b) =>
  b.addEventListener("click", () => {
    tipo = b.dataset.tipo;
    document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativa", x === b));
    $("grade-video").hidden = tipo !== "video";
    $("grade-audio").hidden = tipo !== "audio";
    aplicarTipo(tipo);
  })
);
$("audio").addEventListener("change", () => { $("rot-qualidade").hidden = ["wav", "flac"].includes($("audio").value); });

// ---- Links: um (analisa) ou vários (vão direto para a fila, D10) ----
const extrairLinks = (txt) => [...new Set(txt.match(/https?:\/\/\S+/g) || [])];
const ALTURAS_VARIOS = [1080, 720, 480, 360];

function mostrarVarios(lista) {
  links = lista;
  $("ficha").hidden = false; $("opcoes").hidden = false;
  $("thumb").hidden = true;
  $("titulo").textContent = `${lista.length} ${t("links")}`; $("canal").textContent = "";
  const ul = $("lista-links"); ul.hidden = false; ul.innerHTML = "";
  for (const l of lista) { const li = document.createElement("li"); li.textContent = l; ul.appendChild(li); }
  alturasAtuais = ALTURAS_VARIOS; $("altura").value = ""; montarAlturas();
  limparPlaylist(); textoBaixar();
  $("mais").hidden = false; $("mais-opcoes").hidden = true; textoBotao();
  limparOpcoes(); aplicarModo("varios");
  $("status").textContent = "";
}

$("url").addEventListener("paste", (e) => {
  const lista = extrairLinks(e.clipboardData?.getData("text") || "");
  if (lista.length < 2) return;
  e.preventDefault();
  $("url").value = lista[0];
  mostrarVarios(lista);
});
$("url").addEventListener("input", () => {
  if (links.length > 1) { links = []; $("ficha").hidden = true; }
  if (playlistAtiva()) { limparPlaylist(); textoBaixar(); $("ficha").hidden = true; links = []; }
  // Editar o campo invalida a análise em andamento e a ficha antiga (o Baixar usava o link anterior).
  tokenAnalise++;
  if (buscando) { buscando = false; $("buscar").disabled = !depsOk; $("buscar").textContent = t("buscar"); }
  if (!$("ficha").hidden && links.length <= 1) { $("ficha").hidden = true; links = []; }
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const digitados = extrairLinks($("url").value);
  if (digitados.length > 1) return mostrarVarios(digitados);
  links = [$("url").value.trim()];
  const meu = ++tokenAnalise;
  buscando = true; $("buscar").disabled = true; $("buscar").textContent = t("buscando");
  $("ficha").hidden = false; $("opcoes").hidden = true; $("lista-links").hidden = true; $("thumb").hidden = false;
  $("titulo").textContent = t("lendo"); $("canal").textContent = "";
  $("thumb").removeAttribute("src"); $("status").textContent = "";
  $("mais-opcoes").hidden = true; textoBotao();
  limparPlaylist(); textoBaixar(); aplicarModo("unico");
  try {
    const i = await invoke("analisar", { url: links[0], navegador: $("navegador").value });
    if (meu !== tokenAnalise) return; // o campo mudou durante a análise: a resposta é de outro link
    if (i.tipo === "playlist") {
      $("thumb").hidden = true; $("titulo").textContent = i.titulo;
      $("canal").textContent = [i.canal, `${i.itens.length} ${t("itens")}`].filter(Boolean).join(" · ");
      alturasAtuais = ALTURAS_VARIOS; $("altura").value = ""; montarAlturas();
      limparOpcoes(); aplicarModo("playlist");
      montarPlaylist(i, mudouSelecao);
      $("mais").hidden = false;
      $("opcoes").hidden = false;
      textoBaixar(); sincronizar();
      buscando = false; $("buscar").disabled = !depsOk; $("buscar").textContent = t("buscar");
      return;
    }
    $("thumb").src = i.miniatura; $("titulo").textContent = i.titulo;
    $("canal").textContent = [i.canal, i.duracao].filter(Boolean).join(" · ");
    alturasAtuais = i.alturas; $("altura").value = ""; montarAlturas();
    montarOpcoes(i);
    $("mais").hidden = false;
    $("opcoes").hidden = false;
  } catch (err) { if (meu === tokenAnalise) $("titulo").textContent = erro(err); }
  if (meu !== tokenAnalise) return;
  buscando = false; $("buscar").disabled = !depsOk; $("buscar").textContent = t("buscar");
});

$("baixar").addEventListener("click", async () => {
  const base = {
    tipo, altura: Number($("altura").value || 0), container: $("container").value, audio: $("audio").value,
    qualidade: $("qualidade").value, pasta, navegador: $("navegador").value, inicio_em: lerAgendamento(), ...lerPos(),
  };
  const varios = links.length > 1;
  let pedidos;
  if (playlistAtiva()) {
    // Um trabalho por item (D9): subpasta com o nome da lista e número da posição no nome do arquivo.
    pedidos = selecionados().map((it) => ({ ...base, origem: it.url, titulo: it.titulo, subpasta: tituloLista(), indice: it.indice, chave: it.chave, so_novos: soNovos() }));
  } else {
    const corte = varios ? { trecho: null, capitulos: null, album: false } : { trecho: lerTrecho(), ...lerCapitulos() };
    // Legendas soltas não acompanham as partes por capítulos: nesse modo não são pedidas.
    const legendas = varios || tipo !== "video" || corte.capitulos ? null : lerLegendas();
    pedidos = links.map((origem) => ({ ...base, origem, titulo: varios ? "" : $("titulo").textContent, legendas, ...corte }));
  }
  $("baixar").disabled = true;
  try {
    await invoke("enfileirar", { pedidos });
    $("status").textContent = t("adicionado");
  } catch (err) { $("status").textContent = erro(err); }
  sincronizar(); // reabilita o botão se as opções continuam válidas
});

// ---- Fila e navegação ----
function mostrarNav() {
  const n = emAndamento();
  $("nav-fila").hidden = !temJobs();
  $("nav-n").textContent = n > 0 ? String(n) : "";
}
function mostrarVista(v) {
  vista = v;
  $("vista-inicio").hidden = v !== "inicio";
  $("vista-fila").hidden = v !== "fila";
  $("vista-ferramentas").hidden = v !== "ferramentas";
  $("nav-fila").classList.toggle("ativo", v === "fila");
  $("nav-ferramentas").classList.toggle("ativo", v === "ferramentas");
  // Os botões ficam logo abaixo do campo no início e no topo de cada vista, para clicar de novo voltar.
  if (v === "fila") $("slot-nav").appendChild($("nav"));
  else if (v === "ferramentas") $("slot-nav-f").appendChild($("nav"));
  else $("form").after($("nav"));
}
$("nav-fila").addEventListener("click", () => mostrarVista(vista === "fila" ? "inicio" : "fila"));
$("nav-ferramentas").addEventListener("click", () => mostrarVista(vista === "ferramentas" ? "inicio" : "ferramentas"));
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && vista !== "inicio") mostrarVista("inicio"); });

const guardado = (k, p) => localStorage.getItem(k) ?? p;
$("limite").value = guardado("limite", "2");
$("velocidade").value = guardado("velocidade", "");
const enviarConfig = () => invoke("configurar_fila", { limite: Number($("limite").value), velocidade: $("velocidade").value });
$("limite").addEventListener("change", () => { localStorage.setItem("limite", $("limite").value); enviarConfig(); });
$("velocidade").addEventListener("change", () => { localStorage.setItem("velocidade", $("velocidade").value); enviarConfig(); });
$("limpar").addEventListener("click", () => invoke("limpar_concluidos"));

// ---- Atualização do motor (manual); a automática é do Rust (D7) ----
async function atualizarMotor() {
  const b = $("atualizar");
  if (b.classList.contains("girando")) return;
  b.classList.add("girando");
  $("msg-atualiza").textContent = "";
  try {
    const r = await invoke("atualizar_ytdlp");
    await atualizarDeps();
    $("msg-atualiza").textContent = /up to date|atualizado/i.test(r) ? t("ja_atualizado") : t("atualizado");
  } catch (err) {
    $("msg-atualiza").textContent = String(err) === "ocupado" ? t("err_ocupado") : t("falha_atualizar");
  }
  b.classList.remove("girando");
  setTimeout(() => ($("msg-atualiza").textContent = ""), 4000);
}
$("atualizar").addEventListener("click", atualizarMotor);

function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  localStorage.setItem("tema", tema);
  $("tema").textContent = tema === "escuro" ? "☀" : "☾";
}
aplicarTema(document.documentElement.dataset.tema);
$("tema").addEventListener("click", () =>
  aplicarTema(document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro"));

// A janela começa centralizada e cresce ou encolhe conforme o conteúdo, para cima e para baixo, mantendo o
// MESMO CENTRO (o da posição atual, então se o usuário arrastou a janela ela não volta ao centro da tela).
// A escala do WebView (devicePixelRatio) pode diferir da informada pelo Tauri, então o cálculo é todo em
// pixels físicos, com a escala do WebView. No fim, a janela é limitada à área útil da tela.
let ajustando, mostrou = false;
// "Mais opções" aberto: se a ficha passaria do teto da janela (telas baixas), a área rola por dentro (entre 90 e
// 300 px) em vez de aparecer uma barra de rolagem na janela inteira. Se sobrar menos de 200 px, o cabeçalho
// (logo e frase) se recolhe enquanto as opções estão abertas; ao fechá-las, tudo volta ao aprovado.
function limitarMais(tetoCss) {
  const mais = $("mais-opcoes"), itens = $("lista-itens");
  document.body.classList.remove("apertado");
  mais.style.maxHeight = ""; itens.style.maxHeight = "";
  const corpo = () => document.body.getBoundingClientRect().height;
  const sobra = (el) => Math.floor(tetoCss - (corpo() - el.getBoundingClientRect().height) - 2);
  if ((!mais.hidden && sobra(mais) < 200) || (!$("bloco-playlist").hidden && sobra(itens) < 150)) document.body.classList.add("apertado");
  if (!mais.hidden) mais.style.maxHeight = Math.max(90, Math.min(300, sobra(mais))) + "px";
  // Playlist: a lista de itens também rola por dentro quando a ficha não cabe na tela.
  if (!$("bloco-playlist").hidden) itens.style.maxHeight = Math.max(90, Math.min(220, sobra(itens))) + "px";
}
async function ajustarJanela() {
  const { getCurrentWindow } = window.__TAURI__.window;
  const { PhysicalSize, PhysicalPosition } = window.__TAURI__.dpi;
  const w = getCurrentWindow();
  try {
    const dpr = window.devicePixelRatio || 1;
    const dentro = await w.innerSize();
    const fora = await w.outerSize();
    const pos = await w.outerPosition();
    const cx = pos.x + fora.width / 2, cy = pos.y + fora.height / 2;
    const extraL = fora.width - dentro.width;
    const extraA = fora.height - dentro.height;
    const largura = vista === "inicio" && $("ficha").hidden ? 540 : 620;
    const areaL = Math.round((screen.availLeft || 0) * dpr), areaT = Math.round((screen.availTop || 0) * dpr);
    const areaW = Math.round(screen.availWidth * dpr), areaA = Math.floor(screen.availHeight * dpr);
    // setSize define a área útil e a soma das bordas já está no cálculo (ver registro de progresso), então a
    // janela externa tem altura + 2 x extraA: o teto desconta isso para ela caber na tela.
    const maxA = areaA - 8 - 2 * extraA;
    limitarMais(maxA / dpr);
    const conteudo = Math.ceil(document.body.getBoundingClientRect().height);
    const altura = Math.min(Math.max(Math.ceil(conteudo * dpr), Math.ceil(300 * dpr)), maxA);
    await w.setSize(new PhysicalSize(Math.ceil(largura * dpr) + extraL, altura + extraA));
    const o = await w.outerSize();
    let x = Math.round(cx - o.width / 2), y = Math.round(cy - o.height / 2);
    // Desloca o mínimo necessário para caber na área útil.
    x = Math.min(Math.max(x, areaL), areaL + areaW - o.width);
    y = Math.min(Math.max(y, areaT), areaT + areaA - o.height);
    await w.setPosition(new PhysicalPosition(x, y));
  } catch (e) { console.error(e); }
  if (!mostrou) { mostrou = true; await w.show(); }
}
new ResizeObserver(() => { clearTimeout(ajustando); ajustando = setTimeout(ajustarJanela, 60); }).observe(document.querySelector("main"));
ajustarJanela();
setTimeout(() => { if (!mostrou) { mostrou = true; window.__TAURI__.window.getCurrentWindow().show(); } }, 2000);

iniciarOpcoes(() => {});
iniciarPlaylist();
$("sugerir-link").checked = localStorage.getItem("sugerirLink") !== "0";
iniciarPredefinicoes();
iniciarHistorico(invoke);
iniciarFerramentas({ invocar: invoke, pasta: () => pasta, abrir: () => mostrarVista("ferramentas"), enfileirado: () => {} });
if (await invoke("modo_teste")) window.clsave = { soltarArquivos, mostrarVista };
$("idioma").addEventListener("change", () => aplicarIdioma($("idioma").value));
aplicarIdioma(getIdioma());
await atualizarDeps();
await iniciarFila({ invocar: invoke, ouvir: listen, quandoMudar: () => { mostrarNav(); if (historicoAberto()) atualizarHistorico(); } });
await enviarConfig();

// ---- Link copiado (T26, D12): só sugere, e só quando a janela ganha foco; nunca baixa sozinho ----
let linkSugerido = "", linkRecusado = "";
$("sugerir-link").addEventListener("change", () => { localStorage.setItem("sugerirLink", $("sugerir-link").checked ? "1" : "0"); if (!$("sugerir-link").checked) esconderSugestao(); });
function esconderSugestao() { $("sugestao").hidden = true; linkSugerido = ""; }
async function verAreaDeTransferencia() {
  if (!$("sugerir-link").checked || vista !== "inicio") return esconderSugestao();
  let txt = "";
  try { txt = (await window.__TAURI__.clipboardManager.readText()) || ""; } catch { return esconderSugestao(); }
  const m = /^\s*(https?:\/\/\S+)\s*$/.exec(txt);
  if (!m || m[1] === $("url").value.trim() || m[1] === linkRecusado) return esconderSugestao();
  linkSugerido = m[1];
  let curto = linkSugerido.replace(/^https?:\/\/(www\.)?/, "");
  if (curto.length > 46) curto = curto.slice(0, 45) + "…";
  $("sugestao-txt").textContent = `${t("link_copiado")}: ${curto}`;
  $("sugestao").hidden = false;
}
$("sugestao-colar").addEventListener("click", () => {
  $("url").value = linkSugerido; linkRecusado = linkSugerido;
  $("url").dispatchEvent(new Event("input", { bubbles: true }));
  esconderSugestao(); $("url").focus();
});
window.addEventListener("focus", verAreaDeTransferencia);
verAreaDeTransferencia();
