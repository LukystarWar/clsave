// T9: yt-dlp desatualizado há 2 dias com um download em andamento: a atualização é adiada (evento deps "adiado").
// O -U de verdade fala com o GitHub e troca o exe; o teste para no adiamento e fecha o app.
import { teste, confere, esperar, SAIDA } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";
import fs from "node:fs";

fs.mkdirSync(SAIDA, { recursive: true });
await teste({ atualizadoEm: Date.now() - 2 * 86400000, env: { CLSAVE_ATRASO_ATUALIZACAO: "8000" } }, async ({ page }) => {
  await page.evaluate(() => { window.__deps = []; window.__TAURI__.event.listen("deps", (e) => window.__deps.push(e.payload.estado)); });
  await page.evaluate((p) => window.__TAURI__.core.invoke("enfileirar", { pedidos: [p] }),
    { origem: `${BASE}/item3.mp4?lento=30`, tipo: "video", container: "mp4", pasta: SAIDA, titulo: "Item 3" });
  const ok = await esperar(() => page.evaluate(() => window.__deps.includes("adiado")), 30000, 250);
  confere(ok, "evento deps com estado 'adiado' com a fila ativa");
  const e = await page.evaluate(() => window.__deps);
  confere(!e.includes("atualizando"), `nenhuma atualização começou com download em andamento (${e})`);
});
