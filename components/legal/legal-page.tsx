import Link from 'next/link';
import { LEGAL_VERSION, legalReviewed } from '@/lib/legal';
import { PRODUCT_NAME } from '@/lib/product';

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <article className="mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-8 text-sm leading-relaxed text-gray-800">
        {!legalReviewed() && (
          <p className="mb-5 rounded-md bg-amber-50 p-3 text-xs text-amber-900">
            Texto-modelo em revisão jurídica. Pode mudar antes da versão final.
          </p>
        )}
        <h1 className="text-xl font-bold text-gray-900">{title}</h1>
        <p className="mb-6 mt-1 text-xs text-gray-500">{PRODUCT_NAME} — versão de {LEGAL_VERSION}</p>
        <div className="space-y-5 [&_h2]:mb-1 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-gray-900 [&_ul]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
        <div className="mt-8 flex gap-4 text-xs text-gray-500">
          <Link href="/termos" className="underline">Termos de Uso</Link>
          <Link href="/privacidade" className="underline">Política de Privacidade</Link>
          <Link href="/login" className="underline">Voltar ao sistema</Link>
        </div>
      </article>
    </div>
  );
}
