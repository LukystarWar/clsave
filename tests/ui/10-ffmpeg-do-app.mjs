// T4 (parte local): o app usa o ffmpeg e o Deno da própria pasta de dados (o PATH do app não tem ffmpeg).
// Vídeo MP4 e MP3 de uma fonte local; o MP3 só sai se o ffmpeg do app funcionar.
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, listar, SAIDA, ffprobe } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", `${BASE}/item2.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  confere(await baixarEEsperar(page, 1), "MP4 concluído sem ffmpeg no PATH");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  const i = ffprobe(path.join(SAIDA, mp4));
  confere(i.tipos.includes("video") && i.tipos.includes("audio") && Math.abs(i.duracao - 6) < 0.3, `MP4 ${mp4}: vídeo+áudio, ${i.duracao.toFixed(1)} s`);
  await page.click('.aba[data-tipo="audio"]');
  await page.selectOption("#audio", "mp3");
  confere(await baixarEEsperar(page, 2), "MP3 concluído (conversão pelo ffmpeg do app)");
  const mp3 = listar().find((f) => f.endsWith(".mp3"));
  const a = mp3 && ffprobe(path.join(SAIDA, mp3));
  confere(!!a && a.streams[0].codec_name === "mp3" && Math.abs(a.duracao - 6) < 0.4, `MP3 ${mp3}: ${a?.duracao?.toFixed(1)} s`);
});
