// T23: modo estudo (link): legenda em texto sem tempos e o áudio em 1,5x (6 s / 1,5 = 4 s). Fonte local com <track srclang="pt">.
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, confere, SAIDA, abrirFerramenta, adicionarEEsperar, ffprobe, listarTudo } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await abrirFerramenta(page, "estudo");
  confere((await page.inputValue("#ferr-idioma")) === "pt", "idioma da legenda começa no idioma da tela");
  await page.fill("#ferr-origem", `${BASE}/pagina.html`);
  confere(await adicionarEEsperar(page, 1), "modo estudo concluído");
  const tudo = listarTudo();
  const txt = tudo.find((f) => f.endsWith(".txt")), mp3 = tudo.find((f) => f.endsWith(".mp3"));
  confere(!!txt && !!mp3, `saíram um .txt e um .mp3 (${tudo})`);
  const texto = fs.readFileSync(path.join(SAIDA, txt), "utf8");
  confere(texto.includes("Ola mundo") && texto.includes("Segunda linha"), `texto: ${JSON.stringify(texto)}`);
  confere(!texto.includes("-->") && !/\d\d:\d\d:\d\d/.test(texto) && !texto.includes("WEBVTT"), "sem tempos nem cabeçalho");
  const j = ffprobe(path.join(SAIDA, mp3));
  confere(Math.abs(j.duracao - 4) <= 0.2, `MP3 em 1,5x: ${j.duracao.toFixed(2)} s (esperado 4)`);
  confere(mp3.includes("(1,5x)"), `nome ${mp3}`);
  // Sem legenda no idioma pedido: erro traduzido e nada salvo.
  await page.fill("#ferr-idioma", "de");
  await page.click("#ferr-add");
  await page.waitForSelector('.job[data-estado="falhou"]', { state: "attached", timeout: 90000 });
  const msg = await page.textContent('.job[data-estado="falhou"] .job-status');
  confere(/não tem legenda/i.test(msg), `sem legenda: "${msg.trim()}"`);
  confere(listarTudo().length === tudo.length, "nada novo foi salvo");
});
