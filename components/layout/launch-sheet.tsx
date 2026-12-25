'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, FileText, Landmark, Flag, X } from 'lucide-react';
import { useEscape } from '@/lib/hooks/use-escape';

// Folha que sobe de baixo ao tocar no "+" da barra do celular: atalhos das tarefas de campo.
// Dentro de um projeto, cada atalho abre a aba certa; fora dele, pede para escolher o projeto.
const ACTIONS = [
  { tab: 'notas', title: 'Nota fiscal', hint: 'Anexe a nota e ligue aos itens do orçamento', icon: FileText, color: 'bg-brand text-white' },
  { tab: 'comprovacao', title: 'Foto do andamento', hint: 'Registre fotos com a data estampada', icon: Camera, color: 'bg-status-ok text-white' },
  { tab: 'comprovacao', title: 'Comprovante ou extrato', hint: 'Pagamento, transferência ou extrato do mês', icon: Landmark, color: 'bg-status-warn text-gray-900' },
  { tab: 'plano', title: 'Meta realizada', hint: 'Atualize a quantidade já feita', icon: Flag, color: 'bg-sidebar text-white' },
];

export function LaunchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  useEscape(open, onClose);

  // Id do projeto aberto (/projetos/<id>...), se houver.
  const m = pathname.match(/^\/projetos\/([0-9a-f-]{36})/i);
  const projectId = m ? m[1] : null;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  function go(tab: string) {
    onClose();
    if (window.location.pathname === `/projetos/${projectId}`) {
      // Já está no projeto: a mudança de #aba troca a aba sem recarregar.
      window.location.hash = tab;
      window.scrollTo({ top: 0 });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50" role="dialog" aria-modal="true" aria-label="O que você quer lançar?" onClick={onClose}>
      <div
        className="w-full rounded-t-3xl bg-white px-4 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-gray-300" aria-hidden />
        <div className="mb-3 flex items-start justify-between gap-3 px-1">
          <div>
            <h2 className="text-xl font-bold text-gray-900">O que você quer lançar?</h2>
            {!projectId && <p className="mt-0.5 text-sm text-gray-600">Abra um projeto para lançar notas, fotos e metas.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-1 -mt-1 flex h-11 w-11 items-center justify-center rounded-full text-gray-500">
            <X size={22} />
          </button>
        </div>

        {projectId ? (
          <div className="flex flex-col gap-2">
            {ACTIONS.map(({ tab, title, hint, icon: Icon, color }) => (
              <Link
                key={title}
                href={`/projetos/${projectId}#${tab}`}
                onClick={() => go(tab)}
                className="flex min-h-[72px] items-center gap-3.5 rounded-2xl bg-[#F1F4F9] px-3.5 py-3"
              >
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${color}`}>
                  <Icon size={24} />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-semibold text-gray-900">{title}</span>
                  <span className="block text-[13px] text-gray-600">{hint}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <Link href="/projetos" onClick={onClose} className="flex min-h-[52px] items-center justify-center rounded-2xl bg-brand text-base font-bold text-white">
            Escolher um projeto
          </Link>
        )}

        <button type="button" onClick={onClose} className="mt-2 flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base font-semibold text-gray-700">
          Cancelar
        </button>
      </div>
    </div>
  );
}
