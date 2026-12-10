// T8: legendas em "Mais opções": embutida (faixa mov_text, idioma por) e solta (.vtt ao lado).
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, semScroll, SAIDA, ffprobe } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", `${BASE}/pagina.html`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  confere(!(await page.isVisible("#legendas")), "Mais opções começa fechado");
  await page.click("#mais");
  await page.waitForSelector("#legendas", { state: "visible" });
  const opcoes = await page.$$eval("#legendas option", (o) => o.map((x) => x.value));
  confere(opcoes.includes("man:pt"), `o seletor lista a legenda pt (${opcoes})`);
  confere(await semScroll(page), "Mais opções aberto sem barra de rolagem");

  await page.selectOption("#legendas", "man:pt");
  await page.check("#embutir");
  confere(await baixarEEsperar(page, 1), "download com legenda embutida concluído");
  let mp4 = fs.readdirSync(SAIDA).find((f) => f.endsWith(".mp4"));
  const sub = ffprobe(path.join(SAIDA, mp4)).streams.find((s) => s.codec_type === "subtitle");
  confere(!!sub && sub.tags?.language === "por", `faixa de legenda no MP4 (${sub?.codec_name}, idioma ${sub?.tags?.language})`);

  // Sem embutir: sobra o arquivo da legenda ao lado.
  for (const f of fs.readdirSync(SAIDA)) fs.rmSync(path.join(SAIDA, f), { force: true });
  await page.uncheck("#embutir");
  confere(await baixarEEsperar(page, 2), "download com legenda solta concluído");
  const lista = fs.readdirSync(SAIDA);
  confere(lista.some((f) => /\.pt\.(vtt|srt)$/.test(f)), `arquivo da legenda ao lado (${lista})`);
});
