import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute = request.nextUrl.pathname.startsWith('/login');
  // Página pública de verificação de item (aberta pelo QR Code da
  // etiqueta) — de propósito acessível SEM login. Mostra só informações
  // básicas e somente leitura de UM item específico, nunca a lista de
  // projetos nem nada editável (ver app/verificar/[projectId]/[itemId]).
  const isPublicRoute =
    request.nextUrl.pathname.startsWith('/verificar') ||
    // Página de demonstração (dados fictícios) usada no site
    request.nextUrl.pathname === '/exemplo' ||
    request.nextUrl.pathname.startsWith('/v/') ||
    // Recuperação de senha: a pessoa ainda não está logada
    request.nextUrl.pathname.startsWith('/recuperar-senha') ||
    // Cadastro de novas instituições e textos legais
    request.nextUrl.pathname.startsWith('/cadastro') ||
    request.nextUrl.pathname.startsWith('/termos') ||
    request.nextUrl.pathname.startsWith('/privacidade') ||
    request.nextUrl.pathname.startsWith('/auth/') ||
    // Rotina de backup programado (a Vercel chama com a senha CRON_SECRET, conferida na própria rota)
    request.nextUrl.pathname.startsWith('/api/cron/') ||
    // Webhook do Asaas (chamado pelo servidor do Asaas, sem login; a rota confere o token própria)
    request.nextUrl.pathname.startsWith('/api/webhooks/') ||
    request.nextUrl.pathname === '/api/interesse' ||
    // App instalável: o navegador busca manifesto, ícones, serviço e tela offline sem estar logado
    request.nextUrl.pathname === '/manifest.webmanifest' ||
    request.nextUrl.pathname.startsWith('/pwa-icon/') ||
    request.nextUrl.pathname === '/sw.js' ||
    request.nextUrl.pathname === '/offline';

  if (!user && !isAuthRoute && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
