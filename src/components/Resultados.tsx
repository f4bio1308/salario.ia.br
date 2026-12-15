// Página de resultados: consulta a API e mostra os registros e a cobertura por esfera.
import { useEffect, useState } from "react";
import { mascararCpf, nomeProprio } from "../lib/formatos";
import type { Cobertura, ErroApi, Grupo, RespostaBusca, ServidorResumo } from "../lib/tipos";
import { buscarPorNome } from "../lib/indice";
import Busca from "./Busca";

type Estado =
  | { fase: "carregando" }
  | { fase: "vazio" }
  | { fase: "erro"; mensagem: string }
  | { fase: "ok"; dados: RespostaBusca; paginas: Record<Grupo, number> };

const GRUPOS: { id: Grupo; titulo: string; fonte: ServidorResumo["fonte"] }[] = [
  { id: "uniao", titulo: "União", fonte: "federal" },
  { id: "estados", titulo: "Estados", fonte: "estadual" },
  { id: "municipios", titulo: "Municípios", fonte: "municipal" },
];

/** Nome: índice estático no navegador. CPF: API (só a União publica CPF consultável). */
async function consultar(q: string, pagina: number, grupo?: Grupo, cpf = false): Promise<RespostaBusca> {
  if (!cpf) return buscarPorNome(q, pagina, grupo ?? null);
  const r = await fetch("/api/busca", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ q, pagina, grupo }),
  });
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw new Error((corpo as ErroApi | null)?.erro ?? "Não foi possível consultar agora.");
  return corpo as RespostaBusca;
}

export default function Resultados() {
  const [termo, setTermo] = useState<{ q: string; cpf: boolean } | null>(null);
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });
  const [carregandoMais, setCarregandoMais] = useState<Grupo | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const q = p.get("tipo") === "cpf" ? sessionStorage.getItem("consulta-cpf") ?? "" : (p.get("q") ?? "").trim();
    if (!q) return setEstado({ fase: "vazio" });
    const t = { q, cpf: p.get("tipo") === "cpf" };
    setTermo(t);
    document.title = `${t.cpf ? "Consulta por CPF" : nomeProprio(q)} — Salário.ia.br`;
    consultar(q, 1, undefined, t.cpf)
      .then((dados) => setEstado({ fase: "ok", dados, paginas: { uniao: 1, estados: 1, municipios: 1 } }))
      .catch((e: Error) => setEstado({ fase: "erro", mensagem: e.message }));
  }, []);

  // Pagina só o grupo pedido; a cobertura da primeira consulta é mantida
  async function maisResultados(grupo: Grupo) {
    if (estado.fase !== "ok" || !termo) return;
    setCarregandoMais(grupo);
    try {
      const pagina = estado.paginas[grupo] + 1;
      const prox = await consultar(termo.q, pagina, grupo, termo.cpf);
      setEstado({
        fase: "ok",
        paginas: { ...estado.paginas, [grupo]: pagina },
        dados: {
          ...estado.dados,
          resultados: [...estado.dados.resultados, ...prox.resultados],
          grupos: { ...estado.dados.grupos, [grupo]: prox.grupos[grupo] },
        },
      });
    } catch {
      // Mantém o que já foi carregado; o botão continua disponível para nova tentativa
    } finally {
      setCarregandoMais(null);
    }
  }

  const temMais = estado.fase === "ok" && Object.values(estado.dados.grupos).some((g) => g?.temMais);
  // Na busca por nome o total de cada grupo é conhecido; na de CPF, só o que veio
  const totais = estado.fase === "ok" ? Object.values(estado.dados.grupos).map((g) => g?.total) : [];
  const totalConhecido = totais.length > 0 && totais.every((t) => t != null) ? totais.reduce<number>((a, t) => a + (t ?? 0), 0) : null;
  const indisponiveis = estado.fase === "ok" ? estado.dados.cobertura.filter((c) => c.status === "indisponivel") : [];

  const rotuloTermo = termo ? (termo.cpf ? `CPF ${mascararCpf(termo.q)}` : `“${termo.q}”`) : "";

  return (
    <div className="res envelope">
      <div className="res-topo">
        <Busca key={termo?.q ?? ""} inicial={termo && !termo.cpf ? termo.q : ""} />
      </div>

      {estado.fase === "vazio" && (
        <p className="aviso">Digite um nome completo ou um CPF para consultar.</p>
      )}

      {estado.fase === "carregando" && termo && <Carregando rotulo={rotuloTermo} />}

      {estado.fase === "erro" && (
        <div className="aviso" role="alert">
          <strong>A consulta não foi concluída.</strong> {estado.mensagem}
        </div>
      )}

      {estado.fase === "ok" && (
        <div className="res-grade">
          <section aria-labelledby="titulo-res">
            <div className="rotulo surgir">Resultado da consulta</div>
            <h1 id="titulo-res" className="titulo res-titulo surgir" style={{ ["--i" as string]: 1 }}>
              {estado.dados.resultados.length === 0
                ? indisponiveis.length ? "Consulta incompleta" : "Nenhum registro"
                : totalConhecido != null
                  ? `${totalConhecido.toLocaleString("pt-BR")} registro${totalConhecido > 1 ? "s" : ""}`
                  : `${estado.dados.resultados.length}${temMais ? "+" : ""} registro${estado.dados.resultados.length > 1 ? "s" : ""}`}
              <span> para {rotuloTermo}</span>
            </h1>
            <hr className="fio-duplo" />

            {indisponiveis.map((c) => (
              <div key={c.esfera} className="aviso" role="alert" style={{ margin: "28px 0" }}>
                <strong>{c.esfera}: a fonte não respondeu.</strong> {c.detalhe} Não é possível afirmar que não há registro nessa esfera.
              </div>
            ))}

            {estado.dados.resultados.length === 0 && !indisponiveis.length && <SemResultado cpf={termo?.cpf ?? false} />}

            {GRUPOS.map((g) => {
              const lista = estado.dados.resultados.filter((r) => r.fonte === g.fonte);
              if (!lista.length) return null;
              const mais = estado.dados.grupos[g.id]?.temMais;
              const total = estado.dados.grupos[g.id]?.total;
              return (
                <section key={g.id} className="res-grupo" aria-label={g.titulo}>
                  <h2 className="res-grupo-tit rotulo">
                    {g.titulo} <span className="mono">{total != null ? total.toLocaleString("pt-BR") : `${lista.length}${mais ? "+" : ""}`}</span>
                  </h2>
                  <ol className="res-lista">
                    {lista.map((s, i) => <Linha key={`${s.fonte}-${s.id}`} s={s} i={i} />)}
                  </ol>
                  {mais && (
                    <button className="botao botao-linha" onClick={() => maisResultados(g.id)} disabled={carregandoMais !== null}>
                      {carregandoMais === g.id ? "Carregando…" : `Mais resultados — ${g.titulo}`}
                    </button>
                  )}
                </section>
              );
            })}
          </section>

          <PainelCobertura itens={estado.dados.cobertura} />
        </div>
      )}

      <style>{estilo}</style>
    </div>
  );
}

