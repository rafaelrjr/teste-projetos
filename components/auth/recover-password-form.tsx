'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function RecoverPasswordForm() {
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/minha-senha`,
    });
    setLoading(false);
    if (error) {
      setError('Não foi possível enviar agora. Aguarde um minuto e tente de novo.');
      return;
    }
    setSent(true);
  }

  if (sent) {
    // Mesma resposta exista ou não o e-mail, para não revelar quem tem cadastro.
    return (
      <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">
        Se esse e-mail estiver cadastrado, você receberá em instantes um link para criar a nova senha. Confira também a caixa de spam.
      </p>
    );
  }

  return (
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
      {error && <p className="text-sm text-status-danger">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {loading ? 'Enviando...' : 'Enviar link'}
      </button>
    </form>
  );
}
