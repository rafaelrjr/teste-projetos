'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function ChangePasswordForm() {
  const router = useRouter();
  const supabase = createClient();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Use pelo menos 8 caracteres.');
    if (password !== confirm) return setError('As duas senhas não são iguais.');
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setError(
        error.message.toLowerCase().includes('different')
          ? 'A nova senha precisa ser diferente da atual.'
          : 'Não foi possível trocar a senha. Entre de novo e tente outra vez.'
      );
      return;
    }
    setDone(true);
    setTimeout(() => router.push('/dashboard'), 1500);
  }

  if (done) return <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">Senha alterada. Redirecionando...</p>;

  return (
    <form onSubmit={handleSubmit} className="max-w-sm space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Nova senha</label>
        <input aria-label="Nova senha" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none" />
        <p className="mt-1 text-xs text-gray-500">Mínimo de 8 caracteres.</p>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Repita a nova senha</label>
        <input aria-label="Repita a nova senha" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none" />
      </div>
      {error && <p className="text-sm text-status-danger">{error}</p>}
      <button type="submit" disabled={loading}
        className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
        {loading ? 'Salvando...' : 'Salvar nova senha'}
      </button>
    </form>
  );
}
