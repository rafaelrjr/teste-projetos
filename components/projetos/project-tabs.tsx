'use client';

import { useEffect, useState } from 'react';

export type ProjectTab = {
  id: string;
  label: string;
  count?: number; // quantidade de itens da aba
  alert?: number; // quantidade de avisos que pedem ação
  content: React.ReactNode;
};

// Abas da página do projeto. As abas montam na primeira vez que são abertas e depois ficam montadas
// (só escondidas), para não perder o que a pessoa já digitou nos formulários ao trocar de aba.
// A aba atual vai na URL (#notas), então dá para recarregar ou compartilhar o link.
export function ProjectTabs({ tabs }: { tabs: ProjectTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  // Abas já abertas: só elas ficam montadas. A primeira abre sozinha; as outras montam quando
  // a pessoa toca nelas e dali em diante ficam montadas (não perde o que digitou). Antes TODAS
  // montavam de uma vez, o que deixava o celular pesado e lento.
  const [opened, setOpened] = useState<Set<string>>(() => new Set([tabs[0].id]));

  useEffect(() => {
    const apply = () => {
      const fromHash = window.location.hash.replace('#', '');
      if (tabs.some((t) => t.id === fromHash)) {
        setActive(fromHash);
        setOpened((prev) => (prev.has(fromHash) ? prev : new Set(prev).add(fromHash)));
      }
    };
    apply();
    // Muda de aba também quando o endereço muda (ex.: atalhos do botão "+" no celular).
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [tabs]);

  function select(id: string) {
    setActive(id);
    setOpened((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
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
          {opened.has(t.id) ? t.content : null}
        </div>
      ))}
    </div>
  );
}
