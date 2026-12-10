// T5: a fila no Rust, pelo invoke: limite de 2 simultâneos, cancelar apaga a pasta temporária e libera o próximo.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { teste, preparar, confere, esperar, SAIDA } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({}, async ({ page, dados }) => {
  await preparar(page);
  const pedido = (n) => ({ origem: `${BASE}/item${n}.mp4?lento=30`, tipo: "video", container: "mp4", pasta: SAIDA, titulo: `Item ${n}` });
  const ids = await page.evaluate((p) => window.__TAURI__.core.invoke("enfileirar", { pedidos: p }), [1, 2, 3].map(pedido));
  confere(ids.length === 3, `3 itens enfileirados (ids ${ids})`);
  const estados = () => page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs")).then((l) => l.map((j) => j.estado));
  const ok = await esperar(async () => { const e = await estados(); return e.filter((x) => x === "baixando").length === 2 && e.filter((x) => x === "esperando").length === 1; }, 20000, 200);
  confere(ok, `limite 2: ${(await estados()).join(", ")}`);
  const tmp = path.join(dados, "tmp", String(ids[0]));
  confere(await esperar(() => fs.existsSync(tmp), 5000), `pasta temporária ${path.basename(tmp)} existe enquanto baixa`);
  await page.evaluate((id) => window.__TAURI__.core.invoke("cancelar", { id }), ids[0]);
  const cancelou = await esperar(async () => (await estados())[0] === "cancelado", 5000);
  confere(cancelou, "o primeiro virou 'cancelado'");
  confere(await esperar(() => !fs.existsSync(tmp), 10000), "a pasta temporária do cancelado sumiu");
  const terceiro = await esperar(async () => (await estados())[2] === "baixando", 10000, 200);
  confere(terceiro, `o terceiro começou depois do cancelamento (${(await estados()).join(", ")})`);
  await page.evaluate((ids) => Promise.all(ids.slice(1).map((id) => window.__TAURI__.core.invoke("cancelar", { id }))), ids);
  confere(await esperar(async () => (await estados()).every((e) => e === "cancelado"), 10000), "todos cancelados no fim");
  const vivos = () => execFileSync("tasklist", ["/FI", "IMAGENAME eq yt-dlp.exe", "/NH"]).toString().split("\n").filter((l) => l.includes("yt-dlp.exe")).length;
  confere(await esperar(() => vivos() === 0, 10000, 300), "nenhum processo yt-dlp.exe sobrou depois de cancelar tudo");
});
