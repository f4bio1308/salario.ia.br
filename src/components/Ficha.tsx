// Ficha de um servidor: identificação, último pagamento, série mensal e detalhamento por rubrica.
import { Fragment, useEffect, useRef, useState } from "react";
import { mesCurto, mesLongo, nomeProprio, reais } from "../lib/formatos";
import { fichaLocal } from "../lib/indice";
import type { ErroApi, MesRemuneracao, RespostaFicha } from "../lib/tipos";

type Estado = { fase: "carregando" } | { fase: "erro"; mensagem: string } | { fase: "ok"; dados: RespostaFicha };

// Créditos que compõem o líquido publicado pela fonte (em MG, inclui as indenizações)
const creditosExtras = (m: MesRemuneracao) => m.gratificacaoNatalina + m.ferias + m.eventuais + m.indenizacoesNoLiquido;
// Pagos à parte: a fonte NÃO os soma no líquido (conferido: bruto + extras − descontos = líquido)
const aParte = (m: MesRemuneracao) => m.indenizatorias + m.jetons + m.honorarios;
const descontos = (m: MesRemuneracao) => m.irrf + m.previdencia + m.outrasDeducoes + m.abateTeto;

export default function Ficha() {
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });
  const [aberto, setAberto] = useState<string | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const id = p.get("id") ?? "";
    const fonte = p.get("fonte");
    if ((fonte !== "federal" && fonte !== "estadual" && fonte !== "municipal") || !/^\d+$/.test(id)) {
      return setEstado({ fase: "erro", mensagem: "Endereço inválido. Volte à busca e escolha um registro." });
    }
    const consulta: Promise<RespostaFicha> =
      fonte === "federal"
        ? fetch(`/api/federal/servidor/${id}?meses=12`).then(async (r) => {
            const corpo = await r.json().catch(() => null);
            if (!r.ok) throw new Error((corpo as ErroApi | null)?.erro ?? "Não foi possível consultar agora.");
            return corpo as RespostaFicha;
          })
        : fichaLocal(id).then((f) => {
            if (!f) throw new Error("Registro não encontrado. Ele pode ter saído da janela de 3 meses.");
            return f;
          });
    consulta
      .then((dados) => {
        document.title = `${nomeProprio(dados.servidor.nome)} — Salário.ia.br`;
        setEstado({ fase: "ok", dados });
      })
      .catch((e: Error) => setEstado({ fase: "erro", mensagem: e.message }));
  }, []);

  if (estado.fase === "carregando") {
    return (
      <div className="envelope ficha" aria-busy="true">
        <div className="rotulo">Consultando a folha de pagamento…</div>
        <div className="esqueleto" style={{ height: 90, width: "70%", margin: "18px 0 40px" }} />
        <div className="esqueleto" style={{ height: 220 }} />
        <style>{estilo}</style>
      </div>
    );
  }
  if (estado.fase === "erro") {
    return (
      <div className="envelope ficha">
        <div className="aviso" role="alert"><strong>A consulta não foi concluída.</strong> {estado.mensagem}</div>
        <p><a href="/">← Nova busca</a></p>
        <style>{estilo}</style>
      </div>
    );
  }

  const { servidor: s, meses, detalhamento, fonteNome } = estado.dados;
  // Fontes que só publicam o bruto (SC): o valor de referência passa a ser o bruto
  const soBruto = detalhamento === "bruto";
  const valor = (m: MesRemuneracao) => (soBruto ? m.bruto : m.liquido);
  const tipoValor = soBruto ? "bruto" : "líquido";
  const federal = s.fonte === "federal";
  const ultimo = meses.at(-1);
  const total = meses.reduce((a, m) => a + valor(m), 0);
  const media = meses.length ? total / meses.length : 0;
  const maior = meses.reduce<MesRemuneracao | null>((a, m) => (!a || valor(m) > valor(a) ? m : a), null);
  const comIndenizacaoNoLiquido = meses.some((m) => m.indenizacoesNoLiquido > 0);
  const rotuloExtras = comIndenizacaoNoLiquido ? "13º, férias, eventuais e indenizações" : "13º, férias e eventuais";

  return (
    <article className="envelope ficha">
      <p className="ficha-volta surgir"><a href="javascript:history.back()">← Resultados</a></p>

      <header className="ficha-cab">
        <div className="rotulo surgir" style={{ ["--i" as string]: 1 }}>
          {federal ? "União · Poder Executivo" : `${s.ente} · Poder Executivo ${s.fonte === "municipal" ? "municipal" : "estadual"}`}{s.vinculo ? ` · ${s.vinculo}` : ""}
        </div>
        <h1 className="titulo ficha-nome surgir" style={{ ["--i" as string]: 2 }}>{nomeProprio(s.nome)}</h1>
        <dl className="ficha-dados surgir" style={{ ["--i" as string]: 3 }}>
          <Dado rotulo="Cargo" valor={s.cargo} />
          <Dado rotulo="Órgão" valor={s.orgao ? `${s.orgao}${s.orgaoSigla ? ` (${s.orgaoSigla})` : ""}` : null} />
          <Dado rotulo="Situação" valor={s.situacao} />
          <Dado rotulo="UF de exercício" valor={s.uf} />
          <Dado rotulo="Matrícula" valor={s.matricula} mono />
          <Dado rotulo="CPF" valor={s.cpf} mono />
        </dl>
      </header>

      <hr className="fio-duplo" />

      {!ultimo ? (
        <p className="aviso" style={{ marginTop: 32 }}>
          A fonte não publicou remuneração para este registro {federal ? "nos últimos 12 meses" : "nos meses guardados"} (pode ser um vínculo encerrado ou sem pagamento no período).
        </p>
      ) : (
        <>
          <section className="ficha-destaque">
            <div className="surgir" style={{ ["--i" as string]: 4 }}>
              <div className="rotulo">Recebeu em {mesLongo(ultimo.mes)} · {tipoValor}</div>
              <div className="ficha-valor mono"><Contador valor={valor(ultimo)} /></div>
              {aParte(ultimo) > 0 && (
                <p className="ficha-aparte">+ {reais(aParte(ultimo))} em verbas indenizatórias{ultimo.jetons + ultimo.honorarios > 0 ? ", jetons e honorários" : ""}, pagos fora do líquido</p>
              )}
              <span className="carimbo">Fonte oficial · {fonteNome}</span>
            </div>
            {soBruto ? (
              <dl className="ficha-resumo surgir" style={{ ["--i" as string]: 5 }}>
                <Linha rotulo="Remuneração bruta" valor={ultimo.bruto} destaque />
                <p className="ficha-aparte" style={{ marginTop: 14 }}>
                  O estado publica só o valor bruto, antes de imposto de renda e previdência. Descontos e líquido não são divulgados.
                </p>
              </dl>
            ) : (
            <dl className="ficha-resumo surgir" style={{ ["--i" as string]: 5 }}>
              <Linha rotulo="Remuneração básica bruta" valor={ultimo.bruto} />
              <Linha rotulo={rotuloExtras} valor={creditosExtras(ultimo)} sinal="+" />
              <Linha rotulo="Imposto de renda" valor={ultimo.irrf} sinal="−" />
              <Linha rotulo="Previdência" valor={ultimo.previdencia} sinal="−" />
              <Linha
                rotulo={ultimo.irrf + ultimo.previdencia === 0 && !federal ? "Descontos (a fonte não detalha)" : "Outros descontos e abate-teto"}
                valor={ultimo.outrasDeducoes + ultimo.abateTeto}
                sinal="−"
              />
              <Linha rotulo="= Líquido" valor={ultimo.liquido} destaque />
              <Linha rotulo={federal ? "Indenizações, jetons e honorários (à parte)" : "Créditos pagos à parte"} valor={aParte(ultimo)} sinal="+" />
            </dl>
            )}
          </section>

          <section className="ficha-serie surgir" style={{ ["--i" as string]: 6 }} aria-labelledby="t-serie">
            <div className="ficha-serie-cab">
              <h2 id="t-serie" className="titulo">Últimos {meses.length} meses</h2>
              <div className="ficha-kpis mono">
                <span><small>Soma {soBruto ? "bruta" : "líquida"}</small>{reais(total)}</span>
                <span><small>Média mensal</small>{reais(media)}</span>
                {maior && <span><small>Maior mês ({mesCurto(maior.mes)})</small>{reais(valor(maior))}</span>}
              </div>
            </div>
            <Grafico meses={meses} valor={valor} rotulo={tipoValor} />
          </section>

          <section className="ficha-tabela surgir" style={{ ["--i" as string]: 7 }} aria-labelledby="t-tab">
            <h2 id="t-tab" className="titulo">Mês a mês</h2>
            <div style={{ overflowX: "auto" }}>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th className="num">{soBruto ? "Remuneração bruta" : "Básica bruta"}</th>
                    {!soBruto && <>
                      <th className="num">{rotuloExtras}</th>
                      <th className="num">Descontos</th>
                      <th className="num">Líquido</th>
                      <th className="num">{federal ? "Indenizações (à parte)" : "Pagos à parte"}</th>
                      <th aria-label="Detalhar" />
                    </>}
                  </tr>
                </thead>
                <tbody>
                  {[...meses].reverse().map((m) => (
                    <Fragment key={m.mes}>
                      <tr>
                        <td>{mesLongo(m.mes)}</td>
                        <td className="num">{reais(m.bruto)}</td>
                        {!soBruto && <>
                        <td className="num">{reais(creditosExtras(m))}</td>
                        <td className="num">−{reais(descontos(m))}</td>
                        <td className="num"><strong>{reais(m.liquido)}</strong></td>
                        <td className="num">{reais(aParte(m))}</td>
                        <td className="num">
                          {m.rubricas.length > 0 && (
                            <button className="ficha-abrir" onClick={() => setAberto(aberto === m.mes ? null : m.mes)} aria-expanded={aberto === m.mes}>
                              {aberto === m.mes ? "Fechar" : "Rubricas"}
                            </button>
                          )}
                        </td>
                        </>}
                      </tr>
                      {aberto === m.mes && (
                        <tr className="ficha-rubricas">
                          <td colSpan={7}>
                            <ul>
                              {m.rubricas.map((r, i) => (
                                <li key={i}><span>{r.descricao}</span><span className="mono">{reais(r.valor)}</span></li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <section className="ficha-notas">
        {federal ? (
          <p>
            Valores como publicados pelo órgão pagador. <strong>Líquido</strong> é a remuneração após as deduções obrigatórias
            (imposto de renda, previdência e abate-teto); não inclui empréstimos consignados, que a fonte não divulga.
            Verbas indenizatórias (auxílios e ressarcimentos), jetons e honorários são pagos à parte e não entram no líquido, como na fonte.
          </p>
        ) : (
          <p>
            Valores como publicados no arquivo mensal de remuneração {s.fonte === "municipal" ? "da prefeitura" : "do estado"}, guardados aqui pelos últimos 3 meses.
            {soBruto
              ? " A fonte divulga apenas a remuneração bruta de cada servidor."
              : <> <strong>Líquido</strong> é o valor publicado pela fonte após imposto de renda, previdência e demais descontos.
                {comIndenizacaoNoLiquido && " Neste estado, as verbas indenizatórias entram no líquido."}
                {" "}Créditos pagos à parte, quando houver, aparecem separados, como na fonte.</>}
          </p>
        )}
        <p className="mono" style={{ fontSize: 12 }}>
          {federal ? "Consultado em" : "Índice atualizado em"} {new Date(estado.dados.consultadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} ·{" "}
          <a href={s.urlFonte} target="_blank" rel="noopener noreferrer">ver na fonte ↗</a>
        </p>
      </section>

      <style>{estilo}</style>
    </article>
  );
}

function Dado({ rotulo, valor, mono }: { rotulo: string; valor: string | null; mono?: boolean }) {
  if (!valor) return null;
  return (
    <div>
      <dt className="rotulo">{rotulo}</dt>
      <dd className={mono ? "mono" : undefined}>{valor}</dd>
    </div>
  );
}

function Linha({ rotulo, valor, sinal, destaque }: { rotulo: string; valor: number; sinal?: "+" | "−"; destaque?: boolean }) {
  if (!valor && sinal) return null;
  return (
    <div className="ficha-linha" data-destaque={destaque || undefined}>
      <dt>{rotulo}</dt>
      <dd className="mono">{sinal ?? ""}{reais(valor)}</dd>
    </div>
  );
}

/** Número que "corre" até o valor final (respeita movimento reduzido). */
function Contador({ valor }: { valor: number }) {
  const [atual, setAtual] = useState(0);
  const inicio = useRef<number | null>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setAtual(valor);
    let quadro = 0;
    const passo = (t: number) => {
      inicio.current ??= t;
      const p = Math.min(1, (t - inicio.current) / 1400);
      setAtual(valor * (1 - Math.pow(1 - p, 4)));
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor]);
  return <span aria-label={reais(valor)}>{reais(atual)}</span>;
}

/** Barras do líquido mensal; a faixa clara ao fundo é o total de créditos (bruto + extras). */
function Grafico({ meses, valor, rotulo }: { meses: MesRemuneracao[]; valor: (m: MesRemuneracao) => number; rotulo: string }) {
  const [foco, setFoco] = useState<number | null>(null);
  const max = Math.max(...meses.map((m) => Math.max(valor(m), m.bruto + creditosExtras(m) + aParte(m))), 1);
  const ativo = foco ?? meses.length - 1;
  const m = meses[ativo];

  return (
    <div className="graf">
      <div className="graf-leitura mono" aria-live="polite">
        <strong>{mesLongo(m.mes)}</strong>
        <span>{rotulo} {reais(valor(m))}</span>
        {m.bruto + creditosExtras(m) + aParte(m) !== valor(m) && (
          <span className="graf-claro">créditos {reais(m.bruto + creditosExtras(m) + aParte(m))}</span>
        )}
      </div>
      <div className="graf-barras" role="list" onMouseLeave={() => setFoco(null)}>
        {meses.map((mm, i) => {
          const creditos = mm.bruto + creditosExtras(mm) + aParte(mm);
          return (
            <button
              key={mm.mes}
              role="listitem"
              className="graf-col"
              data-ativo={i === ativo || undefined}
              onMouseEnter={() => setFoco(i)}
              onFocus={() => setFoco(i)}
              aria-label={`${mesLongo(mm.mes)}: ${rotulo} ${reais(valor(mm))}`}
            >
              <span className="graf-trilho">
                <span className="graf-total" style={{ height: `${(creditos / max) * 100}%` }} />
                <span className="graf-liq" style={{ height: `${(Math.max(valor(mm), 0) / max) * 100}%`, animationDelay: `${i * 45}ms` }} />
              </span>
              <span className="graf-mes mono">{mesCurto(mm.mes)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const estilo = `
.ficha{padding-top:28px}
.ficha-volta{margin:0 0 28px;font-size:14px}
.ficha-volta a{text-decoration:none}
.ficha-nome{font-size:clamp(48px,8vw,120px);margin:14px 0 30px;max-width:14ch}
.ficha-dados{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px 32px;margin:0 0 36px}
.ficha-dados dd{margin:4px 0 0;font-size:16px}
.ficha-destaque{display:grid;grid-template-columns:1.1fr 1fr;gap:clamp(28px,6vw,96px);padding:44px 0;border-bottom:1px solid var(--linha-forte);align-items:end}
@media (max-width:860px){.ficha-destaque{grid-template-columns:1fr}}
.ficha-valor{font-size:clamp(46px,7.4vw,104px);line-height:1;letter-spacing:-.04em;margin:14px 0 22px;font-weight:500;white-space:nowrap}
.ficha-resumo{margin:0}
.ficha-aparte{margin:-8px 0 18px;font-size:14px;color:var(--tinta-2)}
.ficha-linha[data-destaque]{border-top:1px solid var(--linha-forte);font-weight:600}
.ficha-linha[data-destaque] dt{color:var(--tinta)}
.ficha-linha{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid var(--linha);font-size:15px}
.ficha-linha dt{color:var(--tinta-2)}
.ficha-linha dd{margin:0}
.ficha-linha:first-child{border-top:1px solid var(--linha)}
.ficha-serie,.ficha-tabela{padding-top:64px}
.ficha-serie-cab{display:flex;justify-content:space-between;align-items:end;gap:24px;flex-wrap:wrap;margin-bottom:26px}
.ficha h2.titulo{font-size:clamp(34px,4vw,52px)}
.ficha-tabela h2{margin-bottom:20px}
.ficha-kpis{display:flex;gap:28px;flex-wrap:wrap;font-size:17px}
.ficha-kpis small{display:block;font:500 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--tinta-2);margin-bottom:4px}
.graf{border-top:1px solid var(--linha-forte);padding-top:14px}
.graf-leitura{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;min-height:22px}
.graf-claro{color:var(--tinta-3)}
.graf-barras{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:clamp(4px,1vw,12px);height:260px;margin-top:18px}
.graf-col{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:8px;min-width:0}
.graf-col:focus-visible{outline:2px solid var(--carimbo);outline-offset:2px}
.graf-trilho{position:relative;flex:1;border-bottom:1px solid var(--tinta)}
.graf-total,.graf-liq{position:absolute;left:0;right:0;bottom:0}
.graf-total{background:repeating-linear-gradient(135deg,var(--papel-3) 0 2px,transparent 2px 6px);border-top:1px solid var(--papel-3)}
.graf-liq{background:var(--tinta);transform-origin:bottom;animation:crescer .9s var(--ease) both}
.graf-col[data-ativo] .graf-liq{background:var(--carimbo)}
.graf-mes{font-size:10px;text-align:center;color:var(--tinta-2);white-space:nowrap;overflow:hidden}
@keyframes crescer{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){.graf-liq{animation:none}}
.ficha-abrir{all:unset;cursor:pointer;font:500 11px var(--mono);letter-spacing:.1em;text-transform:uppercase;border-bottom:1px solid currentColor}
.ficha-abrir:hover{color:var(--carimbo)}
.ficha-rubricas td{background:rgba(255,252,244,.5)}
.ficha-rubricas ul{list-style:none;margin:0;padding:0;columns:2 320px;column-gap:40px}
.ficha-rubricas li{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px dotted var(--linha);font-size:13px;break-inside:avoid}
.ficha-notas{margin-top:56px;max-width:76ch;color:var(--tinta-2);font-size:14px}
`;
