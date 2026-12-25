'use client';

import { useEffect } from 'react';

// Liga o serviço do app instalável (public/sw.js). Só em produção, para não atrapalhar o desenvolvimento.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* sem serviço: o sistema continua funcionando normalmente, só não instala como app */
    });
  }, []);
  return null;
}
