// T10 @real (2 chamadas): vídeo e MP3 do "Me at the zoo" pela tela, com o app já usando Deno e ffmpeg da pasta de dados.
// Mede também a velocidade do Deno (a medição do quickjs ficou pendente: o executável foi barrado).
// NÃO rodou ainda: precisa de CLSAVE_REAL=1 e da autorização do Castro.
import path from "node:path";
import { exigirReal } from "./real.mjs";
import { teste, preparar, VIDEO_CURTO, SAIDA, listar, ffprobe, baixarEEsperar, confere } from "./lib.mjs";

exigirReal("16-real-fechamento @real", 2);
await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", VIDEO_CURTO);
  const t0 = Date.now();
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 90000 });
  console.log(`  (analisar com Deno levou ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  await page.selectOption("#container", "mp4");
  confere(await baixarEEsperar(page, 1), "vídeo MP4 concluído");
  await page.click('.aba[data-tipo="audio"]');
  await page.selectOption("#audio", "mp3");
  confere(await baixarEEsperar(page, 2), "MP3 concluído");
  const mp4 = listar().find((f) => f.endsWith(".mp4")), mp3 = listar().find((f) => f.endsWith(".mp3"));
  confere(ffprobe(path.join(SAIDA, mp4)).duracao > 15, "MP4 com mais de 15 s");
  confere(ffprobe(path.join(SAIDA, mp3)).duracao > 15, "MP3 com mais de 15 s");
});
