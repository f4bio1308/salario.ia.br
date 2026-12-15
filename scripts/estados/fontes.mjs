// Fontes estaduais e municipais com folha de pagamento em arquivo aberto.
// Cada fonte lista seus arquivos candidatos (mês e tipo) e diz como lê-los. O código da fonte (MG, CE, CE-FOR…)
// é gravado no banco e casa com ESTADOS_AUTOMATICOS em src/data/entes.ts.

export const MESES_GUARDADOS = 3;

/** Aceita só meses 1–12 (folhas suplementares de 13º ficam de fora) */
function mesValido(ano, mes, tipo) {
  const n = Number(mes);
  return n >= 1 && n <= 12 ? { mes: `${ano}${String(n).padStart(2, "0")}`, tipo } : null;
}

/** Lista recursos de um conjunto CKAN, reconhecendo mês e tipo pelo nome do arquivo */
function ckan(portal, conjunto, reconhecer) {
  return async () => {
    const r = await fetch(`${portal}/api/3/action/package_show?id=${conjunto}`, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`CKAN ${portal} respondeu ${r.status}`);
    return (await r.json()).result.resources
      .map((x) => ({ url: x.url, ...(reconhecer(x.url ?? "") ?? {}) }))
      .filter((x) => x.mes);
  };
}

/** Últimos n meses (AAAAMM), do mais recente para o mais antigo */
function mesesAnteriores(n) {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export const FONTES = {
  MG: {
    encoding: "latin1",
    // Dois formatos convivem: .../servidores_102026.csv e .../servidores-2026-08.csv
    listar: ckan("https://dados.mg.gov.br", "remuneracao-servidores-ativos", (url) => {
      const a = url.match(/servidores_(\d{2})(\d{4})\.csv$/i);
      if (a) return mesValido(a[2], a[1], "todos");
      const b = url.match(/servidores-(\d{4})-(\d{2})\.csv$/i);
      return b && mesValido(b[1], b[2], "todos");
    }),
  },
  PE: {
    encoding: "utf-8",
    // .../2026_8_remuneracao_ativos.csv ou 2026_10_... (mês com 1 ou 2 dígitos; "13" é a folha do 13º, ignorada)
    listar: ckan("https://dados.pe.gov.br", "remuneracao-de-servidores", (url) => {
      const m = url.match(/(\d{4})_(\d{1,2})_remuneracao_(ativos|inativos)\.csv$/i);
      return m && mesValido(m[1], m[2], m[3].toLowerCase());
    }),
  },
  SC: {
    encoding: "utf-8",
    // .../servidores-ativos-2026-10.csv
    listar: ckan("https://dados.sc.gov.br", "remuneracao-servidores", (url) => {
      const m = url.match(/servidores-(ativos|inativos)-(\d{4})-(\d{2})\.csv$/i);
      return m && mesValido(m[2], m[3], m[1].toLowerCase());
    }),
  },
  CE: {
    encoding: "utf-8",
    separador: ",",
    // O arquivo não tem cabeçalho. Colunas conferidas com o dicionário de dados do Ceará Transparente;
    // "valor_a" e "valor_b" não são descritas pela fonte e não são usadas.
    cabecalho: ["nome", "orgao", "cargo", "situacao", "valor_a", "valor_b", "liquido", "bruto", "descontos", "diarias"],
    // Endereço fixo por mês. O mês corrente costuma estar incompleto por semanas: exige um mínimo de linhas
    minLinhas: 100000,
    listar: async () =>
      mesesAnteriores(8).map((mes) => ({
        url: `https://cearatransparente.ce.gov.br/files/downloads/integration/servers/server_salaries/${mes}/servidores_${mes}.csv`,
        mes,
        tipo: "todos",
      })),
  },
  "CE-FOR": {
    encoding: "latin1",
    // Prefeitura de Fortaleza: .../relacao_202611.csv
    listar: ckan("https://dados.fortaleza.ce.gov.br", "servidores", (url) => {
      const m = url.match(/relacao_(\d{4})(\d{2})\.csv$/i);
      return m && mesValido(m[1], m[2], "todos");
    }),
  },
};

/** Candidatos de uma fonte agrupados por mês, do mais recente para o mais antigo (URLs repetidas removidas) */
export async function candidatosPorMes(codigo) {
  const vistos = new Set();
  const lista = (await FONTES[codigo].listar()).filter((x) => !vistos.has(x.url) && vistos.add(x.url));
  const porMes = new Map();
  for (const x of lista) (porMes.get(x.mes) ?? porMes.set(x.mes, []).get(x.mes)).push(x);
  return [...porMes].sort(([a], [b]) => b.localeCompare(a));
}
