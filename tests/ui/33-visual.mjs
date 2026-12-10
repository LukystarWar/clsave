// T28: revisão visual. Para PT, EN e ES, tema escuro e claro, abre cada tela principal, confere que não há barra de
// rolagem (nesta tela de ~939 px úteis) e guarda um print em docs/prints/<idioma>-<tema>-<tela>.png.
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, esperar, semScroll, fixture } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";
import { AQUI } from "./baixar-deps.mjs";

const PRINTS = path.resolve(AQUI, "..", "..", "docs", "prints");
fs.mkdirSync(PRINTS, { recursive: true });
for (const f of fs.readdirSync(PRINTS)) if (f.endsWith(".png")) fs.rmSync(path.join(PRINTS, f));

await teste({}, async ({ page }) => {
  await preparar(page);
  const vista = (v) => page.evaluate((x) => window.clsave.mostrarVista(x), v);
  const limparFicha = async () => { await vista("inicio"); await page.fill("#url", ""); await page.dispatchEvent("#url", "input"); };
  const foto = async (lang, tema, nome) => {
    const sem = await semScroll(page);
    await new Promise((r) => setTimeout(r, 350));
    await page.screenshot({ path: path.join(PRINTS, `${lang}-${tema}-${nome}.png`) });
    const d = await page.evaluate(() => `${innerWidth}x${innerHeight}`);
    confere(sem, `${lang} ${tema} ${nome} (${d}): sem barra de rolagem`);
  };
  // Um download concluído para a Fila e o Histórico terem o que mostrar.
  await page.fill("#url", `${BASE}/item1.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  confere(await baixarEEsperar(page, 1), "download de apoio concluído");
  await page.evaluate((c) => window.clsave.soltarArquivos([c]), fixture("longo.mp4"));
  await page.waitForFunction(() => /\d:\d\d/.test(document.getElementById("ferr-info").textContent));
  await page.click('.ferr[data-f="comprimir"]');

  for (const tema of ["escuro", "claro"]) {
    for (const lang of ["pt", "en", "es"]) {
      await page.selectOption("#idioma", lang);
      const atual = await page.evaluate(() => document.documentElement.dataset.tema);
      if (atual !== tema) await page.click("#tema");
      await limparFicha();
      await foto(lang, tema, "1-inicio");

      await page.fill("#url", `${BASE}/item1.mp4`);
      await page.click("#buscar");
      await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
      await foto(lang, tema, "2-ficha");
      if (!(await page.isVisible("#predef"))) await page.click("#mais");
      await foto(lang, tema, "3-ficha-opcoes");
      await page.click("#mais"); // fecha para a próxima busca começar limpa

      await limparFicha();
      await page.fill("#url", `${BASE}/feed.xml`);
      await page.click("#buscar");
      await page.waitForSelector("#bloco-playlist:not([hidden])", { timeout: 60000 });
      await foto(lang, tema, "4-playlist");

      await limparFicha();
      await vista("fila");
      await page.click("#aba-fila");
      await foto(lang, tema, "5-fila");
      await page.click("#aba-historico");
      await foto(lang, tema, "6-historico");
      await page.click("#aba-fila");
      await vista("ferramentas");
      await foto(lang, tema, "7-ferramentas");
      await vista("inicio");
    }
  }
  const png = fs.readdirSync(PRINTS).filter((f) => f.endsWith(".png"));
  const mb = png.reduce((t, f) => t + fs.statSync(path.join(PRINTS, f)).size, 0) / 1048576;
  confere(png.length === 42, `${png.length} prints em docs/prints (${mb.toFixed(1)} MB)`);
});
