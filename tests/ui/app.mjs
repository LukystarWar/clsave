// Sobe o app (npm run tauri dev) com dados isolados, conecta pelo CDP no WebView2 e fecha no fim.
import { chromium } from "playwright-core";
import { spawn, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AQUI, CACHE, DEPS, baixarDeps } from "./baixar-deps.mjs";
import { iniciarServidor } from "./servidor.mjs";
import { BASE } from "./fixtures.mjs";

export const RAIZ = path.resolve(AQUI, "..", "..");
const EXTRAIDO = path.join(CACHE, "extraido");
let servidor;

export async function garantirServidor() {
  if (!servidor) { await baixarDeps(); servidor = await iniciarServidor(); }
  return servidor;
}

const pad = (n) => String(n).padStart(2, "0");
function novaPastaDados() {
  const d = new Date();
  const nome = `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}_${Math.random().toString(36).slice(2, 6)}`;
  const p = path.join(AQUI, ".dados", nome);
  fs.mkdirSync(p, { recursive: true });
  return p;
}

// Extrai uma vez Deno e ffmpeg do cache (zip) para tests/ui/cache/extraido.
function extrairCache() {
  const marca = path.join(EXTRAIDO, "pronto.json");
  if (fs.existsSync(marca)) return JSON.parse(fs.readFileSync(marca, "utf8"));
  fs.rmSync(EXTRAIDO, { recursive: true, force: true });
  fs.mkdirSync(path.join(EXTRAIDO, "deno"), { recursive: true });
  fs.mkdirSync(path.join(EXTRAIDO, "ffmpeg-zip"), { recursive: true });
  const tar = (zip, dest) => execFileSync("C:\\Windows\\System32\\tar.exe", ["-xf", zip, "-C", dest]);
  tar(path.join(DEPS, "deno-x86_64-pc-windows-msvc.zip"), path.join(EXTRAIDO, "deno"));
  tar(path.join(DEPS, "ffmpeg-master-latest-win64-gpl-shared.zip"), path.join(EXTRAIDO, "ffmpeg-zip"));
  const raizFf = fs.readdirSync(path.join(EXTRAIDO, "ffmpeg-zip"))[0];
  fs.cpSync(path.join(EXTRAIDO, "ffmpeg-zip", raizFf, "bin"), path.join(EXTRAIDO, "ffmpeg"), { recursive: true });
  fs.rmSync(path.join(EXTRAIDO, "ffmpeg-zip"), { recursive: true, force: true });
  const versao = execFileSync(path.join(DEPS, "yt-dlp.exe"), ["--version"]).toString().trim();
  const info = { versao };
  fs.writeFileSync(marca, JSON.stringify(info));
  return info;
}

// Copia o cache de dependências para <dados>\bin, como se o app já tivesse feito o primeiro uso.
export function copiarCache(dados, { atualizadoEm = Date.now() } = {}) {
  const { versao } = extrairCache();
  const bin = path.join(dados, "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.copyFileSync(path.join(DEPS, "yt-dlp.exe"), path.join(bin, "yt-dlp.exe"));
  fs.cpSync(path.join(EXTRAIDO, "deno"), path.join(bin, "deno"), { recursive: true });
  fs.cpSync(path.join(EXTRAIDO, "ffmpeg"), path.join(bin, "ffmpeg"), { recursive: true });
  const item = (v) => ({ versao: v, sha256: "cache-de-teste", baixado_em: Date.now(), atualizado_em: atualizadoEm });
  fs.writeFileSync(path.join(bin, "versoes.json"), JSON.stringify({ "yt-dlp": item(versao), deno: item("cache"), ffmpeg: item("cache") }));
}

// PATH do app sem a pasta do ffmpeg do PC: o app tem de usar o dele.
function pathSemFfmpeg() {
  return (process.env.PATH || "").split(path.delimiter).filter((d) => d && !fs.existsSync(path.join(d, "ffmpeg.exe"))).join(path.delimiter);
}

async function cdpPronto(ms) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try { const r = await fetch("http://127.0.0.1:9222/json/version"); if (r.ok) return true; } catch {}
    await new Promise((ok) => setTimeout(ok, 500));
  }
  return false;
}
const matarApp = () => spawnSync("taskkill", ["/F", "/IM", "clsave.exe"], { stdio: "ignore" });

// opções: fonteDeps (padrão: servidor local /deps), comCache (copia o cache para bin), env extra,
// preferencias (localStorage escrito antes do app ler), idioma.
export async function abrirApp({ fonteDeps = `${BASE}/deps`, comCache = true, env = {}, dados, atualizadoEm, esperarMs = 300000, pathCompleto = false } = {}) {
  await garantirServidor();
  matarApp();
  dados = dados || novaPastaDados();
  if (comCache) copiarCache(dados, { atualizadoEm });
  const log = fs.openSync(path.join(dados, "app.log"), "w");
  const filho = spawn("npm.cmd", ["run", "tauri", "dev"], {
    cwd: RAIZ, shell: true, stdio: ["ignore", log, log],
    env: { ...process.env, PATH: pathCompleto ? process.env.PATH : pathSemFfmpeg(), CLSAVE_DADOS: dados, CLSAVE_FONTE_DEPS: fonteDeps, CLSAVE_TESTE: "1",
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9222", ...env },
  });
  if (!(await cdpPronto(esperarMs))) { encerrar(filho); throw new Error("app não abriu; veja " + path.join(dados, "app.log")); }
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  let page = browser.contexts()[0].pages()[0];
  for (let i = 0; !page && i < 40; i++) { await new Promise((ok) => setTimeout(ok, 250)); page = browser.contexts()[0].pages()[0]; }
  page.setDefaultTimeout(30000);
  await page.waitForSelector("#url", { state: "attached" });
  const guardado = await page.evaluate(() => JSON.stringify(localStorage));
  let fechado = false;
  return {
    page, browser, dados, filho,
    async reabrir() { await page.reload(); await page.waitForSelector("#url", { state: "attached" }); },
    async fechar({ restaurar = true } = {}) {
      if (fechado) return; fechado = true;
      if (restaurar) {
        try { await page.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, guardado); } catch {}
      }
      try { await browser.close(); } catch {}
      encerrar(filho);
      await new Promise((ok) => setTimeout(ok, 1500));
      // O ffmpeg copiado pesa ~260 MB por teste: apaga os binários (o log e o resto ficam para diagnóstico).
      try { fs.rmSync(path.join(dados, "bin"), { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch {}
    },
  };
}
function encerrar(filho) {
  try { spawnSync("taskkill", ["/PID", String(filho.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  matarApp();
}
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
