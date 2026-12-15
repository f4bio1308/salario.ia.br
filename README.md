# salario.ia.br

Portal para consultar a remuneração de servidores públicos brasileiros, usando **apenas dados abertos oficiais**
(Lei 12.527/2011, LAI). A busca aceita nome ou CPF.

**Custo de operação: zero.** O site roda no plano gratuito do Cloudflare Pages e se atualiza sozinho todo mês
pelo GitHub Actions (gratuito para repositório público). Não há banco de dados.

## Cobertura atual

| Esfera | Como funciona |
|---|---|
| União — Executivo civil e militar | **Nome:** índice estático com 1.991.298 pessoas (ativos, aposentados e pensionistas: SIAPE, militares e BACEN), montado a partir do cadastro mensal da CGU. **CPF:** API do Portal da Transparência. **Remuneração:** API ao vivo, com histórico de 12 meses |
| União — Legislativo, Judiciário e MP | Links diretos para os portais oficiais |
| Estados — MG, PE, SC e CE · Município — Fortaleza | **Nome e remuneração:** índice estático com 1.305.116 vínculos e os 3 últimos meses publicados (MG, PE, CE e Fortaleza até o líquido; SC só publica o bruto) |
| Demais estados + DF | Portal da transparência, TCE e TCM com endereço conferido |
| 5.571 municípios | Cadastro do IBGE; domínio `nome.uf.gov.br` conferido no DNS (5.239 encontrados) |

## Como funciona (arquitetura de custo zero)

```
GitHub Actions (todo dia 12)                   Cloudflare Pages (gratuito)
  1. baixa os arquivos oficiais    ──deploy──▶   site estático + /indice/ (~1 GB, ~7.400 arquivos)
  2. gera o índice estático                      Pages Function /api (só União: CPF e ficha ao vivo)
  3. build + publica
```

- **Busca por nome** roda no navegador. O índice é dividido em arquivos pequenos: palavras por prefixo (`p/`),
  registros em ordem alfabética (`r/`) e fichas de estados e municípios (`f/`). Uma busca típica baixa
  de 5 a 20 arquivos (100 KB a 1 MB comprimidos) e leva menos de 2 segundos.
- **Fichas de estados e municípios** vêm de `f/<id % 2048>.json`, sem servidor.
- **CPF e ficha federal** passam pela API (`functions/api/[[rota]].ts`), que consulta o Portal da Transparência
  com a chave guardada como segredo. É o único uso de Functions (limite gratuito: 100 mil requisições/dia).
- Cada geração fica numa pasta versionada (`/indice/v/<versão>/`, cache de 1 ano). `/indice/atual.json`
  (sem cache) indica a versão vigente, então ninguém mistura arquivos de meses diferentes.

## Estrutura

```
functions/api/[[rota]].ts      ponte Pages Functions -> Hono
src/api/app.ts                 POST /api/busca (CPF), GET /api/federal/servidor/:id
src/api/federal.ts             cliente da API do Portal da Transparência (com cache no edge)
src/lib/indice.ts              busca por nome e fichas locais no navegador (lê /indice/)
src/lib/                       formatos (CPF, moeda, datas) e tipos compartilhados
src/data/entes.ts              diretório curado: União, estados e fontes automáticas
src/components/                Busca, Resultados, Ficha, Diretorio, Gradiente
src/pages/                     /, /buscar, /servidor, /entes, /metodologia
scripts/baixar-federal.mjs     baixa o cadastro mensal da CGU
scripts/estados/baixar.mjs     baixa as folhas de estados e municípios (3 meses)
scripts/gerar-indice.mjs       gera dados-brutos/indice/ a partir dos dois leitores abaixo
scripts/indice-federal.mjs     leitor do cadastro federal
scripts/estados/indice.mjs     leitores (adaptadores) de cada estado e município
scripts/gerar-diretorio.mjs    gera public/dados/municipios.json (IBGE + DNS)
.github/workflows/publicar.yml atualização mensal e publicação
```

## Colocar no ar (uma vez só)

Estes passos usam as suas contas, então é você quem os faz. Tudo é gratuito.

### 1. Cloudflare: projeto e chave da API federal

```bash
npx wrangler login
npx wrangler pages project create salario-ia-br --production-branch main
npx wrangler pages secret put CHAVE_API_DADOS --project-name salario-ia-br
```

O último comando pede a chave do Portal da Transparência (a mesma do `.dev.vars`): cole e tecle Enter.

### 2. Cloudflare: token para o GitHub publicar

1. Em <https://dash.cloudflare.com/profile/api-tokens>, clique em **Create Token** e depois em **Create Custom Token**.
2. Em **Permissions**, escolha **Account › Cloudflare Pages › Edit**.
3. Crie o token e copie-o (ele só aparece uma vez).
4. Anote também o **Account ID**, que aparece em *Workers & Pages*, na lateral direita.

### 3. GitHub: repositório público

Use repositório **público**: o Actions é ilimitado e a máquina tem 16 GB de memória (a geração do índice usa cerca de 7 GB).
Só o código vai para o repositório; os dados ficam de fora (`.gitignore`).

Crie o repositório vazio em <https://github.com/new> e depois rode:

```bash
git init
git add .
git commit -m "salario.ia.br"
git branch -M main
git remote add origin https://github.com/<seu-usuario>/salario.ia.br.git
git push -u origin main
```

### 4. GitHub: segredos

No repositório, abra **Settings › Secrets and variables › Actions › New repository secret** e crie:

| Nome | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | o token do passo 2 |
| `CLOUDFLARE_ACCOUNT_ID` | o Account ID do passo 2 |

### 5. Primeira publicação

