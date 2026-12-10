// T3 teste C: servidor que aceita e nunca responde: deps_tempo em até 50 s e a janela continua respondendo.
import { teste, confere, esperar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({ comCache: false, fonteDeps: `${BASE}/trava` }, async ({ page }) => {
  const t0 = Date.now();
  const ok = await esperar(async () => /parou de responder/.test(await page.textContent("#aviso")), 50000, 250);
  confere(ok, `erro deps_tempo em ${((Date.now() - t0) / 1000).toFixed(0)} s (limite 50 s)`);
  const antes = await page.getAttribute("html", "data-tema");
  await page.click("#tema");
  confere((await page.getAttribute("html", "data-tema")) !== antes, "a janela continua respondendo (o tema alternou)");
  confere(await page.isVisible("#tentar"), "botão 'Tentar de novo' visível");
});
