// Funcionalidades que dependem do plano (sem acesso a banco: serve a servidor e cliente).
export type Feature =
  | 'templates'
  | 'ai'
  | 'public_verification'
  | 'labels'
  | 'backup_auto'
  | 'audit'
  | 'brand_color'
  | 'custom_fields'
  | 'subdomain'
  | 'custom_domain'
  | 'portal_guide'
  | 'print_project';

export const FEATURE_LABEL: Record<Feature, string> = {
  templates: 'Modelos de prestação de contas',
  ai: 'Assistente de IA',
  public_verification: 'Página pública de verificação (QR code)',
  labels: 'Etiquetas de patrimônio',
  backup_auto: 'Backup automático',
  audit: 'Registro de alterações',
  brand_color: 'Cor da marca',
  custom_fields: 'Campos extras do projeto',
  subdomain: 'Subdomínio próprio',
  custom_domain: 'Domínio do próprio cliente',
  portal_guide: 'Roteiro para os portais',
  print_project: 'Impressão do projeto',
};

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'courtesy';

export type Entitlements = {
  plan_key: string;
  plan_name: string;
  status: SubscriptionStatus;
  features: Partial<Record<Feature, boolean>>;
  limits: { users?: number; active_projects?: number; storage_mb?: number; ai_per_month?: number; backup_min_days?: number };
  can_write: boolean;
  trial_ends_at: string | null;
  grace_until: string | null;
  current_period_end: string | null;
  billing_cycle: 'monthly' | 'yearly';
};

export type Usage = { users: number; active_projects: number; storage_bytes: number | null };

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trialing: 'Em teste grátis',
  active: 'Ativa',
  past_due: 'Pagamento em atraso',
  canceled: 'Cancelada',
  courtesy: 'Cortesia',
};

// Sem informação de plano (banco ainda sem a migração): libera tudo, para não travar.
export function hasFeature(e: Entitlements | null, f: Feature): boolean {
  return e ? e.features[f] === true : true;
}

export function upgradeMessage(f: Feature): string {
  return `${FEATURE_LABEL[f]} não está incluído no seu plano. Veja os planos em Configurações > Plano e assinatura.`;
}
