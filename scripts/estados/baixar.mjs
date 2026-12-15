// Baixa os arquivos de folha (últimos meses completos) para dados-brutos/estados/<código>/.
// Meses que saíram da janela, ou que a fonte publicou incompletos, são apagados.
// Uso: node scripts/estados/baixar.mjs [código...]   (ex.: MG CE CE-FOR)
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { candidatosPorMes, FONTES, MESES_GUARDADOS } from "./fontes.mjs";

const codigos = process.argv.slice(2).length ? process.argv.slice(2).map((u) => u.toUpperCase()) : Object.keys(FONTES);

/** Conta linhas sem carregar o arquivo inteiro na memória */
async function contarLinhas(arquivo) {
  let n = 0;
  for await (const bloco of createReadStream(arquivo)) for (const b of bloco) if (b === 10) n++;
  return n;
}

async function baixar(url, destino) {
  if (existsSync(destino) && statSync(destino).size > 0) return "já baixado";
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (salario.ia.br; coleta de dados abertos)" } });
  if (!r.ok) return `HTTP ${r.status}`;
  await pipeline(Readable.fromWeb(r.body), createWriteStream(destino + ".parcial"));
  // Renomeia só ao final: um download interrompido não é confundido com arquivo completo
  renameSync(destino + ".parcial", destino);
  return `${(statSync(destino).size / 1e6).toFixed(1)} MB`;
}

for (const codigo of codigos) {
  const fonte = FONTES[codigo];
  if (!fonte) { console.log(`${codigo}: fonte desconhecida`); continue; }
  const pasta = join("dados-brutos", "estados", codigo);
  mkdirSync(pasta, { recursive: true });
  const manter = new Set();
  let mesesOk = 0;
  // Do mês mais recente para trás, até juntar MESES_GUARDADOS meses completos
  for (const [mes, arquivos] of await candidatosPorMes(codigo)) {
    if (mesesOk >= MESES_GUARDADOS) break;
    const nomes = [];
    let completo = true;
    for (const a of arquivos) {
      const nome = `${a.mes}_${a.tipo}_${basename(new URL(a.url).pathname)}`;
      const situacao = await baixar(a.url, join(pasta, nome));
      if (!existsSync(join(pasta, nome))) { console.log(`${codigo} ${nome}: ${situacao}`); completo = false; continue; }
      const linhas = fonte.minLinhas ? await contarLinhas(join(pasta, nome)) : null;
      if (linhas != null && linhas < fonte.minLinhas) {
        console.log(`${codigo} ${nome}: só ${linhas} linhas, mês ainda incompleto na fonte (ignorado)`);
        completo = false;
      } else console.log(`${codigo} ${nome}: ${situacao}`);
      nomes.push(nome);
    }
    if (completo && nomes.length) { nomes.forEach((n) => manter.add(n)); mesesOk++; }
    else console.log(`${codigo} ${mes}: mês descartado`);
  }
  // Remove meses fora da janela e arquivos incompletos
  for (const antigo of readdirSync(pasta).filter((n) => !manter.has(n))) {
    unlinkSync(join(pasta, antigo));
    console.log(`${codigo} ${antigo}: removido`);
  }
}
