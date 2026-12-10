// T12: separar por capítulos e guardar só os marcados (fonte local: info.json com 3 capítulos de 2 s).
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, semScroll, SAIDA, ffprobe, listarTudo } from "./lib.mjs";
import { FIXTURES, BASE } from "./fixtures.mjs";

const INFO = "infojson:" + path.join(FIXTURES, "capitulos.info.json");

await teste({}, async ({ page, dados }) => {
  await preparar(page);
  await page.fill("#url", INFO);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  confere((await page.textContent("#titulo")).trim() === "Video com capitulos", "ficha com o título do info.json");
  await page.click("#mais");
  await page.waitForSelector("#por-capitulos", { state: "visible" });
  confere(!(await page.isVisible("#lista-capitulos")), "a lista de capítulos só aparece ao marcar 'Separar por capítulos'");
  confere(!(await page.isVisible("#rot-album")), "Álbum não aparece na aba Vídeo");
  await page.check("#por-capitulos");
  const nomes = await page.$$eval("#lista-capitulos label span", (l) => l.map((x) => x.textContent.trim()));
  confere(nomes.join("|") === "01 Abertura|02 Meio|03 Fim", `3 capítulos listados (${nomes})`);
  confere(await page.isDisabled("#trecho-ini"), "com capítulos, o trecho fica desligado (um ou outro)");
  confere(await semScroll(page), "lista de capítulos aberta, sem barra de rolagem");

  // Nenhum marcado: botão desligado.
  for (const c of await page.$$("#lista-capitulos input")) await c.uncheck();
  confere(await page.isDisabled("#baixar"), "sem nenhum capítulo marcado o botão Baixar fica desligado");
  await page.check('#lista-capitulos input[value="1"]');
  await page.check('#lista-capitulos input[value="3"]');
  confere(!(await page.isDisabled("#baixar")), "com capítulos marcados o botão liga");

  confere(await baixarEEsperar(page, 1), "download por capítulos concluído");
  const tudo = listarTudo().filter((f) => !f.endsWith(".part"));
  const partes = tudo.map((f) => path.basename(f)).filter((f) => /^\d\d - /.test(f)).map((f) => f.replace(/\.[^.]+$/, "")).sort();
  confere(partes.join("|") === "01 - Abertura|03 - Fim", `só os marcados ficaram (${tudo})`);
  confere(tudo.every((f) => f.startsWith("Video com capitulos/")), "dentro de uma pasta com o título do vídeo");
  confere(!tudo.some((f) => /completo|Meio/.test(f)), "nem o arquivo inteiro nem o desmarcado");
  confere(tudo.filter((x) => x.endsWith(".mp4")).length === 2, "as 2 partes são MP4 (duração conferida abaixo)");
  for (const f of tudo.filter((x) => x.endsWith(".mp4"))) {
    const d = ffprobe(path.join(SAIDA, f)).duracao;
    confere(Math.abs(d - 2) <= 0.3, `${f}: ${d.toFixed(2)} s (esperado 2)`);
  }
  const resto = fs.existsSync(path.join(dados, "tmp")) ? fs.readdirSync(path.join(dados, "tmp")) : [];
  confere(resto.length === 0, `pasta temporária limpa (${resto})`);
  const j = (await page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs")))[0];
  confere(j.arquivos.length === 2 && j.arquivos.every((a) => fs.existsSync(a)), "o cartão aponta para os 2 arquivos finais");

  // Vídeo sem capítulos (item do servidor) pedido por capítulos: erro traduzido, sem sobrar arquivo.
  await preparar(page);
  const ids = await page.evaluate(([b, p]) => window.__TAURI__.core.invoke("enfileirar", { pedidos: [{ origem: b + "/item1.mp4", tipo: "audio", audio: "mp3", pasta: p, capitulos: [1] }] }), [BASE, SAIDA]);
  await page.waitForSelector('.job[data-estado="falhou"]', { state: "attached", timeout: 60000 });
  const msg = (await page.textContent('.job[data-estado="falhou"] .job-status')).trim();
  confere(/não tem capítulos/i.test(msg), `erro traduzido: "${msg}"`);
  confere(listarTudo().length === 0, "nada foi salvo na pasta de destino");
});
