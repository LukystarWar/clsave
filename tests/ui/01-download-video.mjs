// @real (YouTube): fluxo principal pela tela: colar o link, buscar, baixar MP4 pela Fila e conferir o arquivo.
// NÃO rodou ainda: precisa de CLSAVE_REAL=1 e da autorização do Castro (regra de intervalo em real.mjs, 2 chamadas).
import path from "node:path";
import { exigirReal } from "./real.mjs";
import { teste, preparar, VIDEO_CURTO, SAIDA, listar, ffprobe, baixarEEsperar, semScroll, confere } from "./lib.mjs";

exigirReal("01-download-video @real", 2);
await teste({ pathCompleto: false }, async ({ page }) => {
  await preparar(page);
  const antes = listar();
  await page.fill("#url", VIDEO_CURTO);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  const titulo = await page.textContent("#titulo");
  confere(/zoo/i.test(titulo), `título lido: "${titulo}"`);
  confere((await page.$$eval("#altura option", (o) => o.length)) > 1, "lista de resoluções tem opções além de 'melhor'");
  confere((await page.textContent("#pasta")).includes("clsave-ui"), "pasta de destino mostrada");
  await page.selectOption("#container", "mp4");
  confere(await baixarEEsperar(page, 1), "Fila mostrou 'Pronto!'");
  const novos = listar().filter((f) => !antes.includes(f) && f.endsWith(".mp4"));
  confere(novos.length === 1, `arquivo MP4 criado: ${novos[0]}`);
  if (novos[0]) {
    const info = ffprobe(path.join(SAIDA, novos[0]));
    confere(info.tipos.includes("video") && info.tipos.includes("audio"), "arquivo tem vídeo e áudio");
    confere(info.duracao > 15, `duração ${info.duracao.toFixed(1)} s`);
  }
  confere(await semScroll(page), "sem barra de rolagem depois do download");
});