function Linha({ s, i }: { s: ServidorResumo; i: number }) {
  const href = `/servidor?fonte=${s.fonte}&id=${encodeURIComponent(s.id)}`;
  return (
    <li className="res-item surgir" style={{ ["--i" as string]: Math.min(i, 8) + 2 }}>
      <a href={href} className="res-link">
        <span className="res-num mono">{String(i + 1).padStart(2, "0")}</span>
        <span className="res-corpo">
          <span className="res-nome">{nomeProprio(s.nome)}</span>
          <span className="res-meta">
            {[s.cargo, s.orgaoSigla ?? s.orgao].filter(Boolean).join(" · ") || "Cargo não informado"}
          </span>
          <span className="res-tags mono">
            <span>{s.ente}</span>
            {s.vinculo && <span>{s.vinculo}</span>}
            {s.situacao && <span>{s.situacao}</span>}
            {s.uf && <span>{s.uf}</span>}
            {s.cpf && <span>CPF {s.cpf}</span>}
          </span>
        </span>
        <span className="res-seta" aria-hidden="true">→</span>
      </a>
    </li>
  );
}

function SemResultado({ cpf }: { cpf: boolean }) {
  return (
    <div className="res-vazio">
      <p>
        Não há registro no <strong>Poder Executivo Federal</strong>{cpf ? "" : " nem nas folhas estaduais e municipais consultadas"} para esta consulta.
        {!cpf && " Confira a grafia ou tente o nome completo, sem abreviações."}
      </p>
      <p>
        A pessoa pode ser servidora de outro estado ou município, do Legislativo ou do Judiciário. Esses
        portais ainda não são consultados automaticamente: use o <a href="/entes">diretório de entes</a> para
        abrir o portal oficial de cada um.
      </p>
    </div>
  );
}

