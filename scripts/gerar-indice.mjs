// Gera o índice estático de nomes e as fichas locais, publicado junto com o site (Cloudflare Pages, gratuito).
// Saída: dados-brutos/indice/v/<versão>/… e dados-brutos/indice/atual.json (aponta a versão vigente).
//
//   p/<PREFIXO>.json  palavra -> lista de posições (delta), por prefixo de letras
//   r/<n>.json        registros de exibição, em ordem alfabética, BLOCO por arquivo
//   f/<balde>.json    fichas de estados e municípios (cadastro + remuneração mensal), por id
//
// Posição codificada na lista de cada palavra: pos * 8 + esfera * 2 + (palavra é o primeiro nome ? 1 : 0)
// (esfera: 0 União, 1 estadual, 2 municipal). Assim o navegador agrupa e ordena sem baixar os registros.
//
// Uso: npm run indice:gerar
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lerFederal } from "./indice-federal.mjs";
import { lerLocais } from "./estados/indice.mjs";

const RAIZ = join("dados-brutos", "indice");
const BLOCO = 1000; // registros por arquivo r/ (menor = menos bytes por página de resultados)
const BALDES = 2048; // arquivos f/
const LIMITE_PREFIXO = 400_000; // bytes aproximados por arquivo p/ antes de dividir o prefixo
const IGNORAR = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);
// Esfera de cada fonte local (espelha ESTADOS_AUTOMATICOS em src/data/entes.ts)
const MUNICIPAIS = new Set(["CE-FOR"]);

const normalizar = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();

const federal = await lerFederal();
const { pessoas: locais, meses } = await lerLocais();

// ---- Todos em ordem alfabética ----
const todos = [];
for (const s of federal.values()) todos.push({ f: "F", id: s.id, esfera: 0, nome: normalizar(s.nome), s });
for (const [id, p] of locais) todos.push({ f: p.uf, id, esfera: MUNICIPAIS.has(p.uf) ? 2 : 1, nome: normalizar(p.nome), s: p });
todos.sort((a, b) => (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : a.esfera - b.esfera || (a.id < b.id ? -1 : 1)));
console.error(`Total: ${todos.length} registros`);

const versao = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const destino = join(RAIZ, "v", versao);
if (existsSync(RAIZ)) rmSync(RAIZ, { recursive: true, force: true });
for (const d of ["p", "r", "f"]) mkdirSync(join(destino, d), { recursive: true });

// ---- r/: registros de exibição ----
// [fonte, id, nome, cpf, cargo, órgão, situação, vínculo, uf, matrícula]
const registro = (x) => [x.f, String(x.id), x.s.nome, x.s.cpf ?? null, x.s.cargo ?? null, x.s.orgao ?? null, x.s.situacao ?? null, x.s.vinculo ?? null, x.s.uf ?? null, x.s.matricula ?? null];
for (let i = 0; i < todos.length; i += BLOCO) {
  writeFileSync(join(destino, "r", `${i / BLOCO}.json`), JSON.stringify(todos.slice(i, i + BLOCO).map(registro)));
}

// ---- f/: fichas locais por balde ----
const baldes = Array.from({ length: BALDES }, () => ({}));
for (const [id, p] of locais) {
  baldes[id % BALDES][id] = [p.uf, p.nome, p.cpf, p.cargo, p.orgao, p.situacao, p.vinculo, p.matricula, p.meses];
}
baldes.forEach((b, i) => writeFileSync(join(destino, "f", `${i}.json`), JSON.stringify(b)));

// ---- p/: palavras -> posições ----
const palavras = new Map();
todos.forEach((x, pos) => {
  const tokens = x.nome.split(" ").filter((t) => t.length > 1 && !IGNORAR.has(t));
  const vistos = new Map();
  tokens.forEach((t, i) => vistos.set(t, (vistos.get(t) ?? 0) | (i === 0 ? 1 : 0)));
  for (const [t, primeiro] of vistos) {
    let l = palavras.get(t);
    if (!l) palavras.set(t, (l = []));
    l.push(pos * 8 + x.esfera * 2 + primeiro);
  }
});
// Tamanho aproximado de cada palavra no JSON (deltas costumam ter 1–5 dígitos)
const tamanho = (t) => t.length + 4 + palavras.get(t).length * 4;

/** Divide grupos grandes de palavras por prefixos mais longos, até caberem no limite */
const prefixos = [];
function agrupar(chave, lista) {
  const total = lista.reduce((s, t) => s + tamanho(t), 0);
  if (total <= LIMITE_PREFIXO || lista.every((t) => t.length <= chave.length)) return prefixos.push([chave, lista]);
  const exatas = lista.filter((t) => t.length === chave.length);
  if (exatas.length) prefixos.push([chave, exatas]);
  const filhos = new Map();
  for (const t of lista) if (t.length > chave.length) {
    const k = t.slice(0, chave.length + 1);
    (filhos.get(k) ?? filhos.set(k, []).get(k)).push(t);
  }
  for (const [k, l] of filhos) agrupar(k, l);
}
const porDuas = new Map();
for (const t of palavras.keys()) {
  const k = t.slice(0, 2);
  (porDuas.get(k) ?? porDuas.set(k, []).get(k)).push(t);
}
for (const [k, l] of porDuas) agrupar(k, l);

for (const [chave, lista] of prefixos) {
  const obj = {};
  for (const t of lista.sort()) {
    const l = palavras.get(t);
    // Delta: primeiro valor absoluto, depois diferenças
    obj[t] = l.map((v, i) => (i ? v - l[i - 1] : v));
  }
  writeFileSync(join(destino, "p", `${chave}.json`), JSON.stringify(obj));
}

// ---- metadados ----
const porFonte = {};
for (const p of locais.values()) porFonte[p.uf] = (porFonte[p.uf] ?? 0) + 1;
const meta = {
  versao,
  geradoEm: new Date().toISOString(),
  total: todos.length,
  bloco: BLOCO,
  baldes: BALDES,
  prefixos: prefixos.map(([k]) => k).sort(),
  federal: { total: federal.size },
  locais: { total: locais.size, porFonte, meses },
};
writeFileSync(join(destino, "meta.json"), JSON.stringify(meta));
// atual.json fica fora da pasta versionada e sem cache longo: é o que diz ao navegador qual versão usar
writeFileSync(join(RAIZ, "atual.json"), JSON.stringify({ versao }));

const arquivos = prefixos.length + Math.ceil(todos.length / BLOCO) + BALDES + 2;
console.error(`Índice ${versao}: ${palavras.size} palavras em ${prefixos.length} arquivos de prefixo, ${arquivos} arquivos no total`);
console.error(`Memória: pico aproximado ${(process.memoryUsage().rss / 1e9).toFixed(1)} GB (RSS ao final)`);
