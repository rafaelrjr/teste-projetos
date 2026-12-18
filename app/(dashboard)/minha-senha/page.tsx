import { ChangePasswordForm } from '@/components/auth/change-password-form';

export default function MinhaSenhaPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Minha senha</h1>
      <p className="mb-6 mt-1 text-sm text-gray-500">Escolha uma senha nova para o seu acesso.</p>
      <ChangePasswordForm />
    </div>
  );
}
