// T26: link copiado vira sugestão ao ganhar foco ("Colar"); desligar em Fila apaga a sugestão. Restaura a área de transferência.
import { execFileSync } from "node:child_process";
import { teste, preparar, confere, esperar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const ps = (cmd) => execFileSync("powershell", ["-NoProfile", "-Command", cmd], { encoding: "utf8" });
const copiar = (txt) => ps(`Set-Clipboard -Value '${txt}'`);
const original = (() => { try { return ps("Get-Clipboard -Raw"); } catch { return ""; } })();

try {
  await teste({}, async ({ page }) => {
    await preparar(page);
    await page.evaluate(() => localStorage.setItem("sugerirLink", "1"));
    await page.reload();
    await page.waitForSelector("#buscar:not([disabled])", { timeout: 60000 });
    await page.evaluate(() => window.clsave.mostrarVista("fila"));
    confere(await page.isChecked("#sugerir-link"), "'Sugerir link copiado' está ligado");
    await page.evaluate(() => window.clsave.mostrarVista("inicio"));
    copiar(`${BASE}/item2.mp4`);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    confere(await esperar(() => page.isVisible("#sugestao"), 5000), "aparece a sugestão ao ganhar foco");
    const txt = await page.textContent("#sugestao");
    confere(/Link copiado/.test(txt) && txt.includes("127.0.0.1:8790/item2.mp4"), `texto: "${txt.trim()}"`);
    confere((await page.inputValue("#url")) === "", "a sugestão não preenche sozinha");
    await page.click("#sugestao-colar");
    confere((await page.inputValue("#url")) === `${BASE}/item2.mp4`, "Colar preenche o campo");
    confere(!(await page.isVisible("#sugestao")), "a sugestão some depois de colar");
    // Texto que não é link: nada aparece.
    await page.fill("#url", "");
    copiar("isto não é um link");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await new Promise((r) => setTimeout(r, 800));
    confere(!(await page.isVisible("#sugestao")), "texto comum não gera sugestão");
    // Desligar na Fila: nada aparece.
    await page.evaluate(() => window.clsave.mostrarVista("fila"));
    await page.uncheck("#sugerir-link");
    await page.evaluate(() => window.clsave.mostrarVista("inicio"));
    copiar(`${BASE}/item3.mp4`);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await new Promise((r) => setTimeout(r, 800));
    confere(!(await page.isVisible("#sugestao")), "com a opção desligada, nada aparece");
    await page.evaluate(() => window.clsave.mostrarVista("fila"));
    await page.check("#sugerir-link");
    await page.evaluate(() => window.clsave.mostrarVista("inicio"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    confere(await esperar(() => page.isVisible("#sugestao"), 5000), "ligando de novo, a sugestão volta");
  });
} finally {
  try { copiar(original.replace(/'/g, "''").replace(/\r?\n$/, "")); } catch {}
}
