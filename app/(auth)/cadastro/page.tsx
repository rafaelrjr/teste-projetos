import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SignupForm } from '@/components/auth/signup-form';
import { PRODUCT_NAME } from '@/lib/product';
import { signupEnabled } from '@/lib/legal';

export const metadata = { title: `Criar conta · ${PRODUCT_NAME}` };

export default function CadastroPage() {
  if (!signupEnabled()) notFound();
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-lg font-semibold text-gray-900">Cadastre sua instituição</h1>
        <p className="mb-5 mt-1 text-sm text-gray-500">
          Teste o {PRODUCT_NAME} grátis por 14 dias, sem cartão. Depois você escolhe o plano; se não escolher, o sistema fica em modo de consulta e seus dados são guardados por 90 dias.
        </p>
        <SignupForm />
        <Link href="/login" className="mt-5 block text-center text-sm text-gray-500 hover:text-gray-800">
          Já tenho acesso
        </Link>
      </div>
    </div>
  );
}
