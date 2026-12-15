// Diretório curado dos entes federativos e seus portais de remuneração.
// Endereços conferidos em 14/12/2026. Municípios: public/dados/municipios.json (scripts/gerar-diretorio.mjs).

export interface Portal {
  nome: string;
  url: string;
  nota?: string;
}

export interface Estado {
  uf: string;
  nome: string;
  regiao: "Norte" | "Nordeste" | "Centro-Oeste" | "Sudeste" | "Sul";
  transparencia: string;
  /** Tribunal de Contas do Estado */
  tce: string;
  /** Tribunal de Contas dos Municípios, onde existe */
  tcm?: string;
}

export const UNIAO: { grupo: string; portais: Portal[] }[] = [
  {
    grupo: "Executivo",
    portais: [
      { nome: "Portal da Transparência — servidores civis e militares", url: "https://portaldatransparencia.gov.br/servidores", nota: "Consultado automaticamente por este site" },
    ],
  },
  {
    grupo: "Legislativo",
    portais: [
      { nome: "Câmara dos Deputados", url: "https://www.camara.leg.br/transparencia" },
      { nome: "Senado Federal", url: "https://www12.senado.leg.br/transparencia" },
      { nome: "Tribunal de Contas da União", url: "https://portal.tcu.gov.br/transparencia-e-prestacao-de-contas" },
    ],
  },
  {
    grupo: "Judiciário",
    portais: [
      { nome: "CNJ — remuneração de magistrados de todos os tribunais", url: "https://www.cnj.jus.br/transparencia-cnj/remuneracao-dos-magistrados/" },
      { nome: "Supremo Tribunal Federal", url: "https://transparencia.stf.jus.br" },
    ],
  },
  {
    grupo: "Ministério Público",
    portais: [
      { nome: "CNMP — portal de transparência de todos os MPs", url: "https://www.cnmp.mp.br/portal/transparencia" },
      { nome: "Ministério Público Federal", url: "https://transparencia.mpf.mp.br" },
    ],
  },
];

export const ESTADOS: Estado[] = [
  { uf: "AC", nome: "Acre", regiao: "Norte", transparencia: "https://transparencia.ac.gov.br", tce: "https://www.tceac.tc.br" },
  { uf: "AL", nome: "Alagoas", regiao: "Nordeste", transparencia: "https://transparencia.al.gov.br", tce: "https://www.tceal.tc.br" },
  { uf: "AP", nome: "Amapá", regiao: "Norte", transparencia: "https://transparencia.ap.gov.br", tce: "https://www.tce.ap.gov.br" },
  { uf: "AM", nome: "Amazonas", regiao: "Norte", transparencia: "https://transparencia.am.gov.br", tce: "https://www.tce.am.gov.br" },
  { uf: "BA", nome: "Bahia", regiao: "Nordeste", transparencia: "https://www.transparencia.ba.gov.br", tce: "https://www.tce.ba.gov.br", tcm: "https://www.tcm.ba.gov.br" },
  { uf: "CE", nome: "Ceará", regiao: "Nordeste", transparencia: "https://transparencia.ce.gov.br", tce: "https://www.tce.ce.gov.br" },
  { uf: "DF", nome: "Distrito Federal", regiao: "Centro-Oeste", transparencia: "https://www.transparencia.df.gov.br", tce: "https://www.tc.df.gov.br" },
  { uf: "ES", nome: "Espírito Santo", regiao: "Sudeste", transparencia: "https://transparencia.es.gov.br", tce: "https://www.tce.es.gov.br" },
  { uf: "GO", nome: "Goiás", regiao: "Centro-Oeste", transparencia: "https://transparencia.go.gov.br", tce: "https://www.tce.go.gov.br", tcm: "https://www.tcmgo.tc.br" },
  { uf: "MA", nome: "Maranhão", regiao: "Nordeste", transparencia: "https://transparencia.ma.gov.br", tce: "https://www.tcema.tc.br" },
  { uf: "MT", nome: "Mato Grosso", regiao: "Centro-Oeste", transparencia: "https://transparencia.mt.gov.br", tce: "https://www.tce.mt.gov.br" },
  { uf: "MS", nome: "Mato Grosso do Sul", regiao: "Centro-Oeste", transparencia: "https://www.transparencia.ms.gov.br", tce: "https://www.tce.ms.gov.br" },
  { uf: "MG", nome: "Minas Gerais", regiao: "Sudeste", transparencia: "https://transparencia.mg.gov.br", tce: "https://www.tce.mg.gov.br" },
  { uf: "PA", nome: "Pará", regiao: "Norte", transparencia: "https://transparencia.pa.gov.br", tce: "https://www.tce.pa.gov.br", tcm: "https://www.tcm.pa.gov.br" },
  { uf: "PB", nome: "Paraíba", regiao: "Nordeste", transparencia: "https://transparencia.pb.gov.br", tce: "https://www.tce.pb.gov.br" },
  { uf: "PR", nome: "Paraná", regiao: "Sul", transparencia: "https://transparencia.pr.gov.br", tce: "https://www.tce.pr.gov.br" },
  { uf: "PE", nome: "Pernambuco", regiao: "Nordeste", transparencia: "https://transparencia.pe.gov.br", tce: "https://www.tce.pe.gov.br" },
  { uf: "PI", nome: "Piauí", regiao: "Nordeste", transparencia: "https://transparencia.pi.gov.br", tce: "https://www.tce.pi.gov.br" },
  { uf: "RJ", nome: "Rio de Janeiro", regiao: "Sudeste", transparencia: "https://transparencia.rj.gov.br", tce: "https://www.tce.rj.gov.br" },
  { uf: "RN", nome: "Rio Grande do Norte", regiao: "Nordeste", transparencia: "https://www.transparencia.rn.gov.br", tce: "https://www.tce.rn.gov.br" },
  { uf: "RS", nome: "Rio Grande do Sul", regiao: "Sul", transparencia: "https://transparencia.rs.gov.br", tce: "https://www.tce.rs.gov.br" },
  { uf: "RO", nome: "Rondônia", regiao: "Norte", transparencia: "https://transparencia.ro.gov.br", tce: "https://www.tce.ro.gov.br" },
  { uf: "RR", nome: "Roraima", regiao: "Norte", transparencia: "https://transparencia.rr.gov.br", tce: "https://www.tcerr.tc.br" },
  { uf: "SC", nome: "Santa Catarina", regiao: "Sul", transparencia: "https://transparencia.sc.gov.br", tce: "https://www.tcesc.tc.br" },
  { uf: "SP", nome: "São Paulo", regiao: "Sudeste", transparencia: "https://www.transparencia.sp.gov.br", tce: "https://www.tce.sp.gov.br" },
  { uf: "SE", nome: "Sergipe", regiao: "Nordeste", transparencia: "https://transparencia.se.gov.br", tce: "https://www.tce.se.gov.br" },
  { uf: "TO", nome: "Tocantins", regiao: "Norte", transparencia: "https://transparencia.to.gov.br", tce: "https://www.tce.to.gov.br" },
];

