// Utilitários compartilhados entre o site e a API (sem dependências).

export const somenteDigitos = (s: string) => s.replace(/\D/g, "");

/** Valida CPF pelos dígitos verificadores. */
export function cpfValido(entrada: string): boolean {
  const c = somenteDigitos(entrada);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(c.slice(0, 9), 10) === Number(c[9]) && dv(c.slice(0, 10), 11) === Number(c[10]);
}

/** A consulta parece um CPF? (11 dígitos, com ou sem pontuação) */
export const pareceCpf = (s: string) => /^[\d.\-\s]+$/.test(s.trim()) && somenteDigitos(s).length === 11;

/** Mascara no padrão adotado pelos portais oficiais: ***.123.456-** */
export function mascararCpf(entrada: string): string {
  const c = somenteDigitos(entrada);
  if (c.length !== 11) return entrada;
  return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`;
}

/** Converte valores do Portal da Transparência ("12.345,67", "-1.200,00") para número. */
export function paraNumero(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v !== "string" || !v.trim()) return 0;
  const n = Number(v.replace(/\./g, "").replace(",", ".").replace(/[^\d.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (n: number) => brl.format(n);

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "202611" -> "nov/26" */
export const mesCurto = (aaaamm: string) => `${MESES[Number(aaaamm.slice(4, 6)) - 1]}/${aaaamm.slice(2, 4)}`;
/** "202611" -> "novembro de 2026" */
export const mesLongo = (aaaamm: string) => `${MESES_LONGOS[Number(aaaamm.slice(4, 6)) - 1]} de ${aaaamm.slice(0, 4)}`;

/** Nome próprio em caixa mista: "MARIA DA SILVA" -> "Maria da Silva" */
export function nomeProprio(s: string): string {
  const minusculas = new Set(["da", "de", "do", "das", "dos", "e"]);
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i > 0 && minusculas.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
