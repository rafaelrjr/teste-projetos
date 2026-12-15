'use client';

import { useEffect, useState } from 'react';

export type ProjectTab = {
  id: string;
  label: string;
  count?: number; // quantidade de itens da aba
  alert?: number; // quantidade de avisos que pedem ação
  content: React.ReactNode;
};

// Abas da página do projeto. Todas as abas ficam montadas (só escondidas), para
// não perder o que a pessoa já digitou nos formulários ao trocar de aba.
// A aba atual vai na URL (#notas), então dá para recarregar ou compartilhar o link.
export function ProjectTabs({ tabs }: { tabs: ProjectTab[] }) {
  const [active, setActive] = useState(tabs[0].id);

  useEffect(() => {
    const fromHash = window.location.hash.replace('#', '');
    if (tabs.some((t) => t.id === fromHash)) setActive(fromHash);
  }, [tabs]);

  function select(id: string) {
    setActive(id);
    history.replaceState(null, '', `#${id}`);
  }

  return (
    <div>
      <div role="tablist" aria-label="Seções do projeto" className="-mx-5 mb-6 flex gap-1 overflow-x-auto border-b border-gray-200 px-5 md:mx-0 md:px-0">
        {tabs.map((t) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              type="button"
              onClick={() => select(t.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                selected ? 'border-brand text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {t.label}
              {t.count !== undefined && t.count > 0 && <span className="text-xs font-normal text-gray-400">{t.count}</span>}
              {t.alert !== undefined && t.alert > 0 && (
                <span className="rounded-full bg-status-warn-50 px-1.5 py-0.5 text-xs font-semibold text-status-warn" title="Avisos que pedem ação">
                  {t.alert}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} className="space-y-8">
          {t.content}
        </div>
      ))}
    </div>
  );
}
