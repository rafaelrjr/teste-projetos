import Link from 'next/link';
import { DEMO_INSTITUTIONS, DEMO_PASSWORD, DEMO_ROLES } from '@/lib/demo';

// Faixa fixa no rodapé da tela de login, só no modo demonstração.
export function DemoAccounts({ currentSlug }: { currentSlug?: string }) {
  const current = DEMO_INSTITUTIONS.find((i) => i.slug === currentSlug);

  return (
    <aside className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white/95 px-4 py-3 text-xs text-gray-600 backdrop-blur">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <p className="font-medium text-gray-800">Modo demonstração: escolha uma instituição para ver o login dela</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/login" className={`rounded-full border px-3 py-1 ${!current ? 'border-brand text-brand' : 'border-gray-300'}`}>
            Tela neutra
          </Link>
          {DEMO_INSTITUTIONS.map((i) => (
            <Link
              key={i.slug}
              href={`/login?instituicao=${i.slug}`}
              className={`rounded-full border px-3 py-1 ${i.slug === current?.slug ? 'border-brand text-brand' : 'border-gray-300'}`}
            >
              {i.name}
            </Link>
          ))}
        </div>
        {current ? (
          <p>
            Acessos de teste (senha <strong>{DEMO_PASSWORD}</strong>):{' '}
            {DEMO_ROLES.map((r) => `${r.prefix}@${current.domain} (${r.label})`).join(' · ')}
          </p>
        ) : (
          <p>
            Senha de todos os acessos de teste: <strong>{DEMO_PASSWORD}</strong>. O e-mail é papel@domínio da instituição, por exemplo
            admin@amigos.example.com.
          </p>
        )}
      </div>
    </aside>
  );
}
