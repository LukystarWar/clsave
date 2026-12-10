// T11 @real (2 chamadas ao YouTube: analisar e baixar): trecho 00:05 a 00:10 do "Me at the zoo" = 5 s.
// NÃO rodou ainda: precisa de CLSAVE_REAL=1 e da autorização do Castro (limite de 6 chamadas por dia, 10 min entre rodadas).
import path from "node:path";
import { exigirReal } from "./real.mjs";
import { teste, preparar, VIDEO_CURTO, SAIDA, listar, ffprobe, baixarEEsperar, confere } from "./lib.mjs";

exigirReal("20-real-corte @real", 2);
await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", VIDEO_CURTO);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 90000 });
  await page.click("#mais");
  await page.fill("#trecho-ini", "00:05");
  await page.fill("#trecho-fim", "00:10");
  confere(await baixarEEsperar(page, 1), "trecho concluído");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  const dur = ffprobe(path.join(SAIDA, mp4)).duracao;
  confere(Math.abs(dur - 5) <= 0.3, `duração ${dur.toFixed(2)} s (esperado 5)`);
});
