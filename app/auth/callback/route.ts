import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Destino do link enviado por e-mail (recuperação de senha). Troca o código
// por uma sessão e leva a pessoa para a tela de nova senha.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // Só aceita caminhos internos, para não virar redirecionamento aberto.
  const nextParam = searchParams.get('next') ?? '/minha-senha';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/minha-senha';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/recuperar-senha?erro=link`);
}
