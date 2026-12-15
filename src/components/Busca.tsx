// Campo de busca por nome ou CPF, com o efeito de vidro líquido.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cpfValido, pareceCpf, somenteDigitos } from "../lib/formatos";

interface Props {
  inicial?: string;
  grande?: boolean;
  autoFoco?: boolean;
}

function dica(valor: string): { texto: string; erro?: boolean } {
  const v = valor.trim();
  if (!v) return { texto: "Nome completo ou CPF. Ex.: Maria Aparecida de Souza" };
  if (/^[\d.\-\s]+$/.test(v)) {
    const n = somenteDigitos(v).length;
    if (n < 11) return { texto: `CPF: faltam ${11 - n} dígito${11 - n > 1 ? "s" : ""}` };
    if (n > 11) return { texto: "CPF tem 11 dígitos", erro: true };
    return cpfValido(v) ? { texto: "CPF válido — busca exata" } : { texto: "CPF inválido: confira os dígitos", erro: true };
  }
  if (v.split(/\s+/).length < 2) return { texto: "Inclua ao menos um sobrenome" };
  return { texto: "Busca por nome — use o nome como aparece em documentos" };
}

/** Formata CPF enquanto digita (000.000.000-00) */
function formatarCpf(v: string) {
  const d = somenteDigitos(v).slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export default function Busca({ inicial = "", grande = false, autoFoco = false }: Props) {
  const [valor, setValor] = useState(inicial);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const info = dica(valor);

  useEffect(() => {
    if (autoFoco && window.matchMedia("(min-width: 760px)").matches) campo.current?.focus();
  }, [autoFoco]);

  function aoDigitar(v: string) {
    setValor(/^[\d.\-\s]+$/.test(v) && v.trim() ? formatarCpf(v) : v);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const v = valor.trim();
    if (!v || info.erro) return campo.current?.focus();
    if (!pareceCpf(v) && v.split(/\s+/).length < 2) return campo.current?.focus();
    setEnviando(true);
    // CPF nunca vai na URL (não fica em logs nem no histórico): segue pela sessão da aba
    if (pareceCpf(v)) {
      sessionStorage.setItem("consulta-cpf", somenteDigitos(v));
      window.location.href = "/buscar?tipo=cpf";
    } else {
      window.location.href = `/buscar?q=${encodeURIComponent(v)}`;
    }
  }

  return (
    <form role="search" onSubmit={enviar} className="busca" data-grande={grande || undefined}>
      <div className="vidro refrata busca-caixa">
        <svg className="busca-lupa" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <label htmlFor="q" className="sr">Nome ou CPF do servidor</label>
        <input
          ref={campo}
          id="q"
          name="q"
          type="search"
          inputMode="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Nome ou CPF do servidor"
          value={valor}
          onChange={(e) => aoDigitar(e.target.value)}
          aria-describedby="q-dica"
        />
        <button className="botao" type="submit" disabled={enviando}>
          {enviando ? "Consultando…" : "Consultar"}
        </button>
      </div>
      <p id="q-dica" className="busca-dica mono" data-erro={info.erro || undefined} aria-live="polite">
        {info.texto}
      </p>
      <style>{`
        .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
        .busca{width:100%;max-width:760px}
        .busca-caixa{display:flex;align-items:center;gap:12px;padding:8px 8px 8px 22px}
        .busca-lupa{width:22px;height:22px;flex:none;color:var(--tinta-2)}
        .busca input{flex:1;min-width:0;border:0;background:transparent;outline:none;color:var(--tinta);
          font:400 19px/1.2 var(--texto);padding:12px 0}
        .busca input::placeholder{color:var(--tinta-3)}
        .busca input::-webkit-search-cancel-button{display:none}
        .busca[data-grande] .busca-caixa{padding:10px 10px 10px 26px}
        .busca[data-grande] input{font-size:clamp(18px,2.2vw,23px);padding:16px 0}
        .busca[data-grande] .botao{height:58px;padding:0 30px;font-size:15px}
        .busca-dica{margin:12px 0 0 26px;font-size:12px;color:var(--tinta-2);letter-spacing:.02em;min-height:1.4em}
        .busca-dica[data-erro]{color:var(--carimbo)}
        .busca-caixa:focus-within{box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1.5px var(--tinta),0 22px 60px -18px rgba(60,30,10,.5)}
        @media (max-width:560px){.busca .botao{padding:0 16px}.busca-caixa{padding-left:16px}}
      `}</style>
    </form>
  );
}
