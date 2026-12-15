// Cliente da API de Dados do Portal da Transparência (Poder Executivo Federal).
// Documentação: https://api.portaldatransparencia.gov.br/swagger-ui/index.html
import { mascararCpf, paraNumero, somenteDigitos } from "../lib/formatos";
import type { MesRemuneracao, ServidorResumo } from "../lib/tipos";

const BASE = "https://api.portaldatransparencia.gov.br/api-de-dados";
const PORTAL = "https://portaldatransparencia.gov.br/servidores";
/** Tempo de cache das respostas da fonte (12 h) — a folha é mensal */
const CACHE_SEGUNDOS = 60 * 60 * 12;

export class ErroFonte extends Error {
  constructor(public codigo: "sem_chave" | "fonte_fora" | "limite" | "nao_encontrado", mensagem: string) {
    super(mensagem);
  }
}

type Json = any; // respostas da fonte são normalizadas logo após a leitura

/** GET na API federal com cache no edge da Cloudflare (quando disponível). */
async function obter(caminho: string, params: Record<string, string | number>, chave: string | undefined): Promise<Json> {
  if (!chave) throw new ErroFonte("sem_chave", "A chave da API do Portal da Transparência não está configurada.");
  const url = new URL(BASE + caminho);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  // A chave não faz parte da URL, então a chave de cache não a expõe
  const cache: Cache | undefined = (globalThis as any).caches?.default;
  const chaveCache = new Request(url.toString());
  const emCache = await cache?.match(chaveCache);
  if (emCache) return emCache.json();

  const r = await fetch(url, { headers: { "chave-api-dados": chave, accept: "application/json" } });
  if (r.status === 401 || r.status === 403) throw new ErroFonte("sem_chave", "A chave da API foi recusada pela fonte.");
  if (r.status === 429) throw new ErroFonte("limite", "Limite de consultas da fonte atingido. Tente em um minuto.");
  if (r.status === 404) throw new ErroFonte("nao_encontrado", "Registro não encontrado na fonte.");
  if (!r.ok) throw new ErroFonte("fonte_fora", `A fonte respondeu com erro (${r.status}).`);

  const corpo = await r.text();
  if (cache) {
    const resposta = new Response(corpo, {
      headers: { "content-type": "application/json", "cache-control": `max-age=${CACHE_SEGUNDOS}` },
    });
    await cache.put(chaveCache, resposta);
  }
  return corpo ? JSON.parse(corpo) : null;
}

/** Converte um CadastroServidorDTO (ou ServidorRemuneracaoDTO) no formato do site. */
function normalizarServidor(item: Json): ServidorResumo {
  const s = item.servidor ?? item;
  const id = String(s.idServidorAposentadoPensionista ?? s.id);
  const fichas = [
    ["Cargo efetivo", item.fichasCargoEfetivo, "cargo"],
    ["Função ou cargo de confiança", item.fichasFuncao, "funcao"],
    ["Militar", item.fichasMilitar, "cargo"],
    ["Aposentado", item.fichasAposentadoria, "cargo"],
    ["Militar reformado", item.fichasReformado, "cargo"],
    ["Pensionista", item.fichasPensaoCivil, "cargo"],
    ["Pensionista militar", item.fichasPensaoMilitar, "cargo"],
    ["Outras situações", item.fichasDemaisSituacoes, "cargo"],
  ] as const;
  const ficha = fichas.find(([, lista]) => Array.isArray(lista) && lista.length > 0);
  const dados = ficha ? (ficha[1] as Json[])[0] : null;
  const cargo = dados?.[ficha![2]] || s.funcao?.descricaoFuncaoCargo || null;
  const orgao = s.orgaoServidorExercicio?.nome || s.orgaoServidorLotacao?.nome || dados?.orgaoExercicio || dados?.orgao || null;
  const sigla = s.orgaoServidorExercicio?.sigla || s.orgaoServidorLotacao?.sigla || null;

  // Nunca repassa CPF completo: se a fonte trouxer dígitos aparentes, mascara de novo
  const cpfFonte: string | undefined = s.pessoa?.cpfFormatado;
  const cpf = cpfFonte ? (somenteDigitos(cpfFonte).length === 11 ? mascararCpf(cpfFonte) : cpfFonte) : null;

  return {
    fonte: "federal",
    ente: "União",
    id,
    nome: s.pessoa?.nome ?? dados?.nome ?? "Nome não informado",
    cpf,
    cargo: cargo && String(cargo).trim() ? String(cargo).trim() : null,
    orgao,
    orgaoSigla: sigla,
    uf: s.estadoExercicio?.sigla || dados?.ufExercicio || null,
    situacao: s.situacao || dados?.situacaoServidor || null,
    vinculo: ficha?.[0] ?? s.tipoServidor ?? null,
    matricula: s.codigoMatriculaFormatado || dados?.matriculaDescaracterizada || null,
    urlFonte: `${PORTAL}/${id}`,
  };
}

