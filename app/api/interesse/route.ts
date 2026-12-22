import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

// Recebe os pedidos de teste/contato da landing page (outro endereço: peosistemas.com.br).
// Origens permitidas: LANDING_ORIGINS (vírgula) ou, por padrão, o site oficial.
function allowedOrigins() {
  return (process.env.LANDING_ORIGINS ?? 'https://peosistemas.com.br,https://www.peosistemas.com.br')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function cors(origin: string | null) {
  const ok = origin && allowedOrigins().includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowedOrigins()[0] ?? '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: cors(request.headers.get('origin')) });
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const headers = cors(origin);
  if (!origin || !allowedOrigins().includes(origin)) {
    return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400, headers });
  }

  // Campo-armadilha: robôs preenchem, pessoas não veem. Responde "ok" sem gravar.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true }, { headers });

  const name = clean(body.name, 120);
  const email = clean(body.email, 160).toLowerCase();
  const phone = clean(body.phone, 40) || null;
  const institution = clean(body.institution, 160) || null;
  const message = clean(body.message, 1000) || null;
  const source = clean(body.source, 60) || null;
  const consent = body.consent === true;

  if (name.length < 2) return NextResponse.json({ error: 'Informe seu nome.' }, { status: 400, headers });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400, headers });
  if (!consent) return NextResponse.json({ error: 'É preciso concordar com o uso dos dados para o contato.' }, { status: 400, headers });

  const admin = createAdminClient();
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  // Limites simples contra abuso: por e-mail e geral.
  const [{ count: sameEmail }, { count: total }] = await Promise.all([
    admin.from('leads').select('id', { count: 'exact', head: true }).ilike('email', email).gte('created_at', hourAgo),
    admin.from('leads').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo),
  ]);
  if ((sameEmail ?? 0) >= 3 || (total ?? 0) >= 100) {
    return NextResponse.json({ error: 'Muitas tentativas. Tente de novo mais tarde.' }, { status: 429, headers });
  }

  const { error } = await admin.from('leads').insert({ name, email, phone, institution, message, consent, source });
  if (error) {
    console.error('[interesse]', error.message);
    return NextResponse.json({ error: 'Não foi possível enviar agora. Tente novamente.' }, { status: 500, headers });
  }
  return NextResponse.json({ ok: true }, { headers });
}
