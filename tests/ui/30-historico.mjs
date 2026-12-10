// T25: histórico com busca sem acento nem maiúscula, "Baixar de novo" e remover.
import { teste, preparar, baixarEEsperar, confere, esperar, semScroll } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const baixar = async (page, url, n) => {
  await page.fill("#url", url);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  return baixarEEsperar(page, n);
};

await teste({}, async ({ page }) => {
  await preparar(page);
  confere(await baixar(page, `${BASE}/item1.mp4`, 1), "primeiro download concluído");
  confere(await baixar(page, `${BASE}/pagina.html`, 2), "segundo download concluído (página com acento no título)");
  await page.click("#nav-fila");
  await page.click("#aba-historico");
  await page.waitForSelector(".hist", { timeout: 10000 });
  confere((await page.$$eval(".hist", (l) => l.length)) === 2, "o Histórico lista os 2 downloads");
  const titulos = await page.$$eval(".hist-titulo", (l) => l.map((x) => x.textContent));
  confere(/p[aá]gina/i.test(titulos[0]) && /item1/.test(titulos[1]), `mais novo primeiro (${titulos})`);
  confere(await semScroll(page), "Histórico sem barra de rolagem");
  await page.fill("#hist-busca", "PAGINA");
  confere(await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 1, 5000), "'PAGINA' (sem acento, maiúscula) acha 'Página de teste'");
  await page.fill("#hist-busca", "zzzz");
  confere(await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 0 && await page.isVisible("#hist-vazio"), 5000), "busca sem resultado mostra aviso");
  await page.fill("#hist-busca", "item1");
  await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 1, 5000);
  await page.click(".hist-de-novo");
  confere(await esperar(async () => (await page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs"))).length === 3, 10000), "'Baixar de novo' cria um novo trabalho na Fila");
  confere(await esperar(() => page.evaluate(() => document.querySelectorAll('.job[data-estado="concluido"]').length >= 3), 60000), "e ele conclui");
  await page.fill("#hist-busca", "");
  await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 3, 5000);
  confere((await page.$$eval(".hist", (l) => l.length)) === 3, "o histórico agora tem 3");
  await page.click(".hist-tirar");
  confere(await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 2, 5000), "✕ tira um item do histórico");
  await page.click("#hist-limpar");
  confere(await esperar(async () => (await page.$$eval(".hist", (l) => l.length)) === 0, 5000), "Limpar histórico esvazia");
});
