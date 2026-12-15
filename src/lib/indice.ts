// Busca por nome e fichas de estados e municípios, feitas no navegador sobre o índice estático
// gerado por scripts/gerar-indice.mjs e publicado em /indice/v/<versão>/ (sem servidor e sem banco).
import {
  COBERTURA_DIRETORIO, ESFERA_ESTADOS, ESFERA_MUNICIPIOS, ESFERA_UNIAO, ESTADOS_AUTOMATICOS,
} from "../data/entes";
import type { Cobertura, Grupo, MesRemuneracao, RespostaBusca, RespostaFicha, ServidorResumo } from "./tipos";

export const POR_PAGINA = 15;
// Conectivos não ajudam a distinguir nomes e impedem achar "Maria Souza" em "Maria de Souza"
const IGNORAR = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);
// Mesma ordem de esfera usada na geração (pos * 8 + esfera * 2 + primeiro)
const ESFERAS: Grupo[] = ["uniao", "estados", "municipios"];
// Termos muito curtos casariam com milhares de palavras
const MAX_ARQUIVOS_POR_TERMO = 40;

interface Meta {
  versao: string;
  geradoEm: string;
  total: number;
  bloco: number;
  baldes: number;
  prefixos: string[];
  federal: { total: number };
  locais: { total: number; porFonte: Record<string, number>; meses: Record<string, string[]> };
}
type Registro = [string, string, string, string | null, string | null, string | null, string | null, string | null, string | null, string | null];
type Ficha = [string, string, string | null, string | null, string | null, string | null, string | null, string | null, Record<string, (number | null)[]>];

export const normalizarNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();

// ---- Carregamento com cache em memória (cada arquivo é baixado uma vez por visita) ----
let metaP: Promise<Meta> | null = null;
const arquivos = new Map<string, Promise<unknown>>();

async function baixar<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(r.status === 404 ? "O índice foi atualizado. Recarregue a página." : "Não foi possível carregar o índice agora.");
  return r.json() as Promise<T>;
}

export function carregarMeta(): Promise<Meta> {
  metaP ??= baixar<{ versao: string }>("/indice/atual.json", { cache: "no-cache" })
    .then(({ versao }) => baixar<Meta>(`/indice/v/${versao}/meta.json`))
    .catch((e) => { metaP = null; throw e; });
  return metaP;
}

async function arquivo<T>(caminho: string): Promise<T> {
  const m = await carregarMeta();
  let p = arquivos.get(caminho);
  if (!p) {
    p = baixar<T>(`/indice/v/${m.versao}/${caminho}`);
    p.catch(() => arquivos.delete(caminho));
    arquivos.set(caminho, p);
  }
  return p as Promise<T>;
}

// ---- Busca ----
/** Posições (já ordenadas para exibição) de cada grupo que casam com todos os termos */
type Candidatos = Record<Grupo, number[]>;
const consultas = new Map<string, Promise<Candidatos>>();

/** Soma as posições de uma palavra (lista em delta) ao mapa pos -> bits */
function acumular(pos: Map<number, number>, deltas: number[]) {
  let v = 0;
  for (const d of deltas) {
    v += d;
    const p = v >> 3; // v cabe em 32 bits (até ~268 milhões de registros)
    pos.set(p, (pos.get(p) ?? 0) | (v & 7));
  }
}

/**
 * Posições de um termo: pos -> bits (esfera e "é o primeiro nome").
 * Palavra exata primeiro (um arquivo); se ela não existir, aceita palavras que começam com o termo
 * (nome abreviado ou digitado pela metade).
 */
