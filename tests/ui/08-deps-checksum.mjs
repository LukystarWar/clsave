// T3 teste B: arquivo com um byte trocado: erro de integridade traduzido, "Tentar de novo", nenhum exe fica na pasta.
import fs from "node:fs";
import path from "node:path";
import { teste, confere, esperar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({ comCache: false, fonteDeps: `${BASE}/deps-ruins` }, async ({ page, dados }) => {
  const ok = await esperar(async () => /integridade/.test(await page.textContent("#aviso")), 60000, 250);
  confere(ok, `texto do erro deps_checksum (${(await page.textContent("#aviso")).trim()})`);
  confere(await page.isVisible("#tentar"), "botão 'Tentar de novo' visível");
  const bin = path.join(dados, "bin");
  const sobras = fs.existsSync(bin) ? fs.readdirSync(bin).filter((f) => /\.(exe|parcial)$/.test(f)) : [];
  confere(sobras.length === 0, `nenhum exe nem .parcial na pasta (${sobras})`);
  confere(await page.isDisabled("#buscar"), "Buscar fica desabilitado sem o yt-dlp");
});
