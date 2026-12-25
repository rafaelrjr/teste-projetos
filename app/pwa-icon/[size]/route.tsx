import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { getPublicLogoUrl } from '@/lib/utils/logo';

// Ícone do app instalado: quadrado com a cor da instituição e a logo no meio (ou as iniciais / o
// símbolo da Peo quando não há logo). Rota pública (o celular busca o ícone sem estar logado).
// A logo só é lida do armazenamento público da própria plataforma (caminho vindo de ?p=),
// nunca de um endereço qualquer.
export const dynamic = 'force-dynamic';

const SIZES = new Set([180, 192, 512]);
const DEFAULT_COLOR = '#1B2436';

export async function GET(req: NextRequest, { params }: { params: Promise<{ size: string }> }) {
  const { size: sizeParam } = await params;
  const size = Number(sizeParam);
  if (!SIZES.has(size)) return new Response('Tamanho inválido', { status: 400 });

  const sp = req.nextUrl.searchParams;
  const colorParam = sp.get('c');
  const bg = colorParam && /^[0-9a-fA-F]{6}$/.test(colorParam) ? `#${colorParam}` : DEFAULT_COLOR;
  const maskable = sp.get('m') === '1';
  const logoPath = sp.get('p');

  // Logo da instituição como imagem embutida (o gerador de imagens aceita PNG, JPEG e GIF).
  let logoData: string | null = null;
  if (logoPath && !logoPath.includes('..') && /^[\w\-./]+$/.test(logoPath)) {
    try {
      const url = getPublicLogoUrl(logoPath);
      const res = url ? await fetch(url) : null;
      const type = res?.headers.get('content-type') ?? '';
      if (res?.ok && /^image\/(png|jpeg|gif)/.test(type)) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1_500_000) logoData = `data:${type.split(';')[0]};base64,${buf.toString('base64')}`;
      }
    } catch {
      logoData = null;
    }
  }

  // Área segura: no ícone "maskable" o sistema pode cortar as bordas, então a arte fica menor.
  const inner = Math.round(size * (maskable ? 0.5 : 0.62));
  const pad = Math.round(inner * 0.1);

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          background: bg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {logoData ? (
          <div
            style={{
              width: inner,
              height: inner,
              background: '#fff',
              borderRadius: Math.round(inner * 0.22),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: pad,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoData} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
        ) : (
          // Sem logo: triângulo em camadas (símbolo da Peo)
          <svg width={inner} height={inner} viewBox="0 0 100 100">
            <polygon points="50,12 88,84 12,84" fill="#fff" />
            <polygon points="50,12 62,35 38,35" fill="#FFB400" />
            <rect x="8" y="46" width="84" height="5" fill={bg} />
            <rect x="8" y="62" width="84" height="5" fill={bg} />
          </svg>
        )}
      </div>
    ),
    { width: size, height: size }
  );
}
