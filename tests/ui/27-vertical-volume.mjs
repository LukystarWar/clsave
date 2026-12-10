// T22: vertical 9:16 (404x720 a partir de 1280x720) e volume igual (-16 LUFS, entre -17 e -15).
import path from "node:path";
import { spawnSync } from "node:child_process";
import { teste, preparar, confere, SAIDA, fixture, abrirFerramenta, adicionarEEsperar, ffprobe, listar } from "./lib.mjs";

// Loudness integrada (LUFS) do resumo final do filtro ebur128.
const lufs = (arq) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", arq, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(r.stderr || "");
  return m ? Number(m[1]) : NaN;
};

await teste({}, async ({ page }) => {
  await preparar(page);
  await abrirFerramenta(page, "vertical", fixture("longo.mp4"));
  confere(await adicionarEEsperar(page, 1), "vertical concluído");
  const v = listar().find((x) => x.includes("(9x16)"));
  const j = ffprobe(path.join(SAIDA, v));
  const s = j.streams.find((x) => x.codec_type === "video");
  confere(s.width === 404 && s.height === 720, `${s.width}x${s.height} (esperado 404x720)`);
  confere(Math.abs(j.duracao - 60) <= 0.5 && j.tipos.includes("audio"), `duração ${j.duracao.toFixed(2)} s, com áudio`);

  await abrirFerramenta(page, "volume", fixture("item1.mp4"));
  confere(await adicionarEEsperar(page, 2), "volume igual concluído");
  const w = listar().find((x) => x.includes("(volume)"));
  const antes = lufs(fixture("item1.mp4")), depois = lufs(path.join(SAIDA, w));
  confere(depois >= -17 && depois <= -15, `volume integrado ${depois.toFixed(1)} LUFS (esperado entre -17 e -15; antes ${antes.toFixed(1)})`);
  const k = ffprobe(path.join(SAIDA, w));
  confere(k.tipos.includes("video") && Math.abs(k.duracao - 6) <= 0.3, "vídeo mantido, 6 s");
});
