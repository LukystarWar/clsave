// T2: pasta de dados por CLSAVE_DADOS e yt-dlp lido de <dados>\bin: o rodapé mostra a versão do cache.
import fs from "node:fs";
import path from "node:path";
import { teste, confere, esperar } from "./lib.mjs";
import { CACHE } from "./baixar-deps.mjs";

await teste({}, async ({ page, dados }) => {
  const versao = JSON.parse(fs.readFileSync(path.join(CACHE, "extraido", "pronto.json"), "utf8")).versao;
  const ok = await esperar(async () => (await page.textContent("#versao")) === `yt-dlp ${versao}`, 15000);
  confere(ok, `rodapé mostra "yt-dlp ${versao}" (lido: "${await page.textContent("#versao")}")`);
  confere(fs.existsSync(path.join(dados, "bin", "yt-dlp.exe")), "yt-dlp está em <dados>\\bin");
  confere(!(await page.isVisible("#aviso")), "sem aviso de preparo com as dependências prontas");
});
