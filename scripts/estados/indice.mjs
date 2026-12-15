// Leitura das folhas estaduais e municipais baixadas por baixar.mjs, para o índice estático (scripts/gerar-indice.mjs).
// Cada fonte tem um adaptador que converte suas colunas para um registro comum; valores em centavos.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { campos } from "../csv.mjs";
import { FONTES } from "./fontes.mjs";

/** Número em formato brasileiro ("9.756,12") ou com ponto decimal ("1893.21", "23076.7600") -> centavos.
 *  Com vírgula, é formato brasileiro; sem vírgula, o ponto é decimal (SC mistura os dois). */
function centavos(v) {
  if (v == null) return 0;
  let s = String(v).trim();
  if (!s || s === "NA") return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

const limpo = (v) => {
  const s = v?.replace(/\s+/g, " ").trim();
  return s && s !== "NA" && s !== "INF. SIGILOSA" && s !== "0" ? s : null;
};

/** Nome sem acentos, maiúsculo (igual ao normalizarNome da API) */
const normalizar = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** Id estável entre atualizações: hash da chave do vínculo (cabe em 52 bits, seguro como número JS) */
export const idDe = (chave) => parseInt(createHash("sha1").update(chave).digest("hex").slice(0, 13), 16);

const titulo = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : null);

/**
 * Adaptadores: recebem a função v(coluna) de uma linha e devolvem o registro comum,
 * ou null para descartar. "completo" calcula outros descontos pelo resíduo, para que
 * créditos − descontos feche exatamente no líquido publicado.
 */