O `git push` do passo 3 já dispara a publicação, mas ela falha porque os segredos ainda não existiam.
Depois de criá-los, abra a aba **Actions**, escolha **Atualizar e publicar** e clique em **Run workflow**.
A primeira execução baixa cerca de 2 GB de dados oficiais, gera o índice e publica, em torno de 40 minutos. Depois disso:

- **todo dia 12**, o site se atualiza sozinho com as folhas mais recentes;
- **cada `git push`** publica o código novo, reaproveitando o último índice (alguns minutos).

### 6. Domínio

No painel do Cloudflare, abra **Workers & Pages › salario-ia-br › Custom domains** e adicione `salario.ia.br`.

## Rodar localmente

```bash
npm install
cp .dev.vars.example .dev.vars     # coloque sua chave em CHAVE_API_DADOS
npm run dados:baixar               # baixa os arquivos oficiais para dados-brutos/ (~2 GB)
npm run indice:gerar               # gera dados-brutos/indice/ (~7 min, ~7 GB de memória)
npm run dev:api                    # build + wrangler pages dev em http://127.0.0.1:8788
```

Para editar o frontend com recarga automática, rode `npm run dev:api` num terminal e `npm run dev` em outro:
o Astro encaminha `/api` e `/indice` para o wrangler.

Nesta máquina, `dados-brutos` é um atalho (junction) para `D:\salario.ia.br\dados-brutos`.

## Fontes de dados

### União (CGU)

`scripts/baixar-federal.mjs` baixa de `dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/servidores/AAAAMM_<tipo>.zip`
o mês mais recente de cada tipo (`Servidores_SIAPE`, `Aposentados_SIAPE`, `Pensionistas_SIAPE`, `Militares`,
`Reserva_Reforma_Militares`, `Pensionistas_DEFESA`, `Servidores_BACEN`, `Aposentados_BACEN`, `Pensionistas_BACEN`).
Ele extrai só o `*_Cadastro.csv` para `dados-brutos/federal/<AAAAMM_tipo>/csv/` e apaga os meses anteriores.

Registros marcados "Sigiloso" pela fonte (ex.: Polícia Federal e ABIN) ficam fora do índice. O CPF já vem mascarado
da fonte, e o script descarta qualquer valor que não esteja mascarado. De pensionistas, não são gravados o nome nem o CPF
do instituidor e do representante legal.

### Estados e municípios

Os estados não têm API por servidor, então o índice guarda o cadastro **e** a remuneração mensal (em centavos)
dos 3 meses mais recentes.

| Fonte | Origem | Arquivo | Observações |
|---|---|---|---|
| MG | dados.mg.gov.br · `remuneracao-servidores-ativos` | 1 CSV/mês (~228 MB, latin1), ativos e inativos | Líquido **inclui** verba indenizatória e jetons do Estado; jetons de estatais ficam à parte |
| PE | dados.pe.gov.br · `remuneracao-de-servidores` | 2 CSV/mês (ativos ~35 MB, inativos ~19 MB) | Créditos = `r_total_vantagens`; líquido = créditos − compulsórios |
| SC | dados.sc.gov.br · `remuneracao-servidores` | 2 CSV/mês (ativos ~22 MB, inativos ~15 MB) | Só valor bruto; sem matrícula (vínculo = nome + CPF mascarado + cargo) |
| CE | cearatransparente.ce.gov.br · `/files/downloads/integration/servers/server_salaries/AAAAMM/servidores_AAAAMM.csv` | 1 CSV/mês (~19 MB, sem cabeçalho, separador vírgula) | Sem CPF/matrícula (vínculo = nome + órgão + cargo); descontos sem detalhamento; meses recentes saem incompletos e são ignorados (`minLinhas`) |
| CE-FOR (Fortaleza) | dados.fortaleza.ce.gov.br · `servidores` | 1 CSV/mês (~23 MB, latin1) | Sem CPF (vínculo = nome + órgão + cargo + admissão); aparece no grupo "Municípios" |

`scripts/estados/baixar.mjs` (`npm run estados:baixar`) baixa os 3 meses completos mais recentes de cada fonte para
`dados-brutos/estados/<código>/` e apaga os que saíram da janela. Ao gerar o índice, o script informa em quantos meses
o líquido publicado não fecha com créditos − descontos (hoje só 45 casos do CE, que já vêm assim da fonte).

O id de cada registro é um hash do vínculo (UF + matrícula etc.), então o link de uma ficha continua válido
entre as atualizações. Para incluir outro estado ou município, acrescente:

- a fonte em `scripts/estados/fontes.mjs`;
- um adaptador em `scripts/estados/indice.mjs`;
- a entrada em `ESTADOS_AUTOMATICOS` (`src/data/entes.ts`);
- se for município, o código em `MUNICIPAIS` (`scripts/gerar-indice.mjs`).

### Limites do plano gratuito do Cloudflare Pages

Cada publicação aceita até 20.000 arquivos (o índice usa ~7.400) e 25 MB por arquivo (o maior tem ~1,5 MB).

## Atualizar o diretório de municípios

```bash
npm run diretorio
```

## Privacidade

- CPF nunca vai na URL: o frontend guarda em `sessionStorage` e envia por `POST`.
- A API não devolve o CPF consultado e mascara qualquer CPF vindo da fonte. O índice só guarda CPF mascarado.
- A busca por nome acontece no navegador de quem consulta: o servidor não recebe nem registra o nome buscado.
- `/buscar`, `/servidor` e `/indice` usam `noindex`; a API envia `X-Robots-Tag: noindex`.

## Próximas fases

2. Outros estados: a maioria só publica a folha em telas de consulta, sem arquivo aberto (SP, RS, PR, DF, RJ, BA…)
3. Judiciário (CNJ) e Ministério Público (CNMP)
4. Municípios por fornecedor de sistema de folha (adaptadores reutilizáveis)
