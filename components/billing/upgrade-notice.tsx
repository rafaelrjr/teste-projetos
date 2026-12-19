import Link from 'next/link';
import { Lock } from 'lucide-react';

// Aviso padrão quando o plano da instituição não inclui uma funcionalidade.
export function UpgradeNotice({ feature, backHref }: { feature: string; backHref?: string }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center">
      <Lock className="mx-auto mb-2 text-gray-400" size={28} />
      <p className="text-sm font-semibold text-gray-900">{feature}</p>
      <p className="mt-1 text-sm text-gray-600">Este recurso não está incluído no plano atual da sua instituição.</p>
      <div className="mt-4 flex justify-center gap-2">
        <Link href="/configuracoes#plano" className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark">
          Ver planos
        </Link>
        {backHref && (
          <Link href={backHref} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            Voltar
          </Link>
        )}
      </div>
    </div>
  );
}
