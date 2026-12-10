// T24: predefinições fixas (Música, WhatsApp) e do usuário ("Minha", que volta depois de recarregar), com o efeito no arquivo.
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, SAIDA, listar, ffprobe, lufs } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const buscar = async (page, url) => {
  await page.fill("#url", url);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  if (!(await page.isVisible("#predef"))) await page.click("#mais");
  await page.waitForSelector("#predef", { state: "visible" });
};

await teste({}, async ({ page }) => {
  await preparar(page);
  await buscar(page, `${BASE}/item1.mp4`);
  const rotulos = await page.$$eval("#predef option", (o) => o.map((x) => x.textContent.trim()));
  confere(rotulos.join("|") === "Nenhuma|Celular|TV|Música|WhatsApp", `predefinições (${rotulos})`);

  await page.selectOption("#predef", "f:musica");
  const aba = await page.$eval(".aba.ativa", (b) => b.dataset.tipo);
  confere(aba === "audio" && (await page.inputValue("#audio")) === "mp3" && (await page.inputValue("#qualidade")) === "0", `Música: aba ${aba}, MP3, qualidade máxima`);
  confere(await page.isChecked("#pos-volume") && (await page.inputValue("#pos-mb")) === "0", "Música liga 'Igualar o volume'");
  confere(await baixarEEsperar(page, 1), "download com a predefinição Música concluído");
  const mp3 = listar().filter((f) => f.endsWith(".mp3"));
  confere(mp3.join() === "item1.mp3", `um só MP3, sem arquivo extra (${listar()})`);
  const db = lufs(path.join(SAIDA, mp3[0]));
  confere(db >= -17 && db <= -15, `volume igualado: ${db.toFixed(1)} LUFS (esperado entre -17 e -15)`);

  await page.selectOption("#predef", "f:whatsapp");
  const aba2 = await page.$eval(".aba.ativa", (b) => b.dataset.tipo);
  confere(aba2 === "video" && (await page.inputValue("#container")) === "mp4" && (await page.inputValue("#pos-mb")) === "16" && !(await page.isChecked("#pos-volume")), `WhatsApp: aba ${aba2}, MP4, comprimir 16 MB, sem volume`);
  const alturas = await page.$$eval("#altura option", (o) => o.map((x) => Number(x.value)).filter((v) => v > 0 && v <= 720));
  confere((await page.inputValue("#altura")) === String(alturas.length ? Math.max(...alturas) : 0), "WhatsApp escolhe a maior altura até 720p que o vídeo tem");
  confere(await baixarEEsperar(page, 2), "download com a predefinição WhatsApp concluído");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  const j = ffprobe(path.join(SAIDA, mp4));
  confere(mp4 === "item1.mp4" && j.tamanho <= 16 * 1024 * 1024 && Math.abs(j.duracao - 6) <= 0.3, `${mp4}: ${(j.tamanho / 1024).toFixed(0)} KiB, ${j.duracao.toFixed(2)} s`);

  // Predefinição do usuário.
  await page.click('.aba[data-tipo="audio"]');
  await page.selectOption("#audio", "flac");
  await page.click("#predef-salvar");
  await page.fill("#predef-nome", "Minha");
  await page.press("#predef-nome", "Enter");
  confere((await page.inputValue("#predef")) === "u:Minha", "salvar cria e seleciona 'Minha'");
  await page.reload();
  await page.waitForSelector("#buscar:not([disabled])", { timeout: 60000 });
  await buscar(page, `${BASE}/item2.mp4`);
  confere((await page.$$eval("#predef option", (o) => o.map((x) => x.textContent.trim()))).includes("★ Minha"), "'Minha' continua na lista depois de recarregar");
  await page.selectOption("#predef", "u:Minha");
  confere((await page.$eval(".aba.ativa", (b) => b.dataset.tipo)) === "audio" && (await page.inputValue("#audio")) === "flac", "aplicar 'Minha' volta para Áudio e FLAC");
});