const ADAPTADORES = {
  MG: (v) => {
    const cargoEf = limpo(v("cargo_efetivo"));
    const comissao = limpo(v("cargo_comissao"));
    const jetonsEstatais = ["bdmg", "cemig", "codemig", "cohab", "copasa", "emater", "epamig", "funpemg", "gasmig", "mgi", "mgs", "prodemge", "prominas", "emip", "codemge", "emc"]
      .reduce((s, k) => s + centavos(v(k)), 0);
    return {
      chave: `MG|${v("masp")?.trim()}|${v("numero_admissao")?.trim()}`,
      nome: v("nome"),
      cpf: v("cpf"),
      matricula: limpo(v("masp")),
      cargo: cargoEf && comissao ? `${cargoEf} · em comissão: ${comissao}` : cargoEf ?? comissao,
      orgao: limpo(v("orgao_exercicio")) ?? limpo(v("orgao_origem")),
      situacao: titulo(limpo(v("situacao_servidor"))),
      vinculo: comissao && !cargoEf ? "Cargo em comissão" : null,
      bruto: centavos(v("remuneracao")),
      ferias: centavos(v("ferias")) + centavos(v("ferias_premio")),
      natalina: centavos(v("decimo_terceiro")),
      eventuais: centavos(v("premio")) + centavos(v("eventual")),
      // Conferido em 626 mil linhas: o líquido de MG inclui verba indenizatória e jetons do Estado,
      // mas não os jetons de empresas estatais (pagos pelas próprias empresas)
      indeniz_liquido: centavos(v("verba_indenizatoria")) + centavos(v("jetons")),
      indenizacoes: jetonsEstatais,
      abate_teto: centavos(v("abate_teto")),
      irrf: centavos(v("imposto_renda")),
      previdencia: centavos(v("previdencia")),
      liquido: centavos(v("remuneracao_liquida")),
    };
  },
  PE: (v, tipo) => {
    const categoria = limpo(v("r_categoria"));
    const pensao = /PENSION/i.test(categoria ?? "");
    return {
      chave: `PE|${v("r_matricula")?.trim()}`,
      nome: v("r_nome"),
      cpf: v("r_cpf"),
      matricula: limpo(v("r_matricula")),
      cargo: limpo(v("r_cargo")) ?? limpo(v("r_funcao")),
      orgao: limpo(v("r_instituicao")),
      situacao: tipo === "ativos" ? "Ativo" : pensao ? "Pensionista" : "Inativo",
      vinculo: titulo(categoria),
      bruto: centavos(v("r_remuneracao")),
      ferias: centavos(v("r_ferias")),
      natalina: centavos(v("r_natalina")),
      // r_total_vantagens tem créditos não detalhados nas demais colunas: entram como eventuais
      eventuais: centavos(v("r_total_vantagens")) - centavos(v("r_remuneracao")) - centavos(v("r_ferias")) - centavos(v("r_natalina")),
      indeniz_liquido: 0,
      indenizacoes: centavos(v("r_outros_creditos")),
      abate_teto: centavos(v("r_desconto_excedente")),
      irrf: centavos(v("r_imposto_renda")),
      previdencia: centavos(v("r_descontos_previdencia")),
      liquido: centavos(v("r_valor_liquido")),
    };
  },
  // SC publica só o valor bruto e não tem matrícula: o vínculo é identificado por nome + CPF mascarado + cargo
  SC: (v, tipo) => ({
    chave: `SC|${normalizar(v("Nome") ?? "")}|${v("CPF")}|${normalizar(v("Cargo") ?? "")}`,
    nome: v("Nome"),
    cpf: v("CPF"),
    matricula: null,
    cargo: limpo(v("Cargo")),
    orgao: limpo(v("OrgaoExercicio"))?.replace(/^\d+\s*-\s*/, "") ?? null,
    situacao: titulo(limpo(v("Situacao"))) ?? (tipo === "ativos" ? "Ativo" : "Inativo"),
    vinculo: titulo(limpo(v("RegimeTrabalho"))),
    bruto: centavos(v("ValorBruto")),
    ferias: 0, natalina: 0, eventuais: 0, indeniz_liquido: 0, indenizacoes: 0, abate_teto: 0, irrf: 0, previdencia: 0,
    liquido: null,
  }),
  // Ceará: sem CPF e sem matrícula; vínculo = nome + órgão + cargo. Líquido publicado; descontos sem detalhamento
  CE: (v) => ({
    chave: `CE|${normalizar(v("nome") ?? "")}|${v("orgao")?.trim()}|${normalizar(v("cargo") ?? "")}`,
    nome: v("nome"),
    cpf: null,
    matricula: null,
    cargo: limpo(v("cargo")),
    orgao: limpo(v("orgao")),
    situacao: limpo(v("situacao")),
    vinculo: null,
    bruto: centavos(v("bruto")),
    ferias: 0, natalina: 0, eventuais: 0, indeniz_liquido: 0, abate_teto: 0, irrf: 0, previdencia: 0,
    // Diárias são pagas à parte do salário
    indenizacoes: centavos(v("diarias")),
    liquido: centavos(v("liquido")),
  }),
  // Prefeitura de Fortaleza: sem CPF; vínculo = nome + órgão + cargo + data de admissão
  "CE-FOR": (v) => ({
    chave: `CE-FOR|${normalizar(v("04-SERVIDOR") ?? "")}|${v("03-ORGAO/ENTIDADE")?.trim()}|${normalizar(v("15-CARGO") ?? "")}|${v("09 - DATA DE ADMISSAO")?.trim()}`,
    nome: v("04-SERVIDOR"),
    cpf: null,
    matricula: null,
    cargo: limpo(v("15-CARGO")),
    orgao: orgaoFortaleza(limpo(v("03-ORGAO/ENTIDADE"))),
    situacao: limpo(v("11-SITUACAO FUNCIONAL")),
    vinculo: limpo(v("05-TIPO DE VINCULO")),
    bruto: centavos(v("18-PROVENTOS")),
    ferias: 0, natalina: 0, eventuais: 0, indeniz_liquido: 0, indenizacoes: 0, abate_teto: 0, irrf: 0, previdencia: 0,
    liquido: centavos(v("20-LIQUIDO")),
  }),
};

/** Siglas mais comuns da folha de Fortaleza, por extenso (as demais ficam como publicadas) */
const ORGAOS_FORTALEZA = {
  "S M E": "Secretaria Municipal da Educação (SME)",
  "S M S": "Secretaria Municipal da Saúde (SMS)",
  "SMS ACS": "Secretaria Municipal da Saúde — Agentes Comunitários (SMS)",
  "I J F": "Instituto Dr. José Frota (IJF)",
  "G M F": "Guarda Municipal de Fortaleza (GMF)",
  "IMPARH": "Instituto Municipal de Desenvolvimento de Recursos Humanos (IMPARH)",
  "SEGOV": "Secretaria Municipal de Governo (SEGOV)",
};
function orgaoFortaleza(sigla) {
  return sigla ? ORGAOS_FORTALEZA[sigla] ?? sigla : null;
}

