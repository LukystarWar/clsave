// Matriz de formatos pela tela com uma fonte local (migrado do arquivo do blender.org): MKV e áudio M4A, Opus, FLAC, WAV e MP3.
// Também prova que o app baixa de um site que não é o YouTube.
import path from "node:path";
import { teste, preparar, baixarEEsperar, SAIDA, listar, ffprobe, confere } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", `${BASE}/item1.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  confere(/item1/i.test(await page.textContent("#titulo")), "fonte que não é o YouTube foi lida");
  const achar = (ext) => listar().find((f) => f.endsWith("." + ext));
  const sonda = (f) => ffprobe(path.join(SAIDA, f)).streams.map((s) => s.codec_name);

  await page.click('.aba[data-tipo="video"]');
  await page.selectOption("#container", "mkv");
  let n = 0;
  confere(await baixarEEsperar(page, ++n), "download MKV concluído");
  let f = achar("mkv");
  confere(!!f && sonda(f).length >= 2, `vídeo MKV criado (${f})`);

  await page.click('.aba[data-tipo="audio"]');
  for (const [fmt, ext, codec] of [["m4a", "m4a", "aac"], ["opus", "opus", "opus"], ["flac", "flac", "flac"], ["wav", "wav", "pcm"], ["mp3", "mp3", "mp3"]]) {
    await page.selectOption("#audio", fmt);
    const visivel = await page.isVisible("#rot-qualidade");
    confere(visivel === !["flac", "wav"].includes(fmt), `${fmt}: seletor de qualidade ${visivel ? "aparece" : "some"} como esperado`);
    confere(await baixarEEsperar(page, ++n), `download ${fmt.toUpperCase()} concluído`);
    f = achar(ext);
    confere(!!f && sonda(f).some((c) => c.startsWith(codec)), `áudio ${fmt.toUpperCase()} criado com codec ${codec} (${f})`);
  }
});
