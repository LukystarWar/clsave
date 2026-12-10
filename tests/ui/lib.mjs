// Utilitários dos testes pela interface. Cada teste abre o app com abrirApp (app.mjs) e opera a tela como uma pessoa.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { abrirApp, sleep, garantirServidor } from "./app.mjs";
import { FIXTURES } from "./fixtures.mjs";
export { ffprobe } from "./ffprobe.mjs";
export { abrirApp, sleep, garantirServidor };

export const SAIDA = process.env.CLSAVE_TEST_OUT || path.join(os.tmpdir(), "clsave-ui");
export const VIDEO_CURTO = "https://www.youtube.com/watch?v=jNQXAC9IVRw"; // "Me at the zoo", 19 s (só em testes @real)

// Usa uma pasta de teste e idioma conhecidos, sem abrir o seletor nativo de pasta.
export async function preparar(page, { idioma = "pt", limpar = true } = {}) {
  if (limpar) fs.rmSync(SAIDA, { recursive: true, force: true });
  fs.mkdirSync(SAIDA, { recursive: true });
  await page.evaluate(([pasta, idioma]) => {
    localStorage.setItem("pasta", pasta);
    localStorage.setItem("idioma", idioma);
    localStorage.setItem("navegador", "nenhum");
    localStorage.setItem("sugerirLink", "0"); // a área de transferência de quem roda os testes não pode mexer na tela
  }, [SAIDA, idioma]);
  await page.reload();
  await page.waitForSelector("#url", { state: "attached" });
  await page.waitForSelector("#buscar:not([disabled])", { timeout: 60000 }); // espera o yt-dlp estar pronto
}

// Clica em Baixar e espera N trabalhos concluídos na Fila (os cartões existem no DOM mesmo com a vista escondida).
export async function baixarEEsperar(page, n = 1, ms = 120000) {
  await page.click("#baixar");
  const ok = await esperar(() => page.evaluate((n) => {
    if (document.querySelector('.job[data-estado="falhou"]')) throw new Error("job falhou: " + document.querySelector('.job[data-estado="falhou"] .job-status').textContent);
    return document.querySelectorAll('.job[data-estado="concluido"]').length >= n;
  }, n), ms, 200);
  return ok;
}

export const listar = () => (fs.existsSync(SAIDA) ? fs.readdirSync(SAIDA) : []);
export const arquivosNovos = (antes) => listar().filter((f) => !antes.includes(f) && !f.endsWith(".part"));

let falhas = 0;
export function confere(ok, msg) {
  console.log((ok ? "  ok   " : "  FALHA ") + msg);
  if (!ok) falhas++;
}
export function fim() {
  console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
  process.exit(falhas ? 1 : 0);
}

// Espera uma condição (função síncrona ou assíncrona) até o tempo limite; devolve true/false.
export async function esperar(fn, ms = 30000, passo = 250) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) { try { if (await fn()) return true; } catch {} await sleep(passo); }
  return false;
}

// Abre o app, roda o teste e fecha sempre (mesmo com erro).
export async function teste(opcoes, fn) {
  const app = await abrirApp(opcoes);
  try { await fn(app); }
  catch (e) { console.log("  FALHA exceção: " + (e.stack || e)); falhas++; }
  finally { await app.fechar(); }
  fim();
}

// A janela se ajusta ao conteúdo logo depois de mudar (leva uns 100 ms): espera até 4 s por um estado sem barra de rolagem.
export const semScroll = (page) => esperar(() => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 4000, 150);

// Lista os arquivos da pasta de saída, inclusive das subpastas (caminhos relativos com "/").
export function listarTudo(dir = SAIDA, base = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listarTudo(path.join(dir, e.name), base + e.name + "/") : [base + e.name]);
}

// Ferramentas (0.4.0): abre a vista, solta um arquivo do cache de fixtures e escolhe a ferramenta.
export async function abrirFerramenta(page, ferramenta, arquivo) {
  if (!(await page.isVisible("#ferr-grade"))) await page.click("#nav-ferramentas");
  await page.waitForSelector("#ferr-grade", { state: "visible" });
  if (arquivo) {
    await page.evaluate((c) => window.clsave.soltarArquivos([c]), arquivo);
    await page.waitForFunction(() => /\d:\d\d/.test(document.getElementById("ferr-info").textContent), null, { timeout: 30000 });
  }
  await page.click(`.ferr[data-f="${ferramenta}"]`);
}
// Clica em "Adicionar à fila" e espera o trabalho de número `n` (1, 2...) concluir; falha se algum falhar.
export async function adicionarEEsperar(page, n = 1, ms = 240000) {
  await page.click("#ferr-add");
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const r = await page.evaluate((n) => {
      const f = document.querySelector('.job[data-estado="falhou"] .job-status');
      return { falhou: f ? f.textContent : "", ok: document.querySelectorAll('.job[data-estado="concluido"]').length >= n };
    }, n);
    if (r.falhou) { console.log("  job falhou: " + r.falhou); return false; }
    if (r.ok) return true;
    await sleep(300);
  }
  return false;
}
// Caminho de um arquivo de fixture.
export const fixture = (nome) => path.join(FIXTURES, nome);

// Loudness integrada (LUFS) pelo resumo final do filtro ebur128 do ffmpeg do PC.
export function lufs(arq) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", arq, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(r.stderr || "");
  return m ? Number(m[1]) : NaN;
}
