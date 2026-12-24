'use client';

import { useEffect } from 'react';

// Abre a página sempre no topo, mesmo que o endereço traga um âncora (#item-...) de QR Codes antigos.
export function ScrollTop() {
  useEffect(() => {
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    window.scrollTo(0, 0);
  }, []);
  return null;
}
