'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PRODUCT_NAME } from '@/lib/product';

export function LoginForm({
  companyName,
  logoUrl,
  organizationId,
  footer,
}: {
  companyName: string;
  logoUrl: string | null;
  // Organização cuja marca está na tela (null = visual neutro do produto).
  organizationId?: string | null;
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError('E-mail ou senha inválidos.');
      setLoading(false);
      return;
    }

    // Se a tela é de uma instituição específica (subdomínio/domínio próprio), só
    // entra quem pertence a ela — evita alguém ver a marca de uma e os dados de outra.
    if (organizationId) {
      const { data: userData } = await supabase.auth.getUser();
      const { data: profile } = userData.user
        ? await supabase.from('profiles').select('organization_id').eq('id', userData.user.id).maybeSingle()
        : { data: null };
      if (!profile || profile.organization_id !== organizationId) {
        await supabase.auth.signOut();
        setError('Este usuário não pertence a esta instituição.');
        setLoading(false);
        return;
      }
    }

    router.push('/dashboard');
    router.refresh();
  }

  // Sem instituição identificada: visual do produto (índigo Peo). Com instituição: a cor dela.
  const accent = organizationId ? undefined : { backgroundColor: '#3B33D6' };
  const hasInstitution = Boolean(organizationId);

  return (
    <div className="grid min-h-screen bg-[#F3F2FB] lg:grid-cols-[1.05fr_1fr]">
      {/* Painel da marca Peo Sistemas */}
      <aside className="relative flex flex-col overflow-hidden bg-[#12123A] px-8 py-8 text-white lg:px-14 lg:pb-52 lg:pt-12">
        <div className="relative z-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/peo-sistemas-horizontal-fundo-escuro.svg" alt="Peo Sistemas" className="h-12 w-auto lg:h-[68px]" />
          <p className="mt-3 text-sm text-[#DAD8F0] lg:text-base">Sistemas que põem o trabalho em ordem.</p>
        </div>
        <div className="relative z-10 mt-14 hidden max-w-md lg:block xl:mt-20">
          <p className="mb-4 text-sm font-medium text-[#FFB400]">{PRODUCT_NAME}</p>
          <h2 className="text-4xl font-extrabold leading-[1.1] tracking-tight">Seus projetos e a prestação de contas, em ordem.</h2>
          <p className="mt-4 text-base leading-relaxed text-[#DAD8F0]">
            Orçamentos, notas fiscais, fotos e relatórios no mesmo lugar, prontos para entregar ao financiador.
          </p>
        </div>
        {/* camadas: o recurso gráfico da marca */}
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-6 left-0 right-0 hidden h-44 bg-[#3B33D6] lg:block"
          style={{
            WebkitMaskImage: 'repeating-linear-gradient(to bottom,#000 0,#000 28px,transparent 28px,transparent 40px)',
            maskImage: 'repeating-linear-gradient(to bottom,#000 0,#000 28px,transparent 28px,transparent 40px)',
          }}
        />
      </aside>

      {/* Formulário */}
      <main className="flex flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-7">
            {hasInstitution &&
              (logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt={companyName} className="mb-4 h-14 w-14 object-contain" />
              ) : (
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-base font-bold text-white">
                  {companyName.slice(0, 3).toUpperCase()}
                </div>
              ))}
            <h1 className="text-3xl font-extrabold tracking-tight text-[#12123A]">{hasInstitution ? companyName : 'Entrar'}</h1>
            <p className="mt-1 text-sm text-[#5E5D80]">{hasInstitution ? `Acesse o ${PRODUCT_NAME}` : `Acesse o ${PRODUCT_NAME} com sua conta.`}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#DAD8F0] bg-white p-6 shadow-sm">
            <div>
              <label htmlFor="login-email" className="mb-1 block text-sm font-medium text-[#12123A]">E-mail</label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#DAD8F0] px-3 py-2.5 text-sm focus:border-[#3B33D6] focus:outline-none focus:ring-2 focus:ring-[#3B33D6]/20"
              />
            </div>
            <div>
              <label htmlFor="login-senha" className="mb-1 block text-sm font-medium text-[#12123A]">Senha</label>
              <input
                id="login-senha"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[#DAD8F0] px-3 py-2.5 text-sm focus:border-[#3B33D6] focus:outline-none focus:ring-2 focus:ring-[#3B33D6]/20"
              />
            </div>

            {error && <p role="alert" className="text-sm text-status-danger">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              style={accent}
              className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
            <Link href="/recuperar-senha" className="block text-center text-sm text-[#5E5D80] hover:text-[#12123A]">
              Esqueci minha senha
            </Link>
          </form>

          {footer && <div className="mt-6 text-center text-sm text-[#5E5D80]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
