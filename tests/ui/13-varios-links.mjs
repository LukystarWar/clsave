// T7: colar 2 ou mais links (evento paste) mostra "3 links" e manda todos para a fila.
import fs from "node:fs";
import { teste, preparar, baixarEEsperar, confere, esperar, semScroll, SAIDA } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  const texto = [1, 2, 3].map((n) => `${BASE}/item${n}.mp4`).join("\n");
  await page.evaluate((txt) => {
    const dt = new DataTransfer();
    dt.setData("text", txt);
    document.getElementById("url").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, texto);
  await page.waitForSelector("#opcoes:not([hidden])");
  confere(/^3 (links|enlaces)$/.test((await page.textContent("#titulo")).trim()), `ficha mostra "${(await page.textContent("#titulo")).trim()}"`);
  confere((await page.$$eval("#lista-links li", (l) => l.length)) === 3, "lista com os 3 links");
  confere(!(await page.isVisible("#thumb")), "sem miniatura no modo vários links");
  confere(await semScroll(page), "ficha de vários links sem barra de rolagem");
  confere(await baixarEEsperar(page, 3), "os 3 trabalhos chegaram a 'Pronto!'");
  confere((await page.$$eval(".job", (l) => l.length)) === 3, "Fila com 3 itens");
  const arqs = fs.readdirSync(SAIDA).filter((f) => f.endsWith(".mp4")).sort();
  confere(arqs.join() === "item1.mp4,item2.mp4,item3.mp4", `os 3 arquivos existem (${arqs})`);
});