/** Ordem dos valores mensais gravados no índice (centavos; liquido = null quando a fonte não publica) */
export const CAMPOS_MES = ["bruto", "ferias", "natalina", "eventuais", "indeniz_liquido", "indenizacoes", "abate_teto", "irrf", "previdencia", "outros_descontos", "liquido"];
const SOMADOS = CAMPOS_MES.filter((c) => c !== "outros_descontos");

/**
 * Lê todas as fontes locais. Devolve as pessoas (id estável -> cadastro do mês mais recente)
 * com a remuneração por mês: meses[AAAAMM] = valores na ordem de CAMPOS_MES.
 */
export async function lerLocais() {
  const pessoas = new Map();
  const mesesPorFonte = {};
  let descartados = 0;

  for (const uf of Object.keys(FONTES)) {
    const pasta = join("dados-brutos", "estados", uf);
    if (!existsSync(pasta)) continue;
    // Ordem crescente de mês: o cadastro final reflete o mês mais recente
    const arquivos = readdirSync(pasta).filter((n) => /^\d{6}_\w+?_.+\.csv$/.test(n)).sort();
    for (const nomeArq of arquivos) {
      const [, mes, tipo] = nomeArq.match(/^(\d{6})_([a-z]+)_/);
      (mesesPorFonte[uf] ??= new Set()).add(mes);
      const leitor = createInterface({ input: createReadStream(join(pasta, nomeArq), { encoding: FONTES[uf].encoding }), crlfDelay: Infinity });
      let cab = null;
      let n = 0;
      for await (const bruta of leitor) {
        const linha = bruta.replace(/^\uFEFF/, "");
        if (!linha.trim()) continue;
        const c = campos(linha, FONTES[uf].separador ?? ";");
        if (!cab) {
          // Fontes sem cabeçalho (CE) declaram os nomes das colunas; a primeira linha já é dado
          if (FONTES[uf].cabecalho) cab = Object.fromEntries(FONTES[uf].cabecalho.map((k, i) => [k, i]));
          else { cab = Object.fromEntries(c.map((k, i) => [k.trim(), i])); continue; }
        }
        const r = ADAPTADORES[uf]((k) => c[cab[k]], tipo);
        const nome = r?.nome ? normalizar(r.nome) : "";
        if (!nome || /SIGILOS/.test(nome) || nome.split(" ").length < 2) { descartados++; continue; }
        const id = idDe(r.chave);
        const anterior = pessoas.get(id);
        const p = {
          uf, nome,
          cpf: r.cpf?.includes("*") ? r.cpf.trim() : null, // nunca guarda CPF sem máscara
          matricula: r.matricula, cargo: r.cargo, orgao: r.orgao, situacao: r.situacao, vinculo: r.vinculo,
          meses: anterior?.meses ?? {},
        };
        pessoas.set(id, p);
        // Mais de uma linha no mesmo mês para o mesmo vínculo: soma
        const a = p.meses[mes];
        if (!a) p.meses[mes] = SOMADOS.map((k) => r[k]);
        else SOMADOS.forEach((k, i) => { a[i] = a[i] == null || r[k] == null ? null : a[i] + r[k]; });
        n++;
      }
      console.error(`${uf} ${nomeArq}: ${n} linhas`);
    }
  }

  // Outros descontos = resíduo entre créditos, descontos conhecidos e o líquido publicado
  const fechaMal = {};
  for (const p of pessoas.values()) {
    for (const [mes, v] of Object.entries(p.meses)) {
      const m = Object.fromEntries(SOMADOS.map((k, i) => [k, v[i]]));
      let outros = null;
      if (m.liquido != null) {
        const resto = m.bruto + m.ferias + m.natalina + m.eventuais + m.indeniz_liquido - m.abate_teto - m.irrf - m.previdencia - m.liquido;
        outros = Math.max(0, resto);
        if (resto < -1) fechaMal[p.uf] = (fechaMal[p.uf] ?? 0) + 1;
      }
      p.meses[mes] = CAMPOS_MES.map((k) => (k === "outros_descontos" ? outros : m[k]));
    }
  }

  const meses = Object.fromEntries(Object.entries(mesesPorFonte).map(([uf, s]) => [uf, [...s].sort()]));
  console.error(`Locais: ${pessoas.size} vínculos, ${descartados} linhas descartadas. Meses: ${JSON.stringify(meses)}`);
  console.error(`Meses em que o líquido publicado supera créditos − descontos: ${JSON.stringify(fechaMal)}`);
  return { pessoas, meses };
}
