'use client';

import { MaskedInput } from '@/components/ui/masked-input';

import { useActionState, useState } from 'react';
import { DEFAULT_BRAND } from '@/lib/utils/color';
import { AddressField } from '@/components/configuracoes/address-field';
import { BrandColorPicker } from '@/components/configuracoes/brand-color-picker';
import { updateOrganizationSettings, type UserFormState } from '@/lib/actions/configuracoes';
import { getPublicLogoUrl } from '@/lib/utils/logo';

type OrgSettings = {
  company_name: string;
  cnpj: string | null;
  address: string | null;
  email_alerts?: boolean | null;
  phone: string | null;
  email: string | null;
  about: string | null;
  logo_path: string | null;
  brand_color?: string | null;
} | null;

export function OrganizationPanel({ settings, brandColorEnabled = true }: { settings: OrgSettings; brandColorEnabled?: boolean }) {
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(updateOrganizationSettings, {});
  const logoUrl = getPublicLogoUrl(settings?.logo_path ?? null);
  const [color, setColor] = useState<string | null>(settings?.brand_color ?? null);
  const [address, setAddress] = useState(settings?.address ?? '');

  return (
    <form action={formAction} className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex items-center gap-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo" className="h-14 w-14 rounded-lg border border-gray-200 object-contain" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-gray-300 text-[10px] text-gray-400">
            Sem logo
          </div>
        )}
        <div className="min-w-0">
          <label className="mb-1 block text-xs font-medium text-gray-600">Logo (PNG, JPG ou SVG)</label>
          <input aria-label="Logo (PNG, JPG ou SVG)" type="file" name="logo" accept="image/*" className="w-full text-xs" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Razão social / Nome da instituição</label>
          <input aria-label="Razão social / Nome da instituição"
            name="company_name"
            required
            defaultValue={settings?.company_name ?? ''}
            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          />
          {state.errors?.company_name && <p className="mt-1 text-xs text-status-danger">{state.errors.company_name[0]}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">CNPJ</label>
          <MaskedInput aria-label="CNPJ" name="cnpj" mask="cnpj" defaultValue={settings?.cnpj} className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Telefone</label>
          <MaskedInput aria-label="Telefone" name="phone" mask="phone" defaultValue={settings?.phone} className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">E-mail institucional</label>
          <input aria-label="E-mail institucional"
            name="email"
            type="email"
            defaultValue={settings?.email ?? ''}
            placeholder="Ex: compras@suainstituicao.org.br"
            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Endereço</label>
          <AddressField value={address} onChange={setAddress} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Sobre a instituição (usado pela IA)</label>
          <input aria-label="Sobre a instituição (usado pela IA)"
            name="about"
            maxLength={300}
            defaultValue={settings?.about ?? ''}
            placeholder="Ex: associação sem fins lucrativos que atende crianças com deficiência"
            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          />
          <p className="mt-1 text-xs text-gray-400">
            Uma frase que descreve quem vocês são. Ajuda a IA a analisar editais e escrever projetos no contexto certo.
          </p>
          {state.errors?.about && <p className="mt-1 text-xs text-status-danger">{state.errors.about[0]}</p>}
        </div>
        {settings?.email_alerts !== undefined && (
          <label className="sm:col-span-2 flex items-start gap-2 text-xs text-gray-600">
            <input type="hidden" name="email_alerts_shown" value="1" />
            <input type="checkbox" name="email_alerts" defaultChecked={settings.email_alerts !== false} className="mt-0.5" />
            <span>Avisar os administradores por e-mail sobre prazos de vigência e pendências (resumo às segundas).</span>
          </label>
        )}
        {!brandColorEnabled ? (
          <p className="sm:col-span-2 text-xs text-gray-500">A cor da marca está disponível a partir do plano Profissional.</p>
        ) : (
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-medium text-gray-600">Cor da sua marca</p>
          <BrandColorPicker color={color ?? DEFAULT_BRAND} onChange={setColor} />
          {color && <input type="hidden" name="brand_color" value={color} />}
          <p className="mt-1 text-xs text-gray-400">Aparece nos botões, links, destaques e na tela de login da sua instituição.</p>
        </div>
        )}
      </div>

      {state.error && <p className="mt-2 text-sm text-status-danger">{state.error}</p>}
      {state.message && <p className="mt-2 text-sm text-status-ok">{state.message}</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : 'Salvar dados da instituição'}
      </button>

      <p className="mt-2 text-xs text-gray-400">
        Esses dados aparecem no cabeçalho dos relatórios gerados e a logo passa a aparecer na barra
        lateral do sistema, em todas as telas.
      </p>
    </form>
  );
}
