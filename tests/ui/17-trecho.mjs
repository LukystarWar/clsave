// T11: cortar trecho em "Mais opções" (de 00:01 até 00:04 = 3 s), com validação e sem pausar.
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, esperar, semScroll, SAIDA, listar, ffprobe } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", `${BASE}/item1.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#mais");
  await page.waitForSelector("#trecho-ini", { state: "visible" });
  confere(await page.isVisible("#trecho-fim"), "campos de trecho (de e até) aparecem em Mais opções");
  confere(!(await page.isDisabled("#baixar")), "sem trecho, o botão Baixar está ligado");

  // Fim antes do início: botão desligado e texto de erro.
  await page.fill("#trecho-ini", "00:04");
  await page.fill("#trecho-fim", "00:01");
  confere(await page.isDisabled("#baixar"), "fim antes do início desliga o botão Baixar");
  const erro = (await page.textContent("#status")).trim();
  confere(/fim precisa ser depois/i.test(erro), `texto de erro: "${erro}"`);
  await page.fill("#trecho-fim", "xx");
  confere(await page.isDisabled("#baixar") && /mm:ss/.test(await page.textContent("#status")), "formato inválido também desliga");
  await page.fill("#trecho-ini", "00:01");
  await page.fill("#trecho-fim", "00:04");
  confere(!(await page.isDisabled("#baixar")), "trecho válido liga o botão de novo");
  confere((await page.textContent("#status")).trim() === "", "o texto de erro some");
  confere(await semScroll(page), "Mais opções com trecho, sem barra de rolagem");

  confere(await baixarEEsperar(page, 1), "download do trecho concluído");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  const dur = ffprobe(path.join(SAIDA, mp4)).duracao;
  confere(Math.abs(dur - 3) <= 0.1, `duração do trecho ${dur.toFixed(3)} s (esperado 3,0 ±0,1)`);
  const j = (await page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs")))[0];
  confere(j.estado === "concluido", "trabalho concluído");

  // O Rust também recusa um trecho errado que chegue sem passar pela tela.
  const ids = await page.evaluate(([b, p]) => window.__TAURI__.core.invoke("enfileirar", { pedidos: [{ origem: b + "/item2.mp4", tipo: "video", container: "mp4", pasta: p, trecho: { inicio: "00:04", fim: "00:01" } }] }), [BASE, SAIDA]);
  const falhou = await esperar(() => page.evaluate((id) => window.__TAURI__.core.invoke("listar_jobs").then((l) => l.find((x) => x.id === id)?.estado === "falhou"), ids[0]), 20000);
  confere(falhou, "o Rust recusa trecho com fim antes do início (job falhou, sem chamar o yt-dlp)");
  const msg = await page.textContent('.job[data-estado="falhou"] .job-status');
  confere(/trecho/i.test(msg), `mensagem traduzida: "${msg.trim()}"`);

  // Pausar não existe no corte (recomeça do zero): o botão ⏸ não aparece enquanto baixa o trecho.
  await preparar(page);
  await page.fill("#url", `${BASE}/item3.mp4?lento=80`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#mais");
  await page.fill("#trecho-ini", "00:01");
  await page.fill("#trecho-fim", "00:04");
  await page.click("#baixar");
  const baixando = await esperar(() => page.evaluate(() => document.querySelector('.job[data-estado="baixando"], .job[data-estado="processando"]') !== null), 30000, 100);
  confere(baixando, "o trabalho de corte chegou a 'baixando'");
  const pausavel = await page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs").then((l) => l[l.length - 1].pausavel));
  confere(pausavel === false, "corte por trecho não é pausável");
  confere(await page.evaluate(() => [...document.querySelectorAll(".job")].every((j) => j.dataset.estado !== "baixando" || j.querySelector(".job-pausar").hidden)), "botão ⏸ escondido no cartão");
});
