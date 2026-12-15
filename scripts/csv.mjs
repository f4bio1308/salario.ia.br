// Utilitários compartilhados pelos geradores de índice (federal e estaduais).

/** Separa uma linha CSV com campos entre aspas ("" escapa aspas). */
export function campos(linha, sep = ";") {
  const out = [];
  let i = 0;
  while (i < linha.length) {
    if (linha[i] === '"') {
      let v = "";
      i++;
      while (i < linha.length) {
        if (linha[i] === '"' && linha[i + 1] === '"') { v += '"'; i += 2; }
        else if (linha[i] === '"') { i++; break; }
        else v += linha[i++];
      }
      out.push(v);
      if (linha[i] === sep) i++;
    } else {
      const fim = linha.indexOf(sep, i);
      out.push(fim === -1 ? linha.slice(i) : linha.slice(i, fim));
      i = fim === -1 ? linha.length : fim + 1;
    }
  }
  return out;
}

/** Literal SQL (aspas simples escapadas) */
export const sql = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
