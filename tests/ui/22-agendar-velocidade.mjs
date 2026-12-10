// T17: agendar (hora do dia, vale amanhã se já passou) e limite de velocidade por download.
import { teste, preparar, confere, esperar, semScroll, SAIDA } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const jobs = (page) => page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs"));

await teste({}, async ({ page }) => {
  await preparar(page);
  // Agendar para o minuto seguinte.
  await page.fill("#url", `${BASE}/item1.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#mais");
  await page.waitForSelector("#agendar", { state: "visible" });
  confere(await semScroll(page), "Mais opções com o campo Agendar, sem barra de rolagem");
  const alvo = new Date(Date.now() + 60000);
  await page.fill("#agendar", hhmm(alvo));
  await page.click("#baixar");
  await page.waitForSelector(".job", { state: "attached" });
  const j = (await jobs(page))[0];
  confere(j.estado === "agendado", `estado agendado (${j.estado})`);
  const status = await page.textContent(".job .job-status");
  confere(/agendado/i.test(status) && status.includes(hhmm(alvo)), `cartão mostra "${status.trim()}"`);
  confere((await page.evaluate(() => document.querySelector(".job-pausar").hidden)), "agendado não tem botão de pausar");
  const comecou = await esperar(async () => ["baixando", "processando", "concluido"].includes((await jobs(page))[0].estado), 75000, 500);
  confere(comecou, "começou sozinho em até 75 s");
  confere(await esperar(async () => (await jobs(page))[0].estado === "concluido", 30000), "e terminou");

  // Hora que já passou vale amanhã: o trabalho continua agendado.
  await page.fill("#url", `${BASE}/item2.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#mais");
  await page.fill("#agendar", hhmm(new Date(Date.now() - 120000)));
  await page.click("#baixar");
  await esperar(async () => (await jobs(page)).length === 2, 5000);
  await new Promise((r) => setTimeout(r, 3000));
  const j2 = (await jobs(page))[1];
  confere(j2.estado === "agendado" && j2.inicio_em - Date.now() > 20 * 3600e3, `hora passada vira amanhã (${j2.estado}, em ${((j2.inicio_em - Date.now()) / 3600e3).toFixed(1)} h)`);
  await page.evaluate((id) => window.__TAURI__.core.invoke("cancelar", { id }), j2.id);
  confere(await esperar(async () => (await jobs(page))[1].estado === "cancelado", 5000), "agendado pode ser cancelado");
});

await teste({}, async ({ page }) => {
  await preparar(page);
  // Velocidade: 1 MB/s com o vídeo longo; a velocidade mostrada não passa de 1,1 MiB/s.
  await page.evaluate(() => { const s = document.getElementById("velocidade"); s.value = "1M"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.fill("#url", `${BASE}/longo.mp4`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click("#baixar");
  const amostras = [];
  const fim = Date.now() + 9000;
  while (Date.now() < fim) {
    const j = (await jobs(page))[0];
    const m = /([\d.]+)\s*(KiB|MiB)\/s/.exec(j?.velocidade || "");
    if (m) amostras.push(Number(m[1]) * (m[2] === "KiB" ? 1 / 1024 : 1));
    await new Promise((r) => setTimeout(r, 300));
  }
  const max = Math.max(0, ...amostras);
  confere(amostras.length >= 5, `velocidade lida ${amostras.length} vezes`);
  confere(max > 0.5 && max <= 1.1, `velocidade máxima ${max.toFixed(2)} MiB/s (esperado entre 0,5 e 1,1)`);
  const id = (await jobs(page))[0].id;
  await page.evaluate((i) => window.__TAURI__.core.invoke("cancelar", { id: i }), id);
});
