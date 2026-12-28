import { createClient } from '@/lib/supabase/server';
import type { Asset, Filing, FilingAnswer, FilingFile } from '@/lib/prestacao/sigef';

// `ready` fica falso enquanto o SQL desta atualização não tiver sido rodado.
export async function getSigefData(projectId: string) {
  const supabase = await createClient();
  const [filings, answers, files, assets] = await Promise.all([
    supabase.from('project_filings').select('*').eq('project_id', projectId),
    supabase.from('project_filing_items').select('*').eq('project_id', projectId),
    supabase.from('project_filing_files').select('*').eq('project_id', projectId).order('uploaded_at'),
    supabase.from('project_assets').select('*').eq('project_id', projectId).order('created_at'),
  ]);
  return {
    ready: !filings.error && !answers.error && !files.error && !assets.error,
    filings: (filings.data ?? []) as Filing[],
    answers: (answers.data ?? []) as FilingAnswer[],
    files: (files.data ?? []) as FilingFile[],
    assets: (assets.data ?? []) as Asset[],
  };
}
