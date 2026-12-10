// Baixa uma vez as dependências reais (yt-dlp, Deno, ffmpeg) do GitHub para tests/ui/cache/deps,
// conferindo o checksum publicado. O servidor de fixtures serve essa pasta em /deps/.
// Uso: node tests/ui/baixar-deps.mjs   (não repete o que já está no cache)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const CACHE = path.join(AQUI, "cache");
export const DEPS = path.join(CACHE, "deps");

const ITENS = [
  { arquivo: "yt-dlp.exe", soma: "SHA2-256SUMS", base: "https://github.com/yt-dlp/yt-dlp/releases/latest/download" },
  { arquivo: "deno-x86_64-pc-windows-msvc.zip", soma: "deno-x86_64-pc-windows-msvc.zip.sha256sum", base: "https://github.com/denoland/deno/releases/latest/download" },
  { arquivo: "ffmpeg-master-latest-win64-gpl-shared.zip", soma: "checksums.sha256", base: "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest" },
];

// Primeiro bloco de 64 hexadecimais da linha que cita o arquivo (ou do arquivo todo, se não citar nome).
export function acharHash(texto, nome) {
  const linhas = texto.split(/\r?\n/);
  const alvo = linhas.filter((l) => l.split(/\s+/).pop()?.replace(/^\*/, "") === nome);
  for (const l of alvo.length ? alvo : linhas) {
    const m = l.match(/\b[0-9a-fA-F]{64}\b/);
    if (m) return m[0].toLowerCase();
  }
  return null;
}

async function baixar(url, destino) {
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(destino);
  for await (const pedaco of r.body) { hash.update(pedaco); if (!out.write(pedaco)) await new Promise((ok) => out.once("drain", ok)); }
  await new Promise((ok) => out.end(ok));
  return hash.digest("hex");
}

export async function baixarDeps() {
  fs.mkdirSync(DEPS, { recursive: true });
  for (const it of ITENS) {
    const alvo = path.join(DEPS, it.arquivo);
    const somaArq = path.join(DEPS, it.soma);
    if (fs.existsSync(alvo) && fs.existsSync(somaArq)) { console.log("no cache:", it.arquivo); continue; }
    console.log("baixando", it.arquivo);
    await baixar(`${it.base}/${it.soma}`, somaArq);
    const esperado = acharHash(fs.readFileSync(somaArq, "utf8"), it.arquivo);
    if (!esperado) throw new Error("sem hash para " + it.arquivo);
    const parcial = alvo + ".parcial";
    const obtido = await baixar(`${it.base}/${it.arquivo}`, parcial);
    if (obtido !== esperado) { fs.rmSync(parcial); throw new Error(`checksum de ${it.arquivo} não bate`); }
    fs.renameSync(parcial, alvo);
    console.log("ok", it.arquivo, (fs.statSync(alvo).size / 1e6).toFixed(1), "MB");
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await baixarDeps();
