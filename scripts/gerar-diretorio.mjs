// Gera public/dados/municipios.json a partir da API de localidades do IBGE.
// Para cada município, verifica via DNS (DoH da Cloudflare) se existe o domínio
// oficial no padrão <nome>.<uf>.gov.br — padrão adotado pela maioria das prefeituras.
// Uso: node scripts/gerar-diretorio.mjs
import { writeFile, mkdir } from "node:fs/promises";

const IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios";
const DOH = "https://cloudflare-dns.com/dns-query";
const CONCORRENCIA = 32;

const slug = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

async function resolve(host) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const r = await fetch(`${DOH}?name=${host}&type=A`, { headers: { accept: "application/dns-json" } });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      // Status 0 = NOERROR; exige ao menos uma resposta
      return j.Status === 0 && Array.isArray(j.Answer) && j.Answer.length > 0;
    } catch {
      await new Promise((ok) => setTimeout(ok, 500 * (tentativa + 1)));
    }
  }
  return false;
}

async function dominioOficial(nome, uf) {
  const base = `${slug(nome)}.${uf.toLowerCase()}.gov.br`;
  if (await resolve(`www.${base}`)) return `www.${base}`;
  if (await resolve(base)) return base;
  return null;
}

const lista = await (await fetch(IBGE)).json();
const municipios = lista.map((m) => {
  // A API às vezes traz microrregiao nula; usa regiao-imediata como fallback
  const uf =
    m.microrregiao?.mesorregiao?.UF?.sigla ?? m["regiao-imediata"]?.["regiao-intermediaria"]?.UF?.sigla;
  return { id: m.id, nome: m.nome, uf };
});

let feitos = 0;
const fila = [...municipios];
async function trabalhador() {
  while (fila.length) {
    const m = fila.shift();
    m.dominio = await dominioOficial(m.nome, m.uf);
    if (++feitos % 500 === 0) console.log(`${feitos}/${municipios.length}`);
  }
}
await Promise.all(Array.from({ length: CONCORRENCIA }, trabalhador));

municipios.sort((a, b) => a.uf.localeCompare(b.uf) || a.nome.localeCompare(b.nome, "pt-BR"));
// Formato compacto: [codigoIBGE, nome, uf, dominio|0]
const saida = municipios.map((m) => [m.id, m.nome, m.uf, m.dominio ?? 0]);
await mkdir("public/dados", { recursive: true });
await writeFile("public/dados/municipios.json", JSON.stringify({ geradoEm: new Date().toISOString(), municipios: saida }));
const comDominio = municipios.filter((m) => m.dominio).length;
console.log(`Total: ${municipios.length} | com domínio .gov.br verificado: ${comDominio}`);
