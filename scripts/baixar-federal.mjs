// Baixa o cadastro mensal de servidores federais publicado pela CGU (Portal da Transparência)
// para dados-brutos/federal/<AAAAMM_Tipo>/csv/<AAAAMM>_Cadastro.csv.
// Para cada tipo, usa o mês mais recente disponível (a CGU publica tipos em datas diferentes) e apaga os anteriores.
// Uso: node scripts/baixar-federal.mjs
import { execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { PASTA_FEDERAL } from "./indice-federal.mjs";

// Arquivos usados no índice: ativos, aposentados e pensionistas civis (SIAPE e BACEN) e militares
const TIPOS = [
  "Servidores_SIAPE", "Aposentados_SIAPE", "Pensionistas_SIAPE",
  "Servidores_BACEN", "Aposentados_BACEN", "Pensionistas_BACEN",
  "Militares", "Reserva_Reforma_Militares", "Pensionistas_DEFESA",
];
const URL_BASE = "https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/servidores";
const CABECALHOS = { "user-agent": "Mozilla/5.0 (salario.ia.br; coleta de dados abertos)" };

/** Meses AAAAMM do anterior ao atual para trás */
function mesesRecentes(n) {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1 - i, 1));
    return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** Extrai só o *_Cadastro.csv do zip (o tar do Windows lê zip; no Linux usa unzip) */
function extrairCadastro(zip, destino, mes) {
  mkdirSync(destino, { recursive: true });
  const alvo = `${mes}_Cadastro.csv`;
  // No Windows, o tar do sistema (bsdtar) lê zip; o do Git Bash não
  if (process.platform === "win32") execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-xf", zip, "-C", destino, alvo], { stdio: "inherit" });
  else execFileSync("unzip", ["-o", "-q", zip, alvo, "-d", destino], { stdio: "inherit" });
  if (!existsSync(join(destino, alvo))) throw new Error(`${zip}: ${alvo} não encontrado no arquivo`);
}

mkdirSync(PASTA_FEDERAL, { recursive: true });
let falhas = 0;
for (const tipo of TIPOS) {
  let obtido = null;
  for (const mes of mesesRecentes(4)) {
    const pasta = join(PASTA_FEDERAL, `${mes}_${tipo}`);
    const csv = join(pasta, "csv", `${mes}_Cadastro.csv`);
    if (existsSync(csv) && statSync(csv).size > 0) { console.log(`${tipo}: ${mes} já baixado`); obtido = mes; break; }
    const r = await fetch(`${URL_BASE}/${mes}_${tipo}.zip`, { headers: CABECALHOS });
    // A CGU responde 403/404 para meses ainda não publicados
    if (!r.ok) { await r.body?.cancel(); continue; }
    mkdirSync(pasta, { recursive: true });
    const zip = join(pasta, `${mes}_${tipo}.zip`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(zip + ".parcial"));
    renameSync(zip + ".parcial", zip);
    extrairCadastro(zip, join(pasta, "csv"), mes);
    unlinkSync(zip); // o zip não é mais necessário
    console.log(`${tipo}: ${mes} baixado (${(statSync(csv).size / 1e6).toFixed(0)} MB)`);
    obtido = mes;
    break;
  }
  if (!obtido) { console.log(`${tipo}: nenhum mês disponível nos últimos 4`); falhas++; continue; }
  // Remove meses anteriores do mesmo tipo
  for (const d of readdirSync(PASTA_FEDERAL)) {
    // Nome exato ("Militares" não pode casar com "Reserva_Reforma_Militares")
    const m = d.match(/^(\d{6})_(.+)$/);
    if (m && m[2] === tipo && m[1] !== obtido) {
      rmSync(join(PASTA_FEDERAL, d), { recursive: true, force: true });
      console.log(`${tipo}: ${d} removido`);
    }
  }
}
if (falhas) process.exitCode = 1;
