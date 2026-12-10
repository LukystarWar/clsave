// T14, T15 e T16: playlist com seleção, "Só novos" e "Últimos N" (fonte local: feed RSS com 3 itens).
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, esperar, semScroll, SAIDA, listarTudo } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const buscar = async (page) => {
  await page.fill("#url", `${BASE}/feed.xml`);
  await page.click("#buscar");
  await page.waitForSelector("#bloco-playlist:not([hidden])", { timeout: 60000 });
};
const marcados = (page) => page.$$eval("#lista-itens input", (l) => l.map((c) => c.checked));

await teste({}, async ({ page, dados }) => {
  // ---- T14: seleção ----
  await preparar(page);
  await buscar(page);
  confere((await page.textContent("#titulo")).trim() === "Feed teste", "título da lista na ficha");
  const nomes = await page.$$eval("#lista-itens .it-titulo", (l) => l.map((x) => x.textContent.trim()));
  confere(nomes.join("|") === "Item 1|Item 2|Item 3", `lista com 3 itens (${nomes})`);
  confere((await marcados(page)).every(Boolean), "todos começam marcados");
  confere(/3 itens/.test(await page.textContent("#canal")), `ficha mostra a contagem (${(await page.textContent("#canal")).trim()})`);
  confere(await semScroll(page), "ficha de playlist sem barra de rolagem");
  await page.click("#pl-nenhum");
  confere((await marcados(page)).every((m) => !m) && await page.isDisabled("#baixar"), "Nenhum desmarca tudo e desliga o Baixar");
  confere(/Marque pelo menos um item/.test(await page.textContent("#status")), "texto de erro com nada marcado");
  const caixas = await page.$$("#lista-itens input");
  await caixas[0].check(); await caixas[2].check();
  confere((await page.textContent("#baixar")).trim() === "Baixar 2 itens", `botão: "${(await page.textContent("#baixar")).trim()}"`);
  confere(await baixarEEsperar(page, 2), "os 2 itens baixados");
  const tudo = listarTudo().sort();
  confere(tudo.map((f) => f.replace(/\.[^.]+$/, "")).join("|") === "Feed teste/001 - Item 1|Feed teste/003 - Item 3", `arquivos na subpasta (${tudo})`);
  confere((await page.$$eval(".job", (l) => l.length)) === 2, "Fila com 2 itens");
  confere(!fs.existsSync(path.join(SAIDA, "Feed teste", "002 - Item 2.mp4")), "o item 2 não foi baixado");

  // ---- T15: só novos ----
  fs.rmSync(path.join(SAIDA, "Feed teste"), { recursive: true, force: true });
  await buscar(page);
  confere((await page.$$eval("#lista-itens i", (l) => l.filter((x) => /já baixado/.test(x.textContent)).length)) === 0, "sem 'Só novos' gravado, nada aparece como já baixado");
  await page.check("#so-novos");
  await page.click("#pl-nenhum");
  const cx = await page.$$("#lista-itens input");
  await cx[0].check(); await cx[2].check();
  confere(await baixarEEsperar(page, 4), "1 e 3 baixados com 'Só novos' ligado");
  await buscar(page);
  await page.check("#so-novos");
  const tags = await page.$$eval("#lista-itens i", (l) => l.map((x) => x.textContent.trim()));
  confere(/já baixado/.test(tags[0]) && !/já baixado/.test(tags[1]) && /já baixado/.test(tags[2]), `itens 1 e 3 aparecem como já baixados (${tags})`);
  const m = await marcados(page);
  confere(m.join() === "false,true,false", `só o item 2 fica marcado (${m})`);
  confere((await page.textContent("#baixar")).trim() === "Baixar 1 item", "botão: Baixar 1 item");
  fs.rmSync(path.join(SAIDA, "Feed teste"), { recursive: true, force: true });
  confere(await baixarEEsperar(page, 5), "só o item 2 foi baixado");
  const so2 = listarTudo().map((f) => f.replace(/\.[^.]+$/, ""));
  confere(so2.join("|") === "Feed teste/002 - Item 2", `arquivos (${so2})`);
  const arq = fs.readFileSync(path.join(dados, "so-novos.txt"), "utf8").split(/\r?\n/).filter(Boolean).sort();
  confere(arq.length === 3, `so-novos.txt com 3 chaves (${arq})`);

  // ---- T16: últimos N ----
  fs.rmSync(path.join(SAIDA, "Feed teste"), { recursive: true, force: true });
  await buscar(page);
  confere(!(await page.isChecked("#so-novos")), "Só novos começa desligado a cada busca");
  await page.fill("#pl-ultimos", "2");
  confere((await marcados(page)).join() === "true,true,false", "Últimos 2 marca os 2 primeiros");
  confere((await page.textContent("#baixar")).trim() === "Baixar 2 itens", "botão: Baixar 2 itens");
  confere(await baixarEEsperar(page, 7), "os 2 baixados");
  const dois = listarTudo().map((f) => f.replace(/\.[^.]+$/, "")).sort();
  confere(dois.join("|") === "Feed teste/001 - Item 1|Feed teste/002 - Item 2", `itens 1 e 2 (${dois})`);
});
