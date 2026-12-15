// Estatísticas do diretório de municípios, lidas em tempo de build.
import { readFileSync } from "node:fs";

type Linha = [number, string, string, string | 0];
const dados = JSON.parse(readFileSync("public/dados/municipios.json", "utf-8")) as { geradoEm: string; municipios: Linha[] };

export const totalMunicipios = dados.municipios.length;
export const municipiosComDominio = dados.municipios.filter((m) => m[3]).length;
export const diretorioGeradoEm = dados.geradoEm;
export const municipiosPorUf = (uf: string) => dados.municipios.filter((m) => m[2] === uf).length;
