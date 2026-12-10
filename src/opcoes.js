// "Mais opções" da ficha: legendas (T8), trecho (T11) e capítulos / álbum (T12, T13).
import { t } from "./textos.js";

const $ = (id) => document.getElementById(id);

let tipoAtual = "video", temLegendas = false, temCapitulos = false, avisoNoStatus = false;
let modo = "unico"; // unico (um vídeo), varios (vários links) ou playlist: só o vídeo único tem legendas, trecho e capítulos
let validadorExterno = () => "";
export function definirValidador(fn) { validadorExterno = fn; }
export function aplicarModo(m) { modo = m; sincronizar(); }

// Hora do campo "Agendar" (HH:MM) em milissegundos; se já passou, vale amanhã (D13). Vazio = começar já.
export function lerAgendamento() {
  const v = $("agendar").value;
  if (!/^\d\d:\d\d$/.test(v)) return null;
  const d = new Date();
  d.setHours(Number(v.slice(0, 2)), Number(v.slice(3)), 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

// "90", "1:30" ou "01:02:03"; vazio e fora do formato devolvem null (mesma regra do Rust, ler_tempo).
export function lerTempo(txt) {
  const v = String(txt).trim();
  if (!v) return null;
  const partes = v.split(":");
  if (partes.length > 3) return null;
  let total = 0;
  for (let i = 0; i < partes.length; i++) {
    if (!/^\d+(\.\d+)?$/.test(partes[i].trim())) return null;
    const n = Number(partes[i]);
    if (i > 0 && n >= 60) return null;
    total = total * 60 + n;
  }
  return total;
}
const fmt = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };

// Monta o seletor de legendas com as que o vídeo tem; sem nenhuma, a seção some.
export function montarLegendas(lista) {
  const sel = $("legendas");
  sel.innerHTML = `<option value="">${t("nenhuma")}</option>` +
    lista.map((l) => `<option value="${l.auto ? "auto:" : "man:"}${l.idioma}">${l.idioma}${l.auto ? " (" + t("automatica") + ")" : ""}</option>`).join("");
  temLegendas = lista.length > 0;
  $("embutir").checked = false;
  $("embutir").disabled = true;
  sincronizar();
}

export function lerLegendas() {
  const v = $("legendas").value;
  if (!v || $("bloco-legendas").hidden) return null;
  const [tipo, idioma] = [v.slice(0, v.indexOf(":")), v.slice(v.indexOf(":") + 1)];
  return { idioma, auto: tipo === "auto", embutir: $("embutir").checked };
}

// Nova ficha: zera trecho e capítulos e mostra os capítulos do vídeo (se houver 2 ou mais).
export function montarOpcoes(info) {
  $("trecho-ini").value = ""; $("trecho-fim").value = ""; $("agendar").value = "";
  $("pos-volume").checked = false; $("pos-mb").value = "0"; $("predef").value = "";
  $("trecho-fim").placeholder = info.duracao || "00:00";
  $("por-capitulos").checked = false; $("album").checked = false;
  const caps = info.capitulos || [];
  temCapitulos = caps.length >= 2;
  $("lista-capitulos").innerHTML = "";
  caps.forEach((c, i) => {
    const l = document.createElement("label");
    l.className = "marca";
    const cx = document.createElement("input"); cx.type = "checkbox"; cx.checked = true; cx.value = String(i + 1);
    cx.addEventListener("change", sincronizar);
    const nome = document.createElement("span"); nome.textContent = `${String(i + 1).padStart(2, "0")} ${c.titulo}`;
    const ini = document.createElement("i"); ini.textContent = fmt(c.inicio);
    l.append(cx, nome, ini);
    $("lista-capitulos").appendChild(l);
  });
  montarLegendas(info.legendas || []);
}

// Vários links: não há ficha de vídeo, então não há o que cortar ou separar.
export function limparOpcoes() {
  temLegendas = false; temCapitulos = false;
  $("trecho-ini").value = ""; $("trecho-fim").value = ""; $("agendar").value = "";
  $("por-capitulos").checked = false; $("album").checked = false;
  sincronizar();
}

export function aplicarTipo(tipo) { tipoAtual = tipo; sincronizar(); }

const albumAtivo = () => tipoAtual === "audio" && temCapitulos && $("album").checked;
const porCapitulos = () => modo === "unico" && temCapitulos && ($("por-capitulos").checked || albumAtivo());

// "Depois de baixar" (predefinições): igualar o volume e/ou comprimir para um tamanho.
export function lerPos() { return { pos_volume: $("pos-volume").checked, pos_mb: Number($("pos-mb").value || 0) }; }

export function lerTrecho() {
  if (porCapitulos() || modo !== "unico") return null;
  const inicio = $("trecho-ini").value.trim(), fim = $("trecho-fim").value.trim();
  return inicio || fim ? { inicio, fim } : null;
}
export function lerCapitulos() {
  if (!porCapitulos()) return { capitulos: null, album: false };
  const marcados = [...$("lista-capitulos").querySelectorAll("input:checked")].map((c) => Number(c.value));
  return { capitulos: marcados, album: albumAtivo() };
}

// Devolve o texto do problema ("" se está tudo certo).
function problema() {
  const marcou = { ini: $("trecho-ini").value.trim(), fim: $("trecho-fim").value.trim() };
  $("trecho-ini").classList.remove("invalido"); $("trecho-fim").classList.remove("invalido");
  if (modo === "unico" && !porCapitulos() && (marcou.ini || marcou.fim)) {
    const ini = marcou.ini ? lerTempo(marcou.ini) : 0, fim = marcou.fim ? lerTempo(marcou.fim) : null;
    if (ini === null) { $("trecho-ini").classList.add("invalido"); return t("form_trecho"); }
    if (marcou.fim && fim === null) { $("trecho-fim").classList.add("invalido"); return t("form_trecho"); }
    if (fim !== null && fim <= ini) { $("trecho-fim").classList.add("invalido"); return t("ordem_trecho"); }
  }
  if (porCapitulos() && lerCapitulos().capitulos.length === 0) return t("marque_capitulo");
  return validadorExterno();
}

// Atualiza o que aparece em cada aba e liga ou desliga o botão Baixar (com o motivo no texto de baixo).
export function sincronizar() {
  const video = tipoAtual === "video";
  const unico = modo === "unico";
  $("bloco-legendas").hidden = !(unico && video && temLegendas);
  $("bloco-capitulos").hidden = !(unico && temCapitulos);
  $("bloco-trecho").hidden = !unico;
  $("rot-album").hidden = video;
  if (video && $("album").checked) { $("album").checked = false; $("por-capitulos").checked = false; }
  $("por-capitulos").disabled = albumAtivo();
  if (albumAtivo()) $("por-capitulos").checked = true;
  $("lista-capitulos").hidden = !porCapitulos();
  $("trecho-ini").disabled = $("trecho-fim").disabled = porCapitulos();
  const p = problema();
  $("baixar").disabled = !!p;
  if (p) { $("status").textContent = p; avisoNoStatus = true; }
  else if (avisoNoStatus) { $("status").textContent = ""; avisoNoStatus = false; }
}

export function iniciarOpcoes(aoMudarTamanho) {
  $("mais").addEventListener("click", () => {
    const abrir = $("mais-opcoes").hidden;
    $("mais-opcoes").hidden = !abrir;
    $("mais").setAttribute("aria-expanded", String(abrir));
    textoBotao();
    aoMudarTamanho?.();
  });
  $("legendas").addEventListener("change", () => { $("embutir").disabled = !$("legendas").value; });
  $("embutir").disabled = true;
  for (const id of ["trecho-ini", "trecho-fim"]) $(id).addEventListener("input", sincronizar);
  $("agendar-limpar").addEventListener("click", () => { $("agendar").value = ""; });
  for (const id of ["por-capitulos", "album"]) $(id).addEventListener("change", sincronizar);
  sincronizar();
}
export function textoBotao() {
  $("mais").textContent = ($("mais-opcoes").hidden ? "▸ " : "▾ ") + t($("mais-opcoes").hidden ? "mais_opcoes" : "menos_opcoes");
}
