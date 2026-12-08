import { createClient } from '@/lib/supabase/server';

const BUCKET = 'project-documents';

export type ReportFileKind = 'image' | 'pdf' | 'other';

// Tipo do arquivo pela extensão do nome. Word (.doc/.docx) e outros não
// podem ser exibidos dentro do relatório — aparecem só citados.
export function fileKind(nameOrPath: string): ReportFileKind {
  const ext = nameOrPath.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  return 'other';
}

// O sistema guarda os arquivos como "{projeto}/{pasta}/{código único}-{nome original}".
// Para mostrar no relatório, tira o caminho e o código único.
export function displayFileName(path: string): string {
  return (path.split('/').pop() ?? path).replace(/^[0-9a-f-]{36}-/, '');
}

// Gera, de uma vez só, links temporários (1 hora) para vários arquivos do
// bucket privado. Devolve um mapa caminho -> link; arquivo que não puder
// ser acessado simplesmente fica fora do mapa.
export async function signReportPaths(paths: string[], expiresInSeconds = 60 * 60): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  const result = new Map<string, string>();
  if (unique.length === 0) return result;

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, expiresInSeconds);
  if (error || !data) {
    console.error('Erro ao gerar links dos arquivos do relatório:', error);
    return result;
  }

  unique.forEach((path, i) => {
    const url = data[i]?.signedUrl;
    if (url) result.set(path, url);
  });
  return result;
}
