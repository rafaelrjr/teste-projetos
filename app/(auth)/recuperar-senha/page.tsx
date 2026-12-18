import Link from 'next/link';
import { RecoverPasswordForm } from '@/components/auth/recover-password-form';
import { PRODUCT_NAME } from '@/lib/product';

export default async function RecuperarSenhaPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-lg font-semibold text-gray-900">Recuperar senha</h1>
        <p className="mb-5 mt-1 text-sm text-gray-500">
          Informe o e-mail do seu cadastro no {PRODUCT_NAME}. Enviaremos um link para criar uma nova senha.
        </p>
        {erro === 'link' && (
          <p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-status-danger">
            Esse link expirou ou já foi usado. Peça um novo abaixo.
          </p>
        )}
        <RecoverPasswordForm />
        <Link href="/login" className="mt-5 block text-center text-sm text-gray-500 hover:text-gray-800">
          Voltar para o login
        </Link>
      </div>
    </div>
  );
}
