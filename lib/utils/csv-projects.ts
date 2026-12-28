// Leitura da planilha de projetos (CSV do Excel). Funções puras, sem banco.

export const IMPORT_MAX_ROWS = 200;

export const COLUMNS = [
  { key: 'code', label: 'Código', example: '2026-001' },
  { key: 'year', label: 'Ano', example: '2026' },
  { key: 'title', label: 'Título', example: 'Oficinas de esporte' },
  { key: 'approved_value', label: 'Valor aprovado', example: '50000,00' },
  { key: 'object', label: 'Objeto', example: 'Oficinas semanais para crianças' },
  { key: 'funding', label: 'Fonte de recurso', example: '' },
  { key: 'status', label: 'Status', example: '' },
  { key: 'granting_partner', label: 'Concedente', example: '' },
  { key: 'parliamentary_amendment_number', label: 'Número da emenda', example: '' },
  { key: 'edital_number', label: 'Número do edital', example: '' },
  { key: 'term_type', label: 'Tipo de termo', example: '' },
  { key: 'term_number', label: 'Número do termo', example: '' },
  { key: 'start_date', label: 'Início da vigência', example: '01/03/2026' },
  { key: 'end_date', label: 'Fim da vigência', example: '28/02/2027' },
  { key: 'counterpart_value', label: 'Contrapartida', example: '0' },
  { key: 'notes', label: 'Observações', example: '' },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]['key'];
export type CsvRow = { line: number; values: Partial<Record<ColumnKey, string>> };

export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Separa o CSV respeitando aspas. O Excel em português usa ";".
export function splitCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function readRows(text: string): { rows: CsvRow[]; error?: string } {
  const table = splitCsv(text);
  if (table.length === 0) return { rows: [], error: 'A planilha está vazia.' };
  const keys = table[0].map((h) => COLUMNS.find((c) => normalize(c.label) === normalize(h))?.key);
  const missing = (['code', 'year', 'title', 'approved_value'] as ColumnKey[]).filter((k) => !keys.includes(k));
  if (missing.length) {
    const names = missing.map((k) => COLUMNS.find((c) => c.key === k)!.label).join(', ');
    return { rows: [], error: `Faltam colunas na planilha: ${names}. Use a planilha modelo.` };
  }
  const rows: CsvRow[] = [];
  table.slice(1).forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const values: CsvRow['values'] = {};
    keys.forEach((key, col) => {
      if (key) values[key] = (cells[col] ?? '').trim();
    });
    rows.push({ line: i + 2, values });
  });
  if (rows.length === 0) return { rows, error: 'A planilha não tem nenhum projeto preenchido.' };
  if (rows.length > IMPORT_MAX_ROWS) return { rows: [], error: `Importe no máximo ${IMPORT_MAX_ROWS} projetos por vez.` };
  return { rows };
}

// "R$ 1.234,56", "1234,56", "1.234" e "1234.56" -> número. null = não entendi.
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/R\$|\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100) / 100;
  return n <= 9_999_999_999 ? n : null;
}

// "31/12/2026" ou "2026-12-31" -> "2026-12-31". null = data inválida.
export function parseDate(raw: string): string | null {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!br && !iso) return null;
  const [y, m, d] = br ? [+br[3], +br[2], +br[1]] : [+iso![1], +iso![2], +iso![3]];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function templateCsv(): string {
  const quote = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return '\uFEFF' + [COLUMNS.map((c) => c.label), COLUMNS.map((c) => c.example)].map((r) => r.map(quote).join(';')).join('\r\n') + '\r\n';
}
