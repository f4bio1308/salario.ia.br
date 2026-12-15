// Site estático (Astro) publicado no Cloudflare Pages.
// A API (só União) fica em functions/ (Pages Functions) e roda no mesmo domínio.
// O índice de nomes (dados-brutos/indice, gerado por `npm run indice:gerar`) é copiado para dist/indice no build.
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";

const INDICE = fileURLToPath(new URL("./dados-brutos/indice", import.meta.url));

/** Copia o índice estático para o site publicado (fica fora de public/ para não pesar no `astro dev`) */
const copiarIndice = {
  name: "copiar-indice",
  hooks: {
    "astro:build:done": ({ dir, logger }) => {
      if (!existsSync(INDICE)) return logger.warn("dados-brutos/indice não existe: rode `npm run indice:gerar`. A busca por nome não funcionará.");
      cpSync(INDICE, fileURLToPath(new URL("./indice", dir)), { recursive: true });
      logger.info("Índice de nomes copiado para dist/indice");
    },
  },
};

export default defineConfig({
  site: "https://salario.ia.br",
  output: "static",
  trailingSlash: "ignore",
  integrations: [react(), copiarIndice],
  vite: {
    server: {
      // Em `npm run dev`, encaminha /api e /indice para o `wrangler pages dev` (porta 8788)
      proxy: { "/api": "http://127.0.0.1:8788", "/indice": "http://127.0.0.1:8788" },
    },
  },
});
