// Roda todos os testes de interface em sequência; cada um abre e fecha o app (veja tests/ui/LEIA-ME.md).
// Os testes @real (01, 02, 16, 20) só rodam com CLSAVE_REAL=1; sem isso saem com código 77 (pulado) e o resumo avisa.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const arquivos = readdirSync(new URL(".", import.meta.url)).filter((f) => /^\d\d-.*\.mjs$/.test(f)).sort();
const so = process.argv[2];
const ruins = [], pulados = [];
for (const f of arquivos) {
  if (so && !f.startsWith(so)) continue;
  console.log(`\n== ${f}`);
  const r = spawnSync("node", [new URL(f, import.meta.url).pathname.slice(1)], { stdio: "inherit" });
  if (r.status === 77) pulados.push(f);
  else if (r.status !== 0) ruins.push(f);
}
if (pulados.length) console.log(`\nPULADOS (precisam de CLSAVE_REAL=1 e autorização): ${pulados.join(", ")}`);
console.log(ruins.length ? `\nCom falha: ${ruins.join(", ")}` : pulados.length ? "\nTodos os testes rodados passaram (há pulados, a release NÃO está totalmente verificada)" : "\nTodos os testes passaram");
process.exit(ruins.length ? 1 : 0);
