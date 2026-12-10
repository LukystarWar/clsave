// T1 (migrado para a Fila na T6): a barra de progresso anda e o caminho do arquivo com acento chega inteiro ao "Mostrar na pasta".
import path from "node:path";
import { teste, preparar, SAIDA, listar, ffprobe, confere, esperar } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

await teste({ pathCompleto: true }, async ({ page }) => {
  await preparar(page);
  const antes = listar();
  await page.fill("#url", `${BASE}/item1.mp4?lento=60`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.selectOption("#container", "mp4");
  await page.click("#baixar");
  let vistoMeio = false;
  const ok = await esperar(async () => {
    const w = await page.evaluate(() => parseFloat(document.querySelector(".job .enche")?.style.width) || 0);
    if (w >= 1 && w <= 99) vistoMeio = true;
    return !!(await page.$(".job-abrir"));
  }, 120000, 100);
  confere(ok, "tela mostrou 'Pronto' e 'Mostrar na pasta'");
  confere(vistoMeio, "a barra .enche do cartão passou por uma largura entre 1% e 99%");
  const novos = listar().filter((f) => !antes.includes(f) && f.endsWith(".mp4"));
  confere(novos.length === 1, `arquivo MP4 criado: ${novos[0]}`);
  if (novos[0]) {
    const info = ffprobe(path.join(SAIDA, novos[0]));
    confere(Math.abs(info.duracao - 6) < 0.3, `duração ${info.duracao.toFixed(2)} s`);
    const codecs = info.streams.map((s) => s.codec_name);
    confere(codecs.includes("h264") && codecs.includes("aac"), `codecs ${codecs.join("+")}`);
  }

  // Acento e ideograma no caminho.
  await page.fill("#url", `${BASE}/acento.html`);
  await page.click("#buscar");
  await page.waitForFunction(() => document.getElementById("titulo").textContent.includes("Ação"), null, { timeout: 60000 });
  confere(true, "título com acento e ideograma lido");
  await page.evaluate(() => {
    window.__chamadas = [];
    const original = window.__TAURI__.core.invoke;
    window.__clsaveInvoke = (cmd, args) => {
      if (cmd === "mostrar_na_pasta") { window.__chamadas.push(args); return Promise.resolve(); }
      return original(cmd, args);
    };
  });
  const antes2 = listar();
  await page.click("#baixar");
  await page.waitForSelector(".job:nth-child(2) .job-abrir", { state: "attached", timeout: 120000 });
  await page.evaluate(() => document.querySelector(".job:nth-child(2) .job-abrir").click());
  const chamadas = await page.evaluate(() => window.__chamadas);
  const novo = listar().filter((f) => !antes2.includes(f) && f.endsWith(".mp4"))[0];
  confere(!!novo, `arquivo com acento no disco: ${novo}`);
  confere(chamadas.length === 1 && path.basename(chamadas[0].caminho.replace(/\\/g, "/")) === novo, `caminho enviado ao Explorer igual ao arquivo (${chamadas[0]?.caminho})`);
});
