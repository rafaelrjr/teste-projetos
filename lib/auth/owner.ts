import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

// Dono do sistema = e-mails listados em OWNER_EMAILS (variável da Vercel, separados por vírgula).
// Não é um papel dentro de nenhuma instituição: serve só para o painel /dono.
function ownerEmails(): string[] {
  return (process.env.OWNER_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function currentOwnerEmail(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const email = user?.email?.toLowerCase();
  return email && ownerEmails().includes(email) ? email : null;
}

// Para páginas: quem não é dono recebe "não encontrado" (a página nem parece existir).
export async function requireOwnerPage(): Promise<string> {
  const email = await currentOwnerEmail();
  if (!email) notFound();
  return email;
}
