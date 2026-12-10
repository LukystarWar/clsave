// T19: converter um arquivo local (MP4 para MP3 e para MKV).
import path from "node:path";
import { teste, preparar, confere, SAIDA, fixture, abrirFerramenta, adicionarEEsperar, ffprobe, listar } from "./lib.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await abrirFerramenta(page, "converter", fixture("item1.mp4"));
  await page.selectOption("#ferr-formato", "mp3");
  confere(await adicionarEEsperar(page, 1), "conversão para MP3 concluída");
  const mp3 = listar().find((f) => f.endsWith(".mp3"));
  const j = ffprobe(path.join(SAIDA, mp3));
  confere(j.tipos.join() === "audio" && j.streams[0].codec_name === "mp3", `só áudio mp3 (${j.tipos}, ${j.streams[0]?.codec_name})`);
  confere(Math.abs(j.duracao - 6) <= 0.2, `duração ${j.duracao.toFixed(2)} s (esperado 6)`);
  confere(mp3 === "item1.mp3", `nome do arquivo (${mp3})`);

  await page.selectOption("#ferr-formato", "mkv");
  confere(await adicionarEEsperar(page, 2), "conversão para MKV concluída");
  const mkv = listar().find((f) => f.endsWith(".mkv"));
  const k = ffprobe(path.join(SAIDA, mkv));
  confere(k.tipos.includes("video") && k.tipos.includes("audio") && Math.abs(k.duracao - 6) <= 0.2, `MKV com vídeo e áudio, ${k.duracao.toFixed(2)} s`);
  // Converter um MP3 para vídeo não faz sentido: erro traduzido.
  await page.evaluate((c) => window.clsave.soltarArquivos([c]), path.join(SAIDA, mp3));
  await page.waitForFunction(() => /0:06/.test(document.getElementById("ferr-info").textContent));
  await page.selectOption("#ferr-formato", "mp4");
  await page.click("#ferr-add");
  await page.waitForSelector('.job[data-estado="falhou"]', { state: "attached", timeout: 60000 });
  const msg = await page.textContent('.job[data-estado="falhou"] .job-status');
  confere(/não tem imagem de vídeo/i.test(msg), `erro traduzido: "${msg.trim()}"`);
});
