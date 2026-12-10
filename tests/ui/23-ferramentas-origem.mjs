// T18: aba Ferramentas e origem local (arrastar/soltar pela costura window.clsave), mais Cortar de um arquivo.
import path from "node:path";
import { teste, preparar, confere, esperar, semScroll, SAIDA, fixture, abrirFerramenta, adicionarEEsperar, ffprobe, listar } from "./lib.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  confere(await page.isVisible("#nav-ferramentas"), "o botão ✂ Ferramentas aparece sob o campo, sem precisar de fila");
  confere((await page.textContent("#nav-ferramentas")).includes("Ferramentas"), "texto em PT");
  await page.click("#nav-ferramentas");
  await page.waitForSelector("#ferr-grade", { state: "visible" });
  const botoes = await page.$$eval(".ferr", (l) => l.map((b) => { const r = b.getBoundingClientRect(); return { f: b.dataset.f, x: Math.round(r.x), y: Math.round(r.y) }; }));
  confere(botoes.length === 8, `8 ferramentas (${botoes.map((b) => b.f)})`);
  const colunas = new Set(botoes.map((b) => b.x)).size, linhas = new Set(botoes.map((b) => b.y)).size;
  confere(colunas === 3 && linhas === 3, `grade 3 x 3 (${colunas} colunas, ${linhas} linhas)`);
  confere(await semScroll(page), "vista de Ferramentas sem barra de rolagem");
  await page.keyboard.press("Escape");
  confere(await page.isVisible("#url"), "Esc volta ao início");

  await page.click("#nav-ferramentas");
  await page.evaluate((c) => window.clsave.soltarArquivos([c]), fixture("item1.mp4"));
  await page.waitForFunction(() => /0:06/.test(document.getElementById("ferr-info").textContent), null, { timeout: 30000 });
  const info = await page.textContent("#ferr-info");
  confere(info.includes("item1.mp4") && info.includes("0:06") && info.includes("320x240"), `o campo mostra o arquivo: "${info.trim()}"`);
  confere((await page.inputValue("#ferr-origem")).endsWith("item1.mp4"), "o caminho vai para o campo de origem");

  // Cortar um arquivo local: 00:01 até 00:04 = 3 s.
  await page.click('.ferr[data-f="cortar"]');
  await page.fill("#ferr-ini", "00:01");
  await page.fill("#ferr-fim", "00:04");
  confere(await adicionarEEsperar(page, 1), "corte do arquivo concluído");
  const f = listar().find((x) => x.endsWith(".mp4"));
  const dur = ffprobe(path.join(SAIDA, f)).duracao;
  confere(f.includes("(corte)") && Math.abs(dur - 3) <= 0.2, `${f}: ${dur.toFixed(2)} s (esperado 3)`);

  // Ferramenta só de link com arquivo local: o botão avisa e não enfileira.
  await page.click('.ferr[data-f="estudo"]');
  await page.click("#ferr-add");
  confere(/só funciona com link/i.test(await page.textContent("#ferr-status")), "modo estudo com arquivo local é recusado na tela");
  confere((await page.$$eval(".job", (l) => l.length)) === 1, "nada novo entrou na fila");
});
