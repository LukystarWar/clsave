// T3 teste A: dados vazios, o app abre na hora, mostra "Preparando", baixa yt-dlp, Deno e ffmpeg (checksum), e um
// download enfileirado durante o preparo espera e depois termina.
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, confere, esperar, listar, SAIDA, ffprobe } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({ comCache: false, fonteDeps: `${BASE}/deps-lento` }, async ({ page, dados }) => {
  const tema0 = await page.getAttribute("html", "data-tema");
  await page.click("#tema");
  confere((await page.getAttribute("html", "data-tema")) !== tema0 && !(await page.getAttribute("html", "data-tema")).includes("undefined"), "a janela abriu e responde com a pasta de dados vazia, antes do fim do preparo");
  await page.click("#tema");
  const viu = await esperar(async () => /(Preparando o CLSave|Preparing CLSave|Preparando CLSave): .+ \d+%/.test(await page.textContent("#aviso")) && (await page.isVisible("#aviso")), 15000, 100);
  confere(viu, `#aviso mostra o item e a porcentagem ("${(await page.textContent("#aviso")).trim()}")`);
  await preparar(page); // espera o yt-dlp (primeiro item) ficar pronto
  confere(await page.isVisible("#aviso"), "o aviso continua enquanto Deno e ffmpeg baixam");
  await page.fill("#url", `${BASE}/item1.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#baixar");
  const esperou = await esperar(() => page.evaluate(() => /Preparando o CLSave\.\.\./.test(document.querySelector(".job-status")?.textContent || "")), 15000, 100);
  confere(esperou, "o item enfileirado mostra 'Preparando' enquanto as dependências não estão prontas");
  const sumiu = await esperar(async () => !(await page.isVisible("#aviso")), 120000, 250);
  confere(sumiu, "o aviso sumiu quando tudo ficou pronto");
  const v = JSON.parse(fs.readFileSync(path.join(dados, "bin", "versoes.json"), "utf8"));
  confere(Object.keys(v).sort().join() === "deno,ffmpeg,yt-dlp", `versoes.json com 3 itens (${Object.keys(v)})`);
  confere(!!v["yt-dlp"].versao && !!v["yt-dlp"].sha256, `yt-dlp ${v["yt-dlp"].versao} com sha256 registrado`);
  const pronto = await esperar(() => page.evaluate(() => !!document.querySelector('.job[data-estado="concluido"]')), 90000, 250);
  confere(pronto, "o item terminou com 'Pronto!' depois do preparo");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  confere(!!mp4 && Math.abs(ffprobe(path.join(SAIDA, mp4)).duracao - 6) < 0.3, `arquivo gerado (${mp4}) com 6 s`);
  confere(["deno/deno.exe", "ffmpeg/ffmpeg.exe", "yt-dlp.exe"].every((f) => fs.existsSync(path.join(dados, "bin", f))), "exes no lugar");
  confere(!fs.readdirSync(path.join(dados, "bin")).some((f) => f.endsWith(".parcial")), "nenhum .parcial sobrou");
});
