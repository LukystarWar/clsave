// Gera as fixtures locais (nunca versionadas) em tests/ui/cache/fixtures com o ffmpeg do PC.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { CACHE } from "./baixar-deps.mjs";

export const FIXTURES = path.join(CACHE, "fixtures");
export const PORTA = 8790;
export const BASE = `http://127.0.0.1:${PORTA}`;

const ff = (...a) => execFileSync("ffmpeg", ["-y", "-v", "error", ...a], { stdio: "inherit" });

function video(nome, { dur = 6, tam = "320x240", br = "500k", ruido = false, freq = 440 } = {}) {
  const alvo = path.join(FIXTURES, nome);
  if (fs.existsSync(alvo)) return;
  const filtro = ruido ? ["-vf", "noise=alls=10:allf=t"] : [];
  ff("-f", "lavfi", "-i", `testsrc2=size=${tam}:rate=25:duration=${dur}`, "-f", "lavfi", "-i", `sine=frequency=${freq}:duration=${dur}`,
    ...filtro, "-c:v", "libx264", "-b:v", br, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", alvo);
}
const texto = (nome, conteudo, regravar = false) => { const a = path.join(FIXTURES, nome); if (regravar || !fs.existsSync(a)) fs.writeFileSync(a, conteudo, "utf8"); };

export function gerarFixtures() {
  fs.mkdirSync(FIXTURES, { recursive: true });
  video("item1.mp4", { freq: 440 });
  video("item2.mp4", { freq: 523 });
  video("item3.mp4", { freq: 660 });
  video("longo.mp4", { dur: 60, tam: "1280x720", br: "4M", ruido: true });
  texto("leg.pt.vtt", "WEBVTT\n\n00:00:00.500 --> 00:00:02.500\nOla mundo\n\n00:00:03.000 --> 00:00:05.000\nSegunda linha\n");
  const pagina = (titulo) => `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><title>${titulo}</title></head><body>
<video controls width="320"><source src="item1.mp4" type="video/mp4"><track kind="subtitles" srclang="pt" label="Português" src="leg.pt.vtt"></video></body></html>`;
  texto("pagina.html", pagina("Página de teste"));
  texto("acento.html", pagina("Ação ✓ 日本"));
  const item = (n) => `<item><title>Item ${n}</title><guid>item${n}</guid><enclosure url="${BASE}/item${n}.mp4" type="video/mp4" length="1"/></item>`;
  texto("feed.xml", `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Feed teste</title><link>${BASE}/</link>${[1, 2, 3].map(item).join("")}</channel></rss>`);
  const capa = path.join(FIXTURES, "capa.jpg");
  if (!fs.existsSync(capa)) ff("-f", "lavfi", "-i", "testsrc2=size=300x300:rate=1:duration=1", "-frames:v", "1", "-q:v", "3", capa);
  // Capítulos sem YouTube (T12, T13): o app lê este arquivo no lugar do link quando CLSAVE_TESTE=1 (origem "infojson:<caminho>").
  texto("capitulos.info.json", JSON.stringify({
    id: "cap1", title: "Video com capitulos", extractor: "generic", extractor_key: "Generic", webpage_url: `${BASE}/item2.mp4`,
    url: `${BASE}/item2.mp4`, ext: "mp4", duration: 6, uploader: "Artista Teste", thumbnail: `${BASE}/capa.jpg`,
    chapters: [{ title: "Abertura", start_time: 0, end_time: 2 }, { title: "Meio", start_time: 2, end_time: 4 }, { title: "Fim", start_time: 4, end_time: 6 }],
  }), true);
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname.slice(1).replace(/\//g, path.sep)) gerarFixtures();
