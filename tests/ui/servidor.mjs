// Servidor local de fixtures (porta 8790): Range (206), Content-Type certo, ?lento=KB/s, /trava/* sem resposta,
// /deps/ (dependências reais do cache) e /deps-ruins/ (as mesmas com um byte trocado).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE, DEPS } from "./baixar-deps.mjs";
import { FIXTURES, PORTA, gerarFixtures } from "./fixtures.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".vtt": "text/vtt; charset=utf-8", ".xml": "application/rss+xml; charset=utf-8",
  ".json": "application/json", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".zip": "application/zip", ".exe": "application/octet-stream",
  ".sha256": "text/plain", ".sha256sum": "text/plain" };

export function iniciarServidor(porta = PORTA) {
  gerarFixtures();
  const servidor = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (p.startsWith("/trava/")) { req.socket.on("error", () => {}); return; } // aceita e nunca responde
    let arquivo, ruim = false;
    let kbsRota = 0;
    if (p.startsWith("/deps/") || p.startsWith("/deps-ruins/") || p.startsWith("/deps-lento/")) {
      ruim = p.startsWith("/deps-ruins/");
      if (p.startsWith("/deps-lento/")) kbsRota = 10000; // 10 MB/s: o preparo dura o bastante para ser visto
      arquivo = path.join(DEPS, path.basename(p));
    } else arquivo = path.join(FIXTURES, path.basename(p));
    if (!fs.existsSync(arquivo) || !fs.statSync(arquivo).isFile()) { res.writeHead(404); return res.end("nao achei"); }
    const total = fs.statSync(arquivo).size;
    const ext = path.extname(arquivo).toLowerCase();
    const trocarByte = ruim && [".exe", ".zip"].includes(ext);
    let ini = 0, fim = total - 1, status = 200;
    const r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (r && (r[1] || r[2])) {
      if (r[1] === "") { ini = Math.max(0, total - Number(r[2])); } else { ini = Number(r[1]); if (r[2]) fim = Math.min(fim, Number(r[2])); }
      if (ini > fim) { res.writeHead(416, { "Content-Range": `bytes */${total}` }); return res.end(); }
      status = 206;
    }
    const cab = { "Content-Type": TIPOS[ext] || "application/octet-stream", "Accept-Ranges": "bytes", "Content-Length": fim - ini + 1 };
    if (status === 206) cab["Content-Range"] = `bytes ${ini}-${fim}/${total}`;
    res.writeHead(status, cab);
    if (req.method === "HEAD") return res.end();
    const kbs = Number(url.searchParams.get("lento") || 0) || kbsRota;
    const fd = fs.openSync(arquivo, "r");
    let aberto = true;
    const fechar = () => { if (aberto) { aberto = false; try { fs.closeSync(fd); } catch {} } };
    let pos = ini;
    const passo = kbs ? Math.max(1, Math.floor((kbs * 1024) / 10)) : 256 * 1024; // 10 envios por segundo
    const enviar = () => {
      if (res.destroyed || pos > fim) { fechar(); return res.end(); }
      const n = Math.min(passo, fim - pos + 1);
      const buf = Buffer.alloc(n);
      if (!aberto) return;
      fs.readSync(fd, buf, 0, n, pos);
      if (trocarByte && pos + n - 1 === total - 1) buf[n - 1] ^= 0xff;
      pos += n;
      const ok = res.write(buf);
      if (kbs) setTimeout(enviar, 100); else if (ok) setImmediate(enviar); else res.once("drain", enviar);
    };
    res.on("close", fechar);
    enviar();
  });
  return new Promise((ok) => servidor.listen(porta, "127.0.0.1", () => ok(servidor)));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await iniciarServidor();
  console.log("fixtures em http://127.0.0.1:" + PORTA);
}