export async function buscarServidores(
  termo: { nome?: string; cpf?: string },
  pagina: number,
  chave: string | undefined,
): Promise<ServidorResumo[]> {
  const params: Record<string, string | number> = { pagina };
  if (termo.cpf) params.cpf = somenteDigitos(termo.cpf);
  if (termo.nome) params.nome = termo.nome.trim().toUpperCase();

  let lista: Json[] = (await obter("/servidores", params, chave)) ?? [];
  // Os nomes na base federal costumam estar sem acento: tenta de novo sem acentos
  if (!lista.length && termo.nome && /[^\x00-\x7F]/.test(termo.nome)) {
    params.nome = termo.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
    lista = (await obter("/servidores", params, chave)) ?? [];
  }
  return lista.map(normalizarServidor);
}

export async function obterServidor(id: string, chave: string | undefined): Promise<ServidorResumo> {
  const item = await obter(`/servidores/${encodeURIComponent(id)}`, {}, chave);
  if (!item) throw new ErroFonte("nao_encontrado", "Servidor não encontrado na fonte.");
  return normalizarServidor(item);
}

/** Lista os últimos `quantidade` meses (AAAAMM), a partir do mês anterior ao atual (horário de Brasília). */
export function ultimosMeses(quantidade: number, agora = new Date()): string[] {
  const brasilia = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  let ano = brasilia.getUTCFullYear();
  let mes = brasilia.getUTCMonth(); // mês anterior (0-based do atual = 1-based do anterior)
  const meses: string[] = [];
  for (let i = 0; i < quantidade; i++) {
    if (mes === 0) { mes = 12; ano--; }
    meses.push(`${ano}${String(mes).padStart(2, "0")}`);
    mes--;
  }
  return meses;
}

function normalizarMes(mes: string, entradas: Json[]): MesRemuneracao | null {
  const total: MesRemuneracao = {
    mes, bruto: 0, gratificacaoNatalina: 0, ferias: 0, eventuais: 0, indenizacoesNoLiquido: 0, indenizatorias: 0,
    irrf: 0, previdencia: 0, outrasDeducoes: 0, abateTeto: 0, liquido: 0, jetons: 0, honorarios: 0, rubricas: [],
  };
  let algumValor = false;
  for (const item of entradas) {
    for (const r of item.remuneracoesDTO ?? []) {
      if (r.existeValorMes === false) continue;
      algumValor = true;
      total.bruto += paraNumero(r.remuneracaoBasicaBruta);
      total.gratificacaoNatalina += paraNumero(r.gratificacaoNatalina);
      total.ferias += paraNumero(r.ferias);
      total.eventuais += paraNumero(r.outrasRemuneracoesEventuais);
      total.indenizatorias += paraNumero(r.verbasIndenizatorias) ||
        paraNumero(r.verbasIndenizatoriasCivil) + paraNumero(r.verbasIndenizatoriasMilitar) + paraNumero(r.verbasIndenizatoriasReferentesPDV);
      total.irrf += Math.abs(paraNumero(r.impostoRetidoNaFonte));
      total.previdencia += Math.abs(paraNumero(r.previdenciaOficial));
      total.outrasDeducoes += Math.abs(paraNumero(r.outrasDeducoesObrigatorias)) + Math.abs(paraNumero(r.pensaoMilitar)) +
        Math.abs(paraNumero(r.fundoSaude)) + Math.abs(paraNumero(r.taxaOcupacaoImovelFuncional));
      total.abateTeto += Math.abs(paraNumero(r.abateRemuneracaoBasicaBruta)) + Math.abs(paraNumero(r.abateGratificacaoNatalina));
      total.liquido += paraNumero(r.valorTotalRemuneracaoAposDeducoes);
      total.jetons += paraNumero(r.valorTotalJetons);
      total.honorarios += paraNumero(r.valorTotalHonorariosAdvocaticios);
      for (const rb of r.rubricas ?? []) {
        if (rb?.descricao) total.rubricas.push({ descricao: String(rb.descricao), valor: paraNumero(rb.valor) });
      }
    }
  }
  return algumValor ? total : null;
}

/** Busca o histórico de remuneração, com poucas requisições simultâneas para respeitar o limite da fonte. */
export async function historicoRemuneracao(id: string, quantidade: number, chave: string | undefined): Promise<MesRemuneracao[]> {
  const meses = ultimosMeses(quantidade);
  const resultado: (MesRemuneracao | null)[] = new Array(meses.length).fill(null);
  const LOTE = 4;
  for (let i = 0; i < meses.length; i += LOTE) {
    await Promise.all(
      meses.slice(i, i + LOTE).map(async (mes, j) => {
        try {
          const dados = await obter("/servidores/remuneracao", { id, mesAno: mes, pagina: 1 }, chave);
          resultado[i + j] = normalizarMes(mes, Array.isArray(dados) ? dados : []);
        } catch (e) {
          // Um mês sem dados (404) não invalida o histórico; outros erros sobem
          if (!(e instanceof ErroFonte && e.codigo === "nao_encontrado")) throw e;
        }
      }),
    );
  }
  return resultado.filter((m): m is MesRemuneracao => m !== null).reverse(); // ordem cronológica
}
