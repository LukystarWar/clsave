// T21: foto do quadro (JPG) em 00:02; instante fora do vídeo dá erro traduzido.
import path from "node:path";
import { teste, preparar, confere, SAIDA, fixture, abrirFerramenta, adicionarEEsperar, ffprobe, listar } from "./lib.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await abrirFerramenta(page, "quadro", fixture("item1.mp4"));
  await page.fill("#ferr-quadro", "xx");
  await page.click("#ferr-add");
  confere(/mm:ss/.test(await page.textContent("#ferr-status")), "instante fora do formato é recusado na tela");
  await page.fill("#ferr-quadro", "00:02");
  confere(await adicionarEEsperar(page, 1), "quadro capturado");
  const f = listar().find((x) => x.endsWith(".jpg"));
  const j = ffprobe(path.join(SAIDA, f));
  confere(j.streams[0].width === 320 && j.streams[0].height === 240, `JPG ${j.streams[0].width}x${j.streams[0].height} (esperado 320x240)`);
  confere(f === "item1 (quadro).jpg", `nome ${f}`);
  await page.fill("#ferr-quadro", "00:30");
  await page.click("#ferr-add");
  await page.waitForSelector('.job[data-estado="falhou"]', { state: "attached", timeout: 60000 });
  const msg = await page.textContent('.job[data-estado="falhou"] .job-status');
  confere(/não existe no vídeo/i.test(msg), `instante além do fim: "${msg.trim()}"`);
});
