// Busca no diretório de 5.571 municípios (dados do IBGE + domínio .gov.br verificado).
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ESTADOS, estadoPorUf } from "../data/entes";

type Municipio = [id: number, nome: string, uf: string, dominio: string | 0];

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const LIMITE = 60;

export default function Diretorio() {
  const [lista, setLista] = useState<Municipio[] | null>(null);
  const [erro, setErro] = useState(false);
  const [texto, setTexto] = useState("");
  const [uf, setUf] = useState("");
  const consulta = useDeferredValue(texto);

  useEffect(() => {
    fetch("/dados/municipios.json")
      .then((r) => r.json())
      .then((j) => setLista(j.municipios))
      .catch(() => setErro(true));
  }, []);

  const filtrados = useMemo(() => {
    if (!lista) return [];
    const q = semAcento(consulta.trim());
    return lista.filter((m) => (!uf || m[2] === uf) && (!q || semAcento(m[1]).includes(q)));
  }, [lista, consulta, uf]);

  return (
    <div className="dir">
      <div className="dir-filtros">
        <label className="vidro dir-campo">
          <span className="sr">Nome do município</span>
          <input
            type="search"
            placeholder="Procure um município"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="dir-uf">
          <span className="sr">Estado</span>
          <select value={uf} onChange={(e) => setUf(e.target.value)}>
            <option value="">Todos os estados</option>
            {ESTADOS.map((e) => <option key={e.uf} value={e.uf}>{e.nome}</option>)}
          </select>
        </label>
      </div>

      {erro && <p className="aviso">Não foi possível carregar o diretório.</p>}
      {!lista && !erro && <div className="esqueleto" style={{ height: 240 }} />}

      {lista && (
        <>
          <p className="rotulo dir-contagem">
            {filtrados.length.toLocaleString("pt-BR")} município{filtrados.length !== 1 ? "s" : ""}
            {filtrados.length > LIMITE ? ` · mostrando ${LIMITE}, refine a busca` : ""}
          </p>
          <table className="tabela dir-tabela">
            <thead>
              <tr><th>Município</th><th>UF</th><th>Prefeitura</th><th>Transparência</th><th>Controle externo</th></tr>
            </thead>
            <tbody>
              {filtrados.slice(0, LIMITE).map(([id, nome, sigla, dominio]) => {
                const est = estadoPorUf(sigla);
                const tribunal = est?.tcm ?? est?.tce;
                const busca = `https://duckduckgo.com/?q=${encodeURIComponent(`portal da transparência ${nome} ${sigla} folha de pagamento servidores`)}`;
                return (
                  <tr key={id}>
                    <td><strong>{nome}</strong><br /><small className="mono" style={{ color: "var(--tinta-3)" }}>IBGE {id}</small></td>
                    <td className="mono">{sigla}</td>
                    <td>
                      {dominio ? (
                        <a href={`https://${dominio}`} target="_blank" rel="noopener noreferrer">{dominio} ↗</a>
                      ) : (
                        <span style={{ color: "var(--tinta-3)" }}>domínio fora do padrão</span>
                      )}
                    </td>
                    <td><a href={busca} target="_blank" rel="noopener noreferrer">localizar portal ↗</a></td>
                    <td>{tribunal && <a href={tribunal} target="_blank" rel="noopener noreferrer">{est?.tcm ? "TCM" : "TCE"}-{sigla} ↗</a>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      <style>{`
        .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
        .dir-filtros{display:flex;gap:14px;flex-wrap:wrap;margin:8px 0 18px}
        .dir-campo{flex:1 1 320px;display:flex;padding:4px 22px}
        .dir-campo input{flex:1;border:0;background:transparent;outline:none;font:400 18px var(--texto);padding:12px 0;color:var(--tinta)}
        .dir-uf select{height:100%;min-height:52px;border-radius:999px;border:1px solid var(--linha-forte);background:transparent;
          font:500 14px var(--texto);padding:0 18px;color:var(--tinta);cursor:pointer}
        .dir-contagem{margin:6px 0 10px}
        .dir-tabela td{font-size:14px}
        .dir-tabela td a{text-decoration:none;border-bottom:1px solid var(--linha)}
        @media (max-width:760px){.dir-tabela th:nth-child(5),.dir-tabela td:nth-child(5){display:none}}
      `}</style>
    </div>
  );
}
