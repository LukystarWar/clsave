// Vista da Fila: um cartão por trabalho, atualizado pelos eventos "job" do Rust.
import { t, erro, getIdioma } from "./textos.js";

const $ = (id) => document.getElementById(id);
const jobs = new Map(); // id -> último payload
const nos = new Map(); // id -> elemento
let invoke, aoMudar;

const finalizado = (j) => ["concluido", "falhou", "cancelado"].includes(j.estado);
export const temJobs = () => jobs.size > 0;
export const emAndamento = () => [...jobs.values()].filter((j) => !finalizado(j)).length;

function status(j) {
  switch (j.estado) {
    case "esperando": return j.etapa === "preparando" ? t("preparando_job") : t("esperando");
    case "baixando": case "processando": case "analisando":
      if (j.etapa !== "baixar") return t("etapa_" + j.etapa);
      return [`${j.pct.toFixed(0)}%`, j.velocidade, j.restante ? `${t("faltam")} ${j.restante}` : ""].filter(Boolean).join("  ·  ");
    case "agendado": {
      const hora = j.inicio_em ? new Date(j.inicio_em).toLocaleTimeString(getIdioma() === "pt" ? "pt-BR" : getIdioma(), { hour: "2-digit", minute: "2-digit" }) : "";
      return `${t("agendado")} ${hora}`.trim();
    }
    case "pausado": return t("pausado");
    case "cancelado": return t("cancelado");
    case "falhou": return erro(j.erro || "outro:");
    default: return "";
  }
}

function criar(id) {
  const el = document.createElement("article");
  el.className = "job";
  el.dataset.id = id;
  el.innerHTML = `<div class="job-linha"><span class="job-titulo"></span><span class="job-botoes">
      <button type="button" class="icone job-pausar">⏸</button><button type="button" class="icone job-retomar">▶</button><button type="button" class="icone job-cancelar">✕</button></span></div>
    <div class="job-barra"><div class="enche"></div></div><p class="job-status"></p>`;
  el.querySelector(".job-pausar").onclick = () => invoke("pausar", { id });
  el.querySelector(".job-retomar").onclick = () => invoke("retomar", { id });
  el.querySelector(".job-cancelar").onclick = () => {
    const j = jobs.get(id);
    invoke(finalizado(j) ? "remover" : "cancelar", { id });
  };
  return el;
}

function desenhar(j) {
  let el = nos.get(j.id);
  if (!el) { el = criar(j.id); nos.set(j.id, el); $("lista-jobs").appendChild(el); }
  el.dataset.estado = j.estado;
  el.querySelector(".job-titulo").textContent = j.titulo;
  el.querySelector(".enche").style.width = (j.estado === "concluido" ? 100 : j.pct) + "%";
  const st = el.querySelector(".job-status");
  if (j.estado === "concluido") {
    st.innerHTML = `${t("pronto")} <button type="button" class="link job-abrir">${t("mostrar_pasta")}</button>`;
    st.querySelector(".job-abrir").onclick = () => invoke("mostrar_na_pasta", { caminho: j.arquivos[0] || "" });
  } else st.textContent = status(j);
  const pausar = el.querySelector(".job-pausar"), retomar = el.querySelector(".job-retomar"), cancelar = el.querySelector(".job-cancelar");
  pausar.hidden = !j.pausavel;
  retomar.hidden = j.estado !== "pausado";
  cancelar.title = t(finalizado(j) ? "remover_t" : "cancelar_t");
  pausar.title = t("pausar"); retomar.title = t("retomar");
  $("fila-vazia").hidden = jobs.size > 0;
}

export function redesenhar() { jobs.forEach(desenhar); $("fila-vazia").hidden = jobs.size > 0; }

export async function iniciarFila({ invocar, ouvir, quandoMudar }) {
  invoke = invocar; aoMudar = quandoMudar;
  await ouvir("job", ({ payload: j }) => { jobs.set(j.id, j); desenhar(j); aoMudar(); });
  await ouvir("job-removido", ({ payload: id }) => {
    jobs.delete(id); nos.get(id)?.remove(); nos.delete(id);
    $("fila-vazia").hidden = jobs.size > 0; aoMudar();
  });
  // O snapshot pode chegar depois de eventos mais novos: só preenche o que os eventos ainda não trouxeram.
  for (const j of await invoke("listar_jobs")) if (!jobs.has(j.id)) { jobs.set(j.id, j); desenhar(j); }
  aoMudar();
}
