'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { signUpInstitution } from '@/lib/actions/cadastro';
import type { UserFormState } from '@/lib/actions/configuracoes';
import { MaskedInput } from '@/components/ui/masked-input';
import type { MaskKind } from '@/lib/utils/masks';

function Field({ label, name, type = 'text', autoComplete, hint, errors, mask }: { label: string; name: string; type?: string; autoComplete?: string; hint?: string; errors?: string[]; mask?: MaskKind }) {
  const cls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      {mask ? (
        <MaskedInput id={name} name={name} mask={mask} required autoComplete={autoComplete} className={cls} />
      ) : (
        <input id={name} name={name} type={type} required autoComplete={autoComplete} className={cls} />
      )}
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
      {errors?.[0] && <p className="mt-1 text-xs text-status-danger">{errors[0]}</p>}
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<UserFormState, FormData>(signUpInstitution, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Nome da instituição" name="company_name" autoComplete="organization" errors={state.errors?.company_name} />
      <Field label="CNPJ" name="cnpj" mask="cnpj" hint="Cada CNPJ tem um único cadastro." errors={state.errors?.cnpj} />
      <hr className="border-gray-100" />
      <Field label="Seu nome" name="full_name" autoComplete="name" hint="Você será o administrador da instituição." errors={state.errors?.full_name} />
      <Field label="Seu e-mail" name="email" type="email" autoComplete="email" errors={state.errors?.email} />
      <Field label="Crie uma senha" name="password" type="password" autoComplete="new-password" hint="Mínimo de 8 caracteres." errors={state.errors?.password} />

      {/* Campo-isca contra robôs: deve ficar vazio. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Site<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <label className="flex items-start gap-2 text-xs text-gray-600">
        <input type="checkbox" name="accept" className="mt-0.5" required />
        <span>
          Li e aceito os <Link href="/termos" target="_blank" className="underline">Termos de Uso</Link> e a{' '}
          <Link href="/privacidade" target="_blank" className="underline">Política de Privacidade</Link>.
        </span>
      </label>
      {state.errors?.accept && <p className="text-xs text-status-danger">{state.errors.accept[0]}</p>}
      {state.error && <p className="rounded-md bg-red-50 p-3 text-sm text-status-danger">{state.error}</p>}

      <button type="submit" disabled={pending}
        className="w-full rounded-md bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
        {pending ? 'Criando...' : 'Criar conta e começar o teste grátis'}
      </button>
    </form>
  );
}
