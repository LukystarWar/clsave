// @real (YouTube): áudio MP3 com capa pela Fila e "Mostrar na pasta" abrindo a pasta certa.
// NÃO rodou ainda: precisa de CLSAVE_REAL=1 e da autorização do Castro (1 chamada de baixar + 1 de analisar).
import path from "node:path";
import { execFileSync } from "node:child_process";
import { exigirReal } from "./real.mjs";
import { teste, preparar, VIDEO_CURTO, SAIDA, listar, ffprobe, baixarEEsperar, confere, sleep } from "./lib.mjs";

exigirReal("02-download-audio @real", 2);
await teste({}, async ({ page }) => {
  await preparar(page);
  const antes = listar();
  await page.fill("#url", VIDEO_CURTO);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click('.aba[data-tipo="audio"]');
  confere(await page.isVisible("#grade-audio"), "aba Áudio mostra os formatos de áudio");
  await page.selectOption("#audio", "mp3");
  await page.selectOption("#qualidade", "192K");
  confere(await baixarEEsperar(page, 1), "Fila mostrou 'Pronto!'");
  const novos = listar().filter((f) => !antes.includes(f) && f.endsWith(".mp3"));
  confere(novos.length === 1, `arquivo MP3 criado: ${novos[0]}`);
  if (novos[0]) {
    const info = ffprobe(path.join(SAIDA, novos[0]));
    confere(info.streams.some((s) => s.codec_name === "mp3"), "codec de áudio mp3");
    confere(info.streams.some((s) => s.codec_type === "video"), "capa (imagem) embutida no MP3");
  }
  await page.click("#nav-fila");
  await page.evaluate(() => document.querySelector(".job-abrir").click());
  await sleep(2500);
  const ps = `$s=New-Object -ComObject Shell.Application; ($s.Windows() | ForEach-Object { $_.LocationURL }) -join "|"`;
  const urls = decodeURIComponent(execFileSync("powershell", ["-NoProfile", "-Command", ps]).toString());
  confere(urls.toLowerCase().includes("clsave-ui"), "Explorer abriu na pasta de destino");
});
