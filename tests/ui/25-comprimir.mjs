// T20: comprimir para um tamanho alvo (8 MB) um vídeo de 60 s, 720p, com ruído (~30 MB).
import fs from "node:fs";
import path from "node:path";
import { teste, preparar, confere, SAIDA, fixture, abrirFerramenta, adicionarEEsperar, ffprobe, listar } from "./lib.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  const original = fs.statSync(fixture("longo.mp4")).size;
  confere(original > 16 * 1024 * 1024, `o original tem ${(original / 1048576).toFixed(1)} MB (acima de 16)`);
  await abrirFerramenta(page, "comprimir", fixture("longo.mp4"));
  const rotulos = await page.$$eval("#ferr-mb option", (o) => o.map((x) => x.textContent.trim()));
  confere(rotulos.join("|") === "8 MB|16 MB (WhatsApp)|25 MB|50 MB", `alvos oferecidos (${rotulos})`);
  await page.selectOption("#ferr-mb", "8");
  confere(await adicionarEEsperar(page, 1), "compressão concluída");
  const f = listar().find((x) => x.endsWith(".mp4"));
  const j = ffprobe(path.join(SAIDA, f));
  confere(j.tamanho <= 8 * 1024 * 1024, `tamanho ${(j.tamanho / 1048576).toFixed(2)} MiB (até 8)`);
  confere(j.tamanho > 3 * 1024 * 1024, "e não ficou pequeno demais (acima de 3 MiB)");
  confere(Math.abs(j.duracao - 60) <= 0.5, `duração ${j.duracao.toFixed(2)} s (esperado 60)`);
  confere(f.includes("(comprimido)") && j.tipos.includes("audio"), `nome ${f}, com áudio`);
});