function PainelCobertura({ itens }: { itens: Cobertura[] }) {
  const marca = { consultado: "●", indisponivel: "✕", diretorio: "○" } as const;
  return (
    <aside className="cob surgir" style={{ ["--i" as string]: 3 }} aria-label="Cobertura da consulta">
      <div className="rotulo">Onde procuramos</div>
      <ul>
        {itens.map((c) => (
          <li key={c.esfera} data-status={c.status}>
            <span className="cob-marca" aria-hidden="true">{marca[c.status]}</span>
            <span>
              <strong>{c.esfera}</strong>
              <small>
                {c.status === "consultado" ? "Consultado agora. " : c.status === "indisponivel" ? "Fonte indisponível. " : "Via portal oficial. "}
                {c.detalhe}
              </small>
            </span>
          </li>
        ))}
      </ul>
      <a className="botao botao-linha" href="/entes">Abrir diretório de entes</a>
    </aside>
  );
}

function Carregando({ rotulo }: { rotulo: string }) {
  return (
    <div className="res-carregando" aria-busy="true">
      <div className="rotulo">Consultando União, estados e municípios…</div>
      <h1 className="titulo res-titulo">{rotulo}</h1>
      <hr className="fio-duplo" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="esqueleto" style={{ height: 64, margin: "18px 0", opacity: 1 - i * 0.2 }} />
      ))}
    </div>
  );
}

const estilo = `
.res{padding-top:40px}
.res-topo{margin-bottom:56px}
.res-grade{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:clamp(32px,5vw,72px);align-items:start}
@media (max-width:900px){.res-grade{grid-template-columns:1fr}}
.res-titulo{font-size:clamp(44px,6.5vw,88px);margin:10px 0 22px}
.res-titulo span{display:block;font-size:.42em;color:var(--tinta-2);margin-top:12px;line-height:1.15;word-break:break-word}
.res-lista{list-style:none;margin:0 0 24px;padding:0}
.res-grupo{margin:8px 0 48px}
.res-grupo-tit{display:flex;justify-content:space-between;border-bottom:1px solid var(--linha-forte);padding:18px 0 10px;margin:0}
.res-grupo-tit span{color:var(--tinta-3)}
.res-item{border-bottom:1px solid var(--linha)}
.res-link{display:grid;grid-template-columns:44px 1fr 32px;gap:16px;padding:22px 4px;text-decoration:none;align-items:start;transition:background .3s var(--ease),padding .3s var(--ease)}
.res-link:hover{background:rgba(255,252,244,.55);padding-left:14px;color:inherit}
.res-num{color:var(--tinta-3);font-size:13px;padding-top:9px}
.res-corpo{display:flex;flex-direction:column;gap:6px;min-width:0}
.res-nome{font-family:var(--display);font-size:clamp(26px,3vw,34px);line-height:1.05}
.res-meta{color:var(--tinta-2);font-size:15px}
.res-tags{display:flex;flex-wrap:wrap;gap:6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--tinta-2)}
.res-tags span{border:1px solid var(--linha);padding:3px 7px;border-radius:2px}
.res-tags span:first-child{border-color:var(--carimbo);color:var(--carimbo)}
.res-seta{font-size:22px;padding-top:6px;transition:transform .3s var(--ease)}
.res-link:hover .res-seta{transform:translateX(6px);color:var(--carimbo)}
.res-vazio{padding:28px 0;max-width:60ch;color:var(--tinta-2)}
.cob{position:sticky;top:24px;border-top:1px solid var(--linha-forte);padding-top:14px}
.cob ul{list-style:none;padding:0;margin:14px 0 22px}
.cob li{display:grid;grid-template-columns:20px 1fr;gap:8px;padding:12px 0;border-bottom:1px solid var(--linha);font-size:14px}
.cob li strong{display:block;font-weight:600}
.cob li small{display:block;color:var(--tinta-2);font-size:13px;margin-top:2px}
.cob-marca{font-size:12px;padding-top:3px}
.cob li[data-status=consultado] .cob-marca{color:var(--verde)}
.cob li[data-status=indisponivel] .cob-marca{color:var(--carimbo)}
`;
