// Leitura do cadastro federal (Portal da Transparência / CGU) para o índice de nomes.
// Fonte: arquivos mensais "Servidores", "Aposentados", "Pensionistas", "Militares"… (CSV latin1, separador ";"),
// baixados por scripts/baixar-federal.mjs para dados-brutos/federal/<AAAAMM_Tipo>/csv/*_Cadastro.csv.
//
// Cada arquivo tem uma linha por vínculo; o índice guarda uma pessoa por Id_SERVIDOR_PORTAL
// (o mesmo id aceito pela API /servidores/remuneracao). Registros "Sigiloso" são descartados.
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { campos } from "./csv.mjs";

export const PASTA_FEDERAL = join("dados-brutos", "federal");

const util = (v) => (v && v !== "-1" && v !== "Sem informação" && v !== "Sigiloso" ? v.trim() : null);

/** Identifica a base pelo nome da pasta (SIAPE, Militares, BACEN) */
function baseDoArquivo(caminho) {
  const pasta = basename(dirname(dirname(caminho)));
  if (/militar|defesa/i.test(pasta)) return "MILITAR";
  if (/bacen/i.test(pasta)) return "BACEN";
  return "SIAPE";
}

// Rótulos exibidos no site para TIPO_VINCULO
const VINCULOS = {
  Cargo: "Cargo efetivo",
  "Função": "Função ou cargo de confiança",
  Militares: "Militar",
  Outros: "Outros vínculos",
  Aposentadoria: "Aposentado",
  "Reforma / Reserva": "Militar da reserva ou reformado",
  "Pensão Civil": "Pensionista",
  "Pensão Militar": "Pensionista militar",
};
const ehPensao = (v) => !!v && v.startsWith("Pensão");

/** Todos os *_Cadastro.csv baixados; ativos primeiro, para que quem também é aposentado/pensionista fique com o vínculo ativo */
export function arquivosFederais() {
  if (!existsSync(PASTA_FEDERAL)) return [];
  return readdirSync(PASTA_FEDERAL, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(PASTA_FEDERAL, d.name, "csv")))
    .flatMap((d) => readdirSync(join(PASTA_FEDERAL, d.name, "csv"))
      .filter((a) => a.endsWith("_Cadastro.csv"))
      .map((a) => join(PASTA_FEDERAL, d.name, "csv", a)))
    .sort((a, b) => Number(/Aposentados|Pensionistas|Reserva/.test(a)) - Number(/Aposentados|Pensionistas|Reserva/.test(b)));
}

/**
 * Lê o cadastro federal e devolve as pessoas já com os rótulos de exibição.
 * Pensionistas: cargo e órgão são os do instituidor; nome/CPF do instituidor e do representante legal
 * NÃO são lidos (minimização de dados, LGPD art. 6º, III).
 */
export async function lerFederal(arquivos = arquivosFederais()) {
  const servidores = new Map(); // id -> registro consolidado
  let descartados = 0;

  for (const arquivo of arquivos) {
    const base = baseDoArquivo(arquivo);
    const leitor = createInterface({ input: createReadStream(arquivo, { encoding: "latin1" }), crlfDelay: Infinity });
    let cab = null;
    let n = 0;
    for await (const linha of leitor) {
      if (!linha) continue;
      const c = campos(linha);
      if (!cab) { cab = Object.fromEntries(c.map((nome, i) => [nome, i])); continue; }
      const v = (k) => c[cab[k]];
      const id = Number(v("Id_SERVIDOR_PORTAL"));
      const nome = v("NOME")?.trim();
      if (!(id > 0) || !nome || nome === "Sigiloso") { descartados++; continue; }
      n++;

      // TIPO_VINCULO: Cargo | Função | Outros | Militares | Aposentadoria | Reforma / Reserva | Pensão Civil | Pensão Militar
      const tipo = util(v("TIPO_VINCULO"));
      const cargo = util(v("DESCRICAO_CARGO")) ?? util(v("DESCRICAO_CARGO_INSTITUIDOR_PENSAO"));
      const funcao = util(v("FUNCAO"));
      const orgao = util(v("ORG_EXERCICIO")) ?? util(v("ORG_LOTACAO")) ?? util(v("ORG_LOTACAO_INSTITUIDOR_PENSAO"));
      // Tipo de aposentadoria ou de pensão (ex.: "APOSENTADORIA VOLUNTARIA", "Filha")
      const detalhe = util(v("TIPO_APOSENTADORIA")) ?? util(v("TIPO_PENSAO"));
      const atual = servidores.get(id);
      if (!atual) {
        servidores.set(id, {
          id, base, nome,
          cpf: util(v("CPF")),
          matricula: util(v("MATRICULA")),
          cargo: cargo ?? funcao,
          orgao,
          situacao: util(v("SITUACAO_VINCULO")),
          vinculo: tipo,
          detalhe,
          uf: util(v("UF_EXERCICIO")),
        });
      } else {
        // Mesmo servidor em outra linha (ex.: cargo efetivo + função comissionada): completa o que faltar
        atual.cargo ??= cargo ?? funcao;
        atual.orgao ??= orgao;
        atual.detalhe ??= detalhe;
        atual.uf ??= util(v("UF_EXERCICIO"));
        if (tipo === "Cargo" || tipo === "Militares") { atual.vinculo = tipo; atual.situacao = util(v("SITUACAO_VINCULO")) ?? atual.situacao; }
      }
    }
    console.error(`${arquivo}: ${n} linhas válidas (${(statSync(arquivo).size / 1e6).toFixed(0)} MB)`);
  }

  // Rótulos finais de exibição
  for (const s of servidores.values()) {
    const pensao = ehPensao(s.vinculo);
    s.cpf = s.cpf && s.cpf.includes("*") ? s.cpf : null; // nunca guarda CPF sem máscara
    if (s.cargo && pensao) s.cargo = `Pensão — cargo do instituidor: ${s.cargo}`;
    s.vinculo = [(s.vinculo && VINCULOS[s.vinculo]) || s.vinculo, s.detalhe && pensao ? s.detalhe : null].filter(Boolean).join(" · ") || null;
    delete s.detalhe;
  }
  console.error(`Federal: ${servidores.size} pessoas | descartados (sigilosos/sem id): ${descartados}`);
  return servidores;
}
