// T6: aba Fila na tela (⇩ com contador, barra, pausar, continuar, cancelar, Esc) e posição da janela (mesmo centro).
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, confere, esperar, semScroll, SAIDA, ffprobe, sleep } from "./lib.mjs";
import { BASE } from "./fixtures.mjs";

const geometria = (page) => page.evaluate(async () => {
  const w = window.__TAURI__.window.getCurrentWindow();
  const p = await w.outerPosition(), s = await w.outerSize(), d = devicePixelRatio;
  return { x: p.x, y: p.y, w: s.width, h: s.height, cx: p.x + s.width / 2, cy: p.y + s.height / 2,
    area: { l: Math.round((screen.availLeft || 0) * d), t: Math.round((screen.availTop || 0) * d), w: Math.round(screen.availWidth * d), h: Math.round(screen.availHeight * d) } };
});
const cabe = (g) => g.x >= g.area.l && g.y >= g.area.t && g.x + g.w <= g.area.l + g.area.w && g.y + g.h <= g.area.t + g.area.h;
const assentou = async (page) => { let a = await geometria(page); for (let i = 0; i < 12; i++) { await sleep(250); const b = await geometria(page); if (b.h === a.h && b.w === a.w) return b; a = b; } return a; };

await teste({}, async ({ page, dados }) => {
  await preparar(page);
  await sleep(1200);
  const g0 = await assentou(page);
  confere(cabe(g0), `início dentro da área útil (${g0.w}x${g0.h} em ${g0.x},${g0.y})`);
  confere(!(await page.isVisible("#nav-fila")), "⇩ Fila não aparece sem trabalhos");

  await page.fill("#url", `${BASE}/item1.mp4?lento=30`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  const g1 = await assentou(page);
  confere(Math.abs(g1.cy - g0.cy) <= 2, `com a ficha aberta o centro vertical se manteve (${g0.cy} para ${g1.cy})`);
  confere(Math.abs(g1.cx - g0.cx) <= 2, `centro horizontal igual (${g0.cx} para ${g1.cx})`);
  confere(g1.h > g0.h && cabe(g1), `a janela cresceu (${g0.h} para ${g1.h}) e cabe na tela`);
  confere(await semScroll(page), "ficha sem barra de rolagem");

  await page.click("#baixar");
  await page.waitForSelector("#nav-fila:not([hidden])");
  confere((await page.textContent("#nav-n")).trim() === "1", "⇩ Fila · 1 (contador)");
  await page.click("#nav-fila");
  await page.waitForSelector(".job", { state: "visible" });
  confere(await esperar(() => page.evaluate(() => parseFloat(document.querySelector(".job .enche").style.width) > 0), 20000, 200), "barra do cartão andou");
  const g2 = await assentou(page);
  confere(Math.abs(g2.cy - g0.cy) <= 2 && cabe(g2), `na Fila o centro se manteve (${g2.cy}) e cabe na tela`);
  confere(await semScroll(page), "Fila sem barra de rolagem");

  await page.click(".job-pausar");
  confere(await esperar(() => page.evaluate(() => document.querySelector(".job").dataset.estado === "pausado"), 10000), "⏸ virou 'Pausado'");
  const id = (await page.evaluate(() => window.__TAURI__.core.invoke("listar_jobs")))[0].id;
  const parts = () => { const d = path.join(dados, "tmp", String(id)); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.includes(".part")) : []; };
  confere(parts().length > 0, `.part guardado em tmp (${parts()})`);
  await page.click(".job-retomar");
  confere(await esperar(() => page.evaluate(() => document.querySelector(".job").dataset.estado === "concluido"), 60000, 250), "▶ retomou e chegou em 'Pronto!'");
  const mp4 = fs.readdirSync(SAIDA).find((f) => f.endsWith(".mp4"));
  confere(!!mp4 && Math.abs(ffprobe(path.join(SAIDA, mp4)).duracao - 6) < 0.3, `arquivo ${mp4} com 6 s`);

  // Esc volta ao início; depois cancela um segundo item.
  await page.keyboard.press("Escape");
  confere(await page.isVisible("#url"), "Esc voltou ao início");
  const g3 = await assentou(page);
  confere(Math.abs(g3.cy - g0.cy) <= 2 && cabe(g3), `de volta ao início o centro se manteve (${g3.cy})`);
  await page.fill("#url", `${BASE}/item2.mp4?lento=30`);
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])");
  await page.click("#baixar");
  await page.click("#nav-fila");
  await page.waitForSelector(".job:nth-child(2) .job-cancelar", { state: "visible" });
  await page.click(".job:nth-child(2) .job-cancelar");
  confere(await esperar(() => page.evaluate(() => document.querySelector(".job:nth-child(2)").dataset.estado === "cancelado"), 10000), "✕ virou 'Cancelado'");
  await page.click("#nav-fila");
  confere(await page.isVisible("#url"), "clicar no botão ativo voltou ao início");
});
