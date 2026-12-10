// Interface sem rede: idiomas, tema, erro traduzido e janela sem barra de rolagem.
import { teste, preparar, confere } from "./lib.mjs";

await teste({}, async ({ page }) => {
await preparar(page);
const texto = (sel) => page.textContent(sel);
const semScroll = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1);

confere((await texto(".tag")).startsWith("Baixe vídeos"), "PT: tagline em português");
confere(await semScroll(), "janela inicial sem barra de rolagem");

await page.selectOption("#idioma", "en");
confere((await texto(".tag")).startsWith("Download videos"), "EN: tagline em inglês");
confere((await page.getAttribute("#url", "placeholder")).startsWith("Paste"), "EN: placeholder");
confere((await texto("#buscar")) === "Search", "EN: botão Search");
await page.selectOption("#idioma", "es");
confere((await texto(".tag")).startsWith("Descarga"), "ES: tagline em espanhol");
confere((await texto("#buscar")) === "Buscar", "ES: botão Buscar");
confere((await page.evaluate(() => document.documentElement.lang)) === "es", "atributo lang = es");

await page.selectOption("#idioma", "pt");
const t0 = await page.getAttribute("html", "data-tema");
await page.click("#tema");
const t1 = await page.getAttribute("html", "data-tema");
confere(t0 !== t1, `tema alternou (${t0} para ${t1})`);
await page.click("#tema");

// Erro traduzido nos três idiomas.
for (const [lang, esperado] of [["pt", "Esse link não é de um vídeo"], ["en", "This link is not a video"], ["es", "Este enlace no es de un video"]]) {
  await page.selectOption("#idioma", lang);
  await page.fill("#url", "isso nao e um link");
  await page.click("#buscar");
  await page.waitForFunction((e) => document.getElementById("titulo").textContent.includes(e), esperado, { timeout: 30000 });
  confere(true, `${lang.toUpperCase()}: erro de link inválido traduzido`);
}
confere(await semScroll(), "sem barra de rolagem com a ficha de erro aberta");
await page.selectOption("#idioma", "pt");
});