async function posicoesDoTermo(termo: string): Promise<Map<number, number>> {
  const m = await carregarMeta();
  const pos = new Map<number, number>();
  // O arquivo que guarda a palavra é o de prefixo mais longo que ela contém
  const dono = m.prefixos.filter((k) => termo.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  if (dono) {
    const exata = (await arquivo<Record<string, number[]>>(`p/${dono}.json`))[termo];
    if (exata) {
      acumular(pos, exata);
      return pos;
    }
  }
  const chaves = m.prefixos.filter((k) => k.startsWith(termo) || termo.startsWith(k));
  if (chaves.length > MAX_ARQUIVOS_POR_TERMO) throw new Error(`“${termo}” é curto demais. Digite o nome completo.`);
  const partes = await Promise.all(chaves.map((k) => arquivo<Record<string, number[]>>(`p/${k}.json`)));
  for (const parte of partes) {
    for (const [palavra, deltas] of Object.entries(parte)) if (palavra.startsWith(termo)) acumular(pos, deltas);
  }
  return pos;
}

function candidatos(q: string): Promise<Candidatos> {
  const termos = [...new Set(normalizarNome(q).split(" ").filter((t) => t.length > 1 && !IGNORAR.has(t)))];
  const chave = termos.join(" ");
  let p = consultas.get(chave);
  if (p) return p;
  p = (async () => {
    const vazio: Candidatos = { uniao: [], estados: [], municipios: [] };
    if (!termos.length) return vazio;
    const listas = await Promise.all(termos.map(posicoesDoTermo));
    const [primeiroTermo] = listas;
    // Intersecção partindo da menor lista
    const ordem = [...listas].sort((a, b) => a.size - b.size);
    const grupos: Record<Grupo, [number, number][]> = { uniao: [], estados: [], municipios: [] };
    for (const [pos, bits] of ordem[0]) {
      if (!ordem.every((l) => l.has(pos))) continue;
      const esfera = ESFERAS[(bits >> 1) & 3] ?? "uniao";
      // Quem tem a primeira palavra buscada como primeiro nome vem antes; depois, ordem alfabética
      const primeiro = (primeiroTermo.get(pos) ?? 0) & 1;
      grupos[esfera].push([primeiro ? 0 : 1, pos]);
    }
    for (const g of ESFERAS) grupos[g].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return Object.fromEntries(ESFERAS.map((g) => [g, grupos[g].map(([, pos]) => pos)])) as Candidatos;
  })();
  p.catch(() => consultas.delete(chave));
  consultas.set(chave, p);
  return p;
}

function resumoDe(r: Registro): ServidorResumo {
  const [f, id, nome, cpf, cargo, orgao, situacao, vinculo, uf, matricula] = r;
  if (f === "F") {
    return {
      fonte: "federal", ente: "União", id, nome, cpf, cargo, orgao, orgaoSigla: null, uf, situacao, vinculo, matricula,
      urlFonte: `https://portaldatransparencia.gov.br/servidores/${id}`,
    };
  }
  const est = ESTADOS_AUTOMATICOS[f];
  return {
    fonte: est?.esfera === "municipal" ? "municipal" : "estadual",
    ente: est?.nome ?? f,
    id, nome, cpf, cargo, orgao, orgaoSigla: null,
    uf: est?.uf ?? uf, situacao, vinculo, matricula,
    urlFonte: est?.portal ?? "",
  };
}

async function registros(posicoes: number[]): Promise<ServidorResumo[]> {
  const m = await carregarMeta();
  const blocos = [...new Set(posicoes.map((p) => Math.floor(p / m.bloco)))];
  const dados = new Map(await Promise.all(blocos.map(async (b) => [b, await arquivo<Registro[]>(`r/${b}.json`)] as const)));
  return posicoes.map((p) => resumoDe(dados.get(Math.floor(p / m.bloco))![p % m.bloco]));
}

const fmt = (n: number) => n.toLocaleString("pt-BR");

/** Busca por nome. Sem grupo: primeira página de todos os grupos; com grupo: a página pedida daquele grupo. */
export async function buscarPorNome(q: string, pagina = 1, grupo: Grupo | null = null): Promise<RespostaBusca> {
  const [m, c] = await Promise.all([carregarMeta(), candidatos(q)]);
  const consultados = grupo ? [grupo] : ESFERAS;
  const fatias = consultados.map((g) => c[g].slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA));
  const resultados = await registros(fatias.flat());
  const meses = Object.values(m.locais.meses).flat().sort();
  const cobertura: Cobertura[] = [
    { esfera: ESFERA_UNIAO, status: "consultado", detalhe: `${fmt(c.uniao.length)} registro(s) entre ${fmt(m.federal.total)} servidores, militares, aposentados e pensionistas.` },
    { esfera: ESFERA_ESTADOS, status: "consultado", detalhe: `${fmt(c.estados.length)} registro(s) nas folhas estaduais (até ${meses.length ? meses.at(-1)!.replace(/(\d{4})(\d\d)/, "$2/$1") : "—"}).` },
    { esfera: ESFERA_MUNICIPIOS, status: "consultado", detalhe: `${fmt(c.municipios.length)} registro(s) nas folhas municipais.` },
    ...COBERTURA_DIRETORIO,
  ];
  return {
    consulta: { tipo: "nome", termo: q, pagina, grupo },
    resultados,
    grupos: Object.fromEntries(consultados.map((g) => [g, { temMais: c[g].length > pagina * POR_PAGINA, total: c[g].length }])),
    cobertura,
  };
}

// ---- Fichas de estados e municípios ----
const r = (v: number | null | undefined) => (v ?? 0) / 100;

export async function fichaLocal(id: string): Promise<RespostaFicha | null> {
  const m = await carregarMeta();
  // Ids são inteiros de até 52 bits: o resto da divisão é exato em número JS
  const balde = await arquivo<Record<string, Ficha>>(`f/${Number(id) % m.baldes}.json`);
  const dado = balde[id];
  if (!dado) return null;
  const [codigo, nome, cpf, cargo, orgao, situacao, vinculo, matricula, meses] = dado;
  const est = ESTADOS_AUTOMATICOS[codigo];
  const servidor = resumoDe([codigo, id, nome, cpf, cargo, orgao, situacao, vinculo, est?.uf ?? null, matricula]);
  return {
    servidor,
    // Ordem dos valores: CAMPOS_MES em scripts/estados/indice.mjs
    meses: Object.entries(meses).sort(([a], [b]) => a.localeCompare(b)).map(
      ([mes, v]): MesRemuneracao => ({
        mes,
        bruto: r(v[0]), ferias: r(v[1]), gratificacaoNatalina: r(v[2]), eventuais: r(v[3]),
        indenizacoesNoLiquido: r(v[4]), indenizatorias: r(v[5]), abateTeto: r(v[6]), irrf: r(v[7]),
        previdencia: r(v[8]), outrasDeducoes: r(v[9]), liquido: r(v[10]),
        jetons: 0, honorarios: 0, rubricas: [],
      }),
    ),
    consultadoEm: m.geradoEm,
    detalhamento: est?.detalhamento ?? "completo",
    fonteNome: est?.fonteNome ?? "Portal de dados abertos",
  };
}
