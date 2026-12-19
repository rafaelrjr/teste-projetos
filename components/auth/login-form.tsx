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
}: {
  companyName: string;
  logoUrl: string | null;
  // Organização cuja marca está na tela (null = visual neutro do produto).
  organizationId?: string | null;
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={companyName} className="mb-3 h-16 w-16 object-contain" />
          ) : (
            <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">
              {companyName.slice(0, 3).toUpperCase()}
            </div>
          )}
          <h1 className="text-lg font-semibold text-gray-900">{companyName}</h1>
          <p className="text-sm text-gray-500">{PRODUCT_NAME}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">E-mail</label>
            <input aria-label="E-mail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Senha</label>
            <input aria-label="Senha"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
            />
          </div>

          {error && <p className="text-sm text-status-danger">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
          <Link href="/recuperar-senha" className="block text-center text-sm text-gray-500 hover:text-gray-800">
            Esqueci minha senha
          </Link>
        </form>
      </div>
    </div>
  );
}
