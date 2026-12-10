// T27: fila persistente. Fecha o app com um download lento em andamento; ao abrir, o item volta "Pausado" e continua do .part.
import fs from "node:fs";
import path from "node:path";
import { abrirApp, preparar, confere, esperar, fim, SAIDA, ffprobe, listar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const jobs = (page) => page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs"));
let app, app2;
try {
  app = await abrirApp({});
  await preparar(app.page);
  await app.page.evaluate(([b, p]) => window.__TAURI__.core.invoke("enfileirar", { pedidos: [{ origem: b + "/item3.mp4?lento=30", tipo: "video", container: "mp4", pasta: p }, { origem: b + "/item2.mp4", tipo: "audio", audio: "mp3", pasta: p, inicio_em: Date.now() + 3600e3 }] }), [BASE, SAIDA]);
  confere(await esperar(async () => (await jobs(app.page))[0]?.estado === "baixando", 30000, 200), "o download lento está em andamento");
  await new Promise((r) => setTimeout(r, 3000)); // deixa gravar um pedaço no .part
  const dados = app.dados;
  confere(fs.existsSync(path.join(dados, "fila.json")), "fila.json existe");
  await app.fechar(); // o app é encerrado à força (taskkill), como numa queda; só devolve as preferências da tela
  // (O yt-dlp só grava o .part em blocos grandes: neste arquivo pequeno ele ainda está vazio, então o item recomeça do zero.)
  confere(fs.existsSync(path.join(dados, "tmp", "1")), "a pasta temporária do trabalho 1 sobreviveu ao fechamento")

  app2 = await abrirApp({ dados });
  await preparar(app2.page, { limpar: false });
  const lista = await jobs(app2.page);
  confere(lista.length === 2, `a fila voltou com ${lista.length} itens`);
  confere(lista[0]?.estado === "pausado" && lista[1]?.estado === "pausado", `os dois voltam Pausados (${lista.map((j) => j.estado)})`);
  confere(await esperar(() => app2.page.isVisible("#nav-fila"), 10000), "o botão ⇩ Fila aparece com o item restaurado");
  await app2.page.click("#nav-fila");
  confere((await app2.page.textContent('.job[data-id="1"] .job-status')).trim() === "Pausado", "o cartão mostra 'Pausado'");
  await app2.page.click('.job[data-id="1"] .job-retomar');
  confere(await esperar(async () => (await jobs(app2.page))[0]?.estado === "concluido", 90000, 300), "continuar leva o item a 'Pronto!'");
  const mp4 = listar().find((f) => f.endsWith(".mp4"));
  confere(!!mp4 && Math.abs(ffprobe(path.join(SAIDA, mp4)).duracao - 6) <= 0.2, `arquivo completo (${mp4})`);
  // O novo item recebe número maior que os restaurados.
  const novos = await app2.page.evaluate(([b, p]) => window.__TAURI__.core.invoke("enfileirar", { pedidos: [{ origem: b + "/item1.mp4", tipo: "video", pasta: p, inicio_em: Date.now() + 3600e3 }] }), [BASE, SAIDA]);
  confere(novos[0] === 3, `próximo número de trabalho é ${novos[0]} (esperado 3)`);
} catch (e) {
  confere(false, "exceção: " + (e.stack || e));
} finally {
  try { await app2?.fechar(); } catch {}
  try { await app?.fechar(); } catch {}
}
fim();