export const estadoPorUf = (uf: string) => ESTADOS.find((e) => e.uf === uf);

/** Fontes com coleta automática da folha (scripts/estados/), estaduais e municipais. Fonte única para a API e as páginas.
 *  A chave é o código gravado no banco. "bruto": a fonte só publica o valor bruto. */
export interface FonteAutomatica {
  nome: string;
  uf: string;
  esfera: "estadual" | "municipal";
  detalhamento: "completo" | "bruto";
  fonteNome: string;
  portal: string;
}
export const ESTADOS_AUTOMATICOS: Record<string, FonteAutomatica> = {
  MG: { nome: "Minas Gerais", uf: "MG", esfera: "estadual", detalhamento: "completo", fonteNome: "Portal de Dados Abertos de Minas Gerais", portal: "https://dados.mg.gov.br/dataset/remuneracao-servidores-ativos" },
  PE: { nome: "Pernambuco", uf: "PE", esfera: "estadual", detalhamento: "completo", fonteNome: "Portal de Dados Abertos de Pernambuco", portal: "https://dados.pe.gov.br/dataset/remuneracao-de-servidores" },
  SC: { nome: "Santa Catarina", uf: "SC", esfera: "estadual", detalhamento: "bruto", fonteNome: "Portal de Dados Abertos de Santa Catarina", portal: "https://dados.sc.gov.br/dataset/remuneracao-servidores" },
  CE: { nome: "Ceará", uf: "CE", esfera: "estadual", detalhamento: "completo", fonteNome: "Ceará Transparente", portal: "https://cearatransparente.ce.gov.br/portal-da-transparencia/servidores" },
  "CE-FOR": { nome: "Fortaleza (CE)", uf: "CE", esfera: "municipal", detalhamento: "completo", fonteNome: "Dados Abertos da Prefeitura de Fortaleza", portal: "https://dados.fortaleza.ce.gov.br/dataset/servidores" },
};


/** Códigos das fontes automáticas de uma esfera */
export const codigosDaEsfera = (esfera: FonteAutomatica["esfera"]) =>
  Object.keys(ESTADOS_AUTOMATICOS).filter((k) => ESTADOS_AUTOMATICOS[k].esfera === esfera);

// ---- Textos de cobertura ("Onde procuramos"), usados pela API (CPF) e pela busca no navegador (nome) ----
const nomesDaEsfera = (esfera: FonteAutomatica["esfera"]) =>
  Object.values(ESTADOS_AUTOMATICOS).filter((e) => e.esfera === esfera).map((e) => e.nome);
export const ESTADOS_COM_COLETA = nomesDaEsfera("estadual");
export const MUNICIPIOS_COM_COLETA = nomesDaEsfera("municipal");
export const ESFERA_UNIAO = "União — Executivo civil e militar";
export const ESFERA_ESTADOS = `Estados — ${ESTADOS_COM_COLETA.join(", ")}`;
export const ESFERA_MUNICIPIOS = `Municípios — ${MUNICIPIOS_COM_COLETA.join(", ")}`;

/** Esferas ainda sem coleta automática: o site direciona ao portal oficial de cada ente. */
export const COBERTURA_DIRETORIO = [
  { esfera: "União — Legislativo, Judiciário e MPU", status: "diretorio" as const, detalhe: "Links diretos para os portais de cada órgão." },
  { esfera: "Demais estados e Distrito Federal", status: "diretorio" as const, detalhe: `${27 - ESTADOS_COM_COLETA.length} portais estaduais e tribunais de contas.` },
  { esfera: "Demais municípios", status: "diretorio" as const, detalhe: `${(5571 - MUNICIPIOS_COM_COLETA.length).toLocaleString("pt-BR")} prefeituras do cadastro do IBGE, com link para o site oficial.` },
];
