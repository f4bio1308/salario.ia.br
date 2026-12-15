// API do portal (Hono). Executada pelas Pages Functions em functions/api/[[rota]].ts
// Só a União passa por aqui: a busca por CPF e a ficha federal consultam ao vivo a API do Portal da Transparência,
// com a chave guardada como segredo. A busca por nome e as fichas de estados e municípios usam o índice
// estático no navegador (src/lib/indice.ts), sem custo de servidor.
import { Hono } from "hono";
import { COBERTURA_DIRETORIO, ESFERA_ESTADOS, ESFERA_MUNICIPIOS, ESFERA_UNIAO } from "../data/entes";
import { cpfValido, pareceCpf } from "../lib/formatos";
import type { Cobertura, ErroApi, RespostaBusca, RespostaFicha } from "../lib/tipos";
import { buscarServidores, ErroFonte, historicoRemuneracao, obterServidor } from "./federal";

type Ambiente = { Bindings: { CHAVE_API_DADOS?: string } };

const app = new Hono<Ambiente>().basePath("/api");

const STATUS: Record<ErroApi["codigo"], number> = {
  sem_chave: 503, invalido: 400, fonte_fora: 502, limite: 429, nao_encontrado: 404,
};
const falha = (codigo: ErroApi["codigo"], erro: string) =>
  new Response(JSON.stringify({ codigo, erro } satisfies ErroApi), {
    status: STATUS[codigo],
    headers: { "content-type": "application/json; charset=utf-8" },
  });

// Respostas pessoais não devem ser indexadas nem guardadas por caches compartilhados
app.use("*", async (c, next) => {
  await next();
  c.header("x-robots-tag", "noindex");
  c.header("cache-control", "private, max-age=600");
});

app.onError((e) => {
  if (e instanceof ErroFonte) return falha(e.codigo, e.message);
  console.error(e);
  return falha("fonte_fora", "Erro inesperado ao consultar as fontes.");
});

// POST: o CPF vai no corpo, fora de URLs e logs de acesso
app.post("/busca", async (c) => {
  const entrada = (await c.req.json().catch(() => ({}))) as { q?: unknown; pagina?: unknown };
  const termo = String(entrada.q ?? "").trim().slice(0, 40);
  const pagina = Math.max(1, Math.min(50, Number(entrada.pagina) || 1));
  if (!pareceCpf(termo)) return falha("invalido", "A busca por nome é feita no navegador; aqui só CPF.");
  if (!cpfValido(termo)) return falha("invalido", "CPF inválido. Confira os dígitos.");

  let uniao: Cobertura;
  let resultados: RespostaBusca["resultados"] = [];
  let temMais = false;
  try {
    resultados = await buscarServidores({ cpf: termo }, pagina, c.env?.CHAVE_API_DADOS);
    temMais = resultados.length >= 15;
    uniao = { esfera: ESFERA_UNIAO, status: "consultado", detalhe: `${resultados.length} registro(s) no Portal da Transparência.` };
  } catch (e) {
    if (!(e instanceof ErroFonte)) throw e;
    uniao = { esfera: ESFERA_UNIAO, status: "indisponivel", detalhe: e.message };
  }

  const corpo: RespostaBusca = {
    // O CPF consultado não é devolvido (evita que circule em logs e históricos)
    consulta: { tipo: "cpf", termo: "", pagina, grupo: "uniao" },
    resultados,
    grupos: { uniao: { temMais } },
    cobertura: [
      uniao,
      // Estados e municípios não publicam o CPF completo: não há como localizar alguém por ele
      { esfera: ESFERA_ESTADOS, status: "diretorio", detalhe: "Os estados não publicam o CPF completo; para estes estados, busque pelo nome." },
      { esfera: ESFERA_MUNICIPIOS, status: "diretorio", detalhe: "A prefeitura não publica o CPF; busque pelo nome." },
      ...COBERTURA_DIRETORIO,
    ],
  };
  return c.json(corpo);
});

app.get("/federal/servidor/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^\d{1,15}$/.test(id)) return falha("invalido", "Identificador inválido.");
  const meses = Math.max(1, Math.min(24, Number(c.req.query("meses")) || 12));
  const chave = c.env?.CHAVE_API_DADOS;
  const [servidor, historico] = await Promise.all([obterServidor(id, chave), historicoRemuneracao(id, meses, chave)]);
  const corpo: RespostaFicha = {
    servidor, meses: historico, consultadoEm: new Date().toISOString(),
    detalhamento: "completo", fonteNome: "Portal da Transparência do Governo Federal",
  };
  return c.json(corpo);
});

app.notFound(() => falha("nao_encontrado", "Rota inexistente."));

export default app;
