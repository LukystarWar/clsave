// T0: o harness. Servidor lento, app abre e fecha, janela com 540 px úteis, tema e idioma.
import { teste, confere, semScroll, garantirServidor, esperar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await garantirServidor();
// O servidor tem de segurar de verdade: item3.mp4?lento=30 leva pelo menos 8 s.
const t0 = Date.now();
const r = await fetch(`${BASE}/item3.mp4?lento=30`);
const buf = await r.arrayBuffer();
const seg = (Date.now() - t0) / 1000;
confere(seg >= 8, `item3.mp4?lento=30 levou ${seg.toFixed(1)} s (${(buf.byteLength / 1024).toFixed(0)} KB)`);
const r206 = await fetch(`${BASE}/item1.mp4`, { headers: { Range: "bytes=0-9" } });
confere(r206.status === 206 && (await r206.arrayBuffer()).byteLength === 10, "Range devolve 206 com 10 bytes");
confere((await fetch(`${BASE}/pagina.html`)).headers.get("content-type").startsWith("text/html"), "pagina.html sai como text/html");

await teste({ comCache: true }, async ({ page }) => {
  await page.waitForSelector("h1");
  confere((await page.textContent("h1")) === "CLSave", "h1 mostra CLSave");
  await esperar(async () => (await page.evaluate(() => innerWidth)) >= 540, 8000);
  const w = await page.evaluate(() => innerWidth);
  // Ver Ruling no registro: setSize do Tauri mede a área útil, e ajustarJanela soma as bordas, então a janela fica com ~556.
confere(w >= 540 && w <= 560, `janela com ${w} px úteis (esperado de 540 a 560)`);
  confere(await semScroll(page), "sem barra de rolagem");
  const antes = await page.getAttribute("html", "data-tema");
  await page.click("#tema");
  const depois = await page.getAttribute("html", "data-tema");
  confere(antes !== depois && (depois === "claro" || depois === "escuro"), `tema alternou (${antes} para ${depois})`);
  await page.click("#tema");
  await page.selectOption("#idioma", "en");
  confere((await page.textContent("#buscar")) === "Search", "EN: botão Search");
  await page.selectOption("#idioma", "pt");
});
