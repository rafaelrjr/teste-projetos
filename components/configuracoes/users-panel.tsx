'use client';

import { useActionState, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X, UserCircle } from 'lucide-react';
import { createUserAccount, updateUserRole, toggleUserActive, type UserFormState } from '@/lib/actions/configuracoes';

type Profile = {
  id: string;
  full_name: string;
  role: 'admin' | 'gestor' | 'colaborador';
  active: boolean;
};

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  colaborador: 'Colaborador',
};

export function UsersPanel({ users, currentUserId }: { users: Profile[]; currentUserId: string }) {
  const [showForm, setShowForm] = useState(false);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [state, formAction, pending] = useActionState<UserFormState, FormData>(
    async (prevState, formData) => {
      const result = await createUserAccount(prevState, formData);
      if (result.message) {
        formRef.current?.reset();
        setShowForm(false);
        router.refresh();
      }
      return result;
    },
    {}
  );

  function handleRoleChange(userId: string, role: string) {
    startTransition(async () => {
      const result = await updateUserRole(userId, role as 'admin' | 'gestor' | 'colaborador');
      if (result.error) alert(result.error);
      else router.refresh();
    });
  }

  function handleToggleActive(userId: string, active: boolean) {
    startTransition(async () => {
      const result = await toggleUserActive(userId, active);
      if (result.error) alert(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 space-y-2">
        {users.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3 text-sm">
            <div className="flex items-center gap-2">
              <UserCircle size={20} className="text-gray-400" />
              <div>
                <p className="text-gray-800">
                  {u.full_name} {u.id === currentUserId && <span className="text-xs text-gray-400">(você)</span>}
                </p>
                {!u.active && <p className="text-xs text-status-danger">Desativado</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={u.role}
                disabled={isPending || u.id === currentUserId}
                onChange={(e) => handleRoleChange(u.id, e.target.value)}
                className="rounded-md border border-gray-300 px-2 py-1 text-xs disabled:opacity-50"
              >
                {Object.entries(ROLE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {u.id !== currentUserId && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleActive(u.id, !u.active)}
                  className={`rounded-md border px-2 py-1 text-xs ${
                    u.active ? 'border-gray-300 text-gray-600 hover:bg-gray-50' : 'border-status-ok/30 text-status-ok'
                  }`}
                >
                  {u.active ? 'Desativar' : 'Reativar'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {!showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Plus size={14} />
          Adicionar usuário
        </button>
      ) : (
        <form ref={formRef} action={formAction} className="rounded-lg bg-gray-50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-800">Novo usuário</span>
            <button type="button" onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-700">
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-600">Nome completo</label>
              <input aria-label="Nome completo" name="full_name" required className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
              {state.errors?.full_name && <p className="mt-1 text-xs text-status-danger">{state.errors.full_name[0]}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-600">E-mail</label>
              <input aria-label="E-mail" name="email" type="email" required className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
              {state.errors?.email && <p className="mt-1 text-xs text-status-danger">{state.errors.email[0]}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Senha provisória</label>
              <input aria-label="Senha provisória" name="password" type="text" required minLength={8} className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
              {state.errors?.password && <p className="mt-1 text-xs text-status-danger">{state.errors.password[0]}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Papel</label>
              <select aria-label="Papel" name="role" defaultValue="colaborador" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm">
                <option value="colaborador">Colaborador</option>
                <option value="gestor">Gestor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          {state.error && <p className="mt-2 text-xs text-status-danger">{state.error}</p>}

          <p className="mt-2 text-xs text-gray-400">
            Repasse a senha provisória para a pessoa por um canal seguro. Depois de entrar, ela pode
            trocar a senha em "Minha senha" (menu lateral) ou usar "Esqueci minha senha" na tela de login.
          </p>

          <button
            type="submit"
            disabled={pending}
            className="mt-3 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {pending ? 'Criando...' : 'Criar usuário'}
          </button>
        </form>
      )}
    </div>
  );
}
