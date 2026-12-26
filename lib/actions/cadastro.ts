'use server';

import { createHash } from 'crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/send';
import { welcomeMail } from '@/lib/email/templates';
import { createClient } from '@/lib/supabase/server';
import { formatCnpj, isValidCnpj, onlyDigits } from '@/lib/utils/cnpj';
import { LEGAL_VERSION, signupEnabled } from '@/lib/legal';
import { friendlyError } from '@/lib/utils/errors';
import type { UserFormState } from '@/lib/actions/configuracoes';

const MAX_ATTEMPTS_PER_HOUR = 5;
const RESERVED_SLUGS = new Set(['www', 'app', 'admin', 'api', 'login', 'cadastro', 'suporte', 'mail', 'ftp', 'static', 'demo']);

const schema = z.object({
  company_name: z.string().trim().min(2, 'Informe o nome da instituição.').max(120),
  cnpj: z.string().refine(isValidCnpj, 'CNPJ inválido. Confira os números.'),
  full_name: z.string().trim().min(2, 'Informe seu nome.').max(120),
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(160),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.').max(72),
  accept: z.literal('on', { errorMap: () => ({ message: 'É preciso aceitar os Termos de Uso e a Política de Privacidade.' }) }),
});

function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return base || 'instituicao';
}

export async function signUpInstitution(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  if (!signupEnabled()) return { error: 'O cadastro de novas instituições não está aberto no momento.' };

  // Campo-isca: pessoas não veem; robôs preenchem.
  if (String(formData.get('website') ?? '').trim() !== '') return { error: 'Não foi possível concluir o cadastro.' };

  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;

  const admin = createAdminClient();

  // Limite de tentativas por origem.
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido';
  const ipHash = createHash('sha256').update(ip).digest('hex');
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count: attempts } = await admin.from('signup_attempts').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since);
  if ((attempts ?? 0) >= MAX_ATTEMPTS_PER_HOUR) return { error: 'Muitas tentativas. Aguarde uma hora e tente de novo.' };
  await admin.from('signup_attempts').insert({ ip_hash: ipHash });

  // Um CNPJ, uma instituição.
  const digits = onlyDigits(d.cnpj);
  const cnpj = formatCnpj(digits);
  const { data: dup } = await admin.from('organization_settings').select('id').in('cnpj', [cnpj, digits]).limit(1);
  if (dup && dup.length > 0) {
    return { error: 'Este CNPJ já tem cadastro. Entre com o seu acesso ou peça ao administrador da instituição para criar o seu usuário.' };
  }

  // Endereço (slug) livre.
  let slug = slugify(d.company_name);
  if (RESERVED_SLUGS.has(slug)) slug = `${slug}-org`;
  for (let i = 0; i < 30; i++) {
    const candidate = i === 0 ? slug : `${slug}-${i + 1}`;
    const { data: taken } = await admin.from('organizations').select('id').eq('slug', candidate).limit(1);
    if (!taken || taken.length === 0) {
      slug = candidate;
      break;
    }
    if (i === 29) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const { data: created, error: userError } = await admin.auth.admin.createUser({
    email: d.email,
    password: d.password,
    email_confirm: true,
  });
  if (userError || !created.user) {
    const already = (userError?.message ?? '').toLowerCase().includes('already');
    return {
      error: already
        ? 'Não foi possível concluir com este e-mail. Se você já tem acesso, entre pela tela de login.'
        : 'Não foi possível criar o acesso agora. Tente novamente.',
    };
  }

  let orgId: string | null = null;
  try {
    const { data: newOrg, error: orgError } = await admin.rpc('create_organization', { p_name: d.company_name, p_slug: slug });
    if (orgError || !newOrg) throw orgError ?? new Error('organização não criada');
    orgId = newOrg as string;

    const { error: setError } = await admin.from('organization_settings').update({ cnpj }).eq('organization_id', orgId);
    if (setError) throw setError;

    const { error: profileError } = await admin.from('profiles').insert({
      id: created.user.id,
      full_name: d.full_name,
      role: 'admin',
      organization_id: orgId,
    });
    if (profileError) throw profileError;

    await admin.from('terms_acceptances').insert([
      { user_id: created.user.id, organization_id: orgId, document: 'termos', version: LEGAL_VERSION },
      { user_id: created.user.id, organization_id: orgId, document: 'privacidade', version: LEGAL_VERSION },
    ]);
  } catch (e) {
    // Desfaz tudo para não deixar conta ou instituição pela metade.
    if (orgId) await admin.from('organizations').delete().eq('id', orgId);
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: `Não foi possível concluir o cadastro. ${friendlyError(e as { message?: string })}` };
  }

  // E-mail de boas-vindas (não bloqueia o cadastro se falhar).
  await sendEmail({ to: d.email, ...welcomeMail({ name: d.full_name, company: d.company_name }) }).catch(() => false);

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: d.email, password: d.password });
  if (signInError) redirect('/login');
  redirect('/dashboard');
}
