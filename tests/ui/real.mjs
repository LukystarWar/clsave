// Regra de intervalo para testes reais do YouTube (plano, seção 5).
// Só roda com CLSAVE_REAL=1; máximo 6 chamadas em 24 h, 10 min entre elas, 2 h de pausa depois de erro "bot".
import fs from "node:fs";
import path from "node:path";
import { AQUI } from "./baixar-deps.mjs";

const ARQ = path.join(AQUI, ".real.json");
const ler = () => (fs.existsSync(ARQ) ? JSON.parse(fs.readFileSync(ARQ, "utf8")) : { chamadas: [], bot: 0 });
const gravar = (d) => fs.writeFileSync(ARQ, JSON.stringify(d));

// Chame no começo de todo teste @real. Sai (código 0, pulado) sem CLSAVE_REAL=1.
export function exigirReal(nome, chamadas = 1) {
  if (process.env.CLSAVE_REAL !== "1") {
    console.log(`  pulado: ${nome} é @real (YouTube). Rode com CLSAVE_REAL=1 depois da autorização do Castro.`);
    process.exit(77); // 77 = pulado (o run-all conta e avisa)
  }
  const d = ler();
  const agora = Date.now();
  d.chamadas = d.chamadas.filter((t) => agora - t < 24 * 3600e3);
  const ultima = Math.max(0, ...d.chamadas);
  if (agora - d.bot < 2 * 3600e3) recusar(`houve bloqueio há menos de 2 h`);
  if (d.chamadas.length + chamadas > 6) recusar(`já houve ${d.chamadas.length} chamadas nas últimas 24 h (limite 6)`);
  if (agora - ultima < 10 * 60e3) recusar(`a última chamada real foi há menos de 10 min`);
  for (let i = 0; i < chamadas; i++) d.chamadas.push(agora);
  gravar(d);
}
export function registrarBloqueio() { const d = ler(); d.bot = Date.now(); gravar(d); }
function recusar(motivo) { console.error("  recusado pela regra de intervalo: " + motivo); process.exit(2); }
