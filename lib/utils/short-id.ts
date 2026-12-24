// UUID <-> código curto de 22 caracteres (base64 seguro para URL).
// Usado no QR Code das etiquetas: URL mais curta = QR com menos quadradinhos = leitura mais fácil.

export function uuidToShort(uuid: string): string {
  const hex = uuid.replace(/-/g, '');
  const bytes = hex.match(/.{2}/g)!.map((h) => parseInt(h, 16));
  const b64 = btoa(String.fromCharCode(...bytes));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function shortToUuid(code: string): string | null {
  if (!/^[A-Za-z0-9_-]{22}$/.test(code)) return null;
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/') + '==';
    const bin = atob(b64);
    if (bin.length !== 16) return null;
    const hex = [...bin].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return null;
  }
}
