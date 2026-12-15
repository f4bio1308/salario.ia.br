// Contratos de dados entre a API (functions/) e o site.

/** federal: União (API do Portal da Transparência); estadual: índice próprio a partir dos dados abertos dos estados */
export type Fonte = "federal" | "estadual" | "municipal";
export type Grupo = "uniao" | "estados" | "municipios";

export interface ServidorResumo {
  fonte: Fonte;
  /** "União" ou o nome do estado */
  ente: string;
  /** Identificador do servidor na fonte de origem */
  id: string;
  nome: string;
  /** CPF sempre mascarado (***.123.456-**) */
  cpf: string | null;
  cargo: string | null;
  orgao: string | null;
  orgaoSigla: string | null;
  uf: string | null;
  situacao: string | null;
  vinculo: string | null;
  matricula: string | null;
  urlFonte: string;
}

export interface Cobertura {
  esfera: string;
  status: "consultado" | "indisponivel" | "diretorio";
  detalhe: string;
}

export interface RespostaBusca {
  consulta: { tipo: "nome" | "cpf"; termo: string; pagina: number; grupo: Grupo | null };
  resultados: ServidorResumo[];
  /** Há mais páginas em cada grupo consultado */
  grupos: Partial<Record<Grupo, { temMais: boolean; total?: number }>>;
  cobertura: Cobertura[];
}

export interface Rubrica {
  descricao: string;
  valor: number;
}

export interface MesRemuneracao {
  /** AAAAMM */
  mes: string;
  bruto: number;
  gratificacaoNatalina: number;
  ferias: number;
  eventuais: number;
  /** Indenizações que a fonte SOMA ao líquido (ex.: MG). As da União ficam em "indenizatorias", à parte */
  indenizacoesNoLiquido: number;
  /** Pagas à parte: a fonte não as inclui no líquido */
  indenizatorias: number;
  irrf: number;
  previdencia: number;
  outrasDeducoes: number;
  abateTeto: number;
  liquido: number;
  jetons: number;
  honorarios: number;
  rubricas: Rubrica[];
}

export interface RespostaFicha {
  servidor: ServidorResumo;
  meses: MesRemuneracao[];
  consultadoEm: string;
  /** completo: até o líquido; bruto: a fonte só publica o valor bruto (ex.: SC) */
  detalhamento: "completo" | "bruto";
  /** Nome da fonte oficial para exibição */
  fonteNome: string;
}

export interface ErroApi {
  erro: string;
  codigo: "sem_chave" | "invalido" | "fonte_fora" | "limite" | "nao_encontrado";
}
