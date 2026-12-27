'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Rocket } from 'lucide-react';
import { updateOrganizationSettings, type UserFormState } from '@/lib/actions/configuracoes';
import { WizardModal, HelpField } from '@/components/ui/wizard-modal';
import { PRODUCT_NAME } from '@/lib/product';
import { AddressField } from '@/components/configuracoes/address-field';
import { BrandColorPicker } from '@/components/configuracoes/brand-color-picker';
import { DEFAULT_BRAND, isReadableBrand } from '@/lib/utils/color';

type Settings = {
  company_name: string;
  cnpj: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  about: string | null;
  brand_color?: string | null;
} | null;

const TOTAL = 5;
import { maskCnpj, maskPhone } from '@/lib/utils/masks';

const SNOOZE_KEY = 'onboarding-snoozed';
const input = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';

// Tela sobreposta que guia o administrador na primeira configuração da
// instituição. Aparece até ser concluída; "Fazer depois" a esconde só nesta sessão.
export function OnboardingWizard({ show, settings, brandColorEnabled }: { show: boolean; settings: Settings; brandColorEnabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(show);
  const [snoozed, setSnoozed] = useState(false);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(updateOrganizationSettings, {});

  // "Minha instituição" é só o nome provisório criado com a conta.
  const initialName = settings?.company_name && settings.company_name !== 'Minha instituição' ? settings.company_name : '';
  const [name, setName] = useState(initialName);
  const [cnpj, setCnpj] = useState(settings?.cnpj ?? '');
  const [phone, setPhone] = useState(settings?.phone ?? '');
  const [email, setEmail] = useState(settings?.email ?? '');
  const [address, setAddress] = useState(settings?.address ?? '');
  const [about, setAbout] = useState(settings?.about ?? '');
  // null = não escolheu; fica a cor padrão.
  const [color, setColor] = useState<string | null>(settings?.brand_color ?? null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SNOOZE_KEY)) setSnoozed(true);
    } catch {
      /* sem sessionStorage: segue sem lembrar */
    }
  }, []);

  useEffect(() => {
    if (state.message) setDone(true);
  }, [state.message]);

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  if (!open || (snoozed && !done)) return null;

  function snooze() {
    try {
      sessionStorage.setItem(SNOOZE_KEY, '1');
    } catch {
      /* ignora */
    }
    setSnoozed(true);
  }

  function next() {
    setLocalError(null);
    if (step === 1) {
      if (!name.trim()) return setLocalError('Informe o nome da instituição para continuar.');
      if (cnpj && cnpj.replace(/\D/g, '').length !== 14) return setLocalError('O CNPJ precisa ter 14 números.');
    }
    if (step === 3 && color && !isReadableBrand(color)) return setLocalError('Essa cor é clara demais. Escolha uma mais escura para continuar.');
    setStep((s) => Math.min(s + 1, TOTAL - 1));
  }

  function back() {
    setLocalError(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  const titles = ['Bem-vindo', 'Sua instituição', 'Contato e endereço', brandColorEnabled ? 'Logo, cor e apresentação' : 'Logo e apresentação', 'Conferir e concluir'];

  if (done) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-status-ok-50 text-status-ok">
            <Rocket size={22} />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Tudo pronto!</h2>
          <p className="mt-1 text-sm text-gray-600">
            Os dados de <strong>{name}</strong> já aparecem no menu, nos relatórios e na tela de login. Você pode alterá-los
            quando quiser em Configurações.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push('/projetos?novo=1');
              }}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
            >
              Cadastrar meu primeiro projeto
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Ir para o painel
            </button>
          </div>
        </div>
      </div>
    );
  }

  const error = localError ?? state.error ?? state.errors?.company_name?.[0] ?? state.errors?.about?.[0] ?? null;

  return (
    <WizardModal
      title={titles[step]}
      step={step}
      totalSteps={TOTAL}
      onClose={snooze}
      closeLabel="Fazer depois"
      footer={
        <>
          <div>
            {step === 0 ? (
              <button type="button" onClick={snooze} className="text-sm text-gray-500 hover:text-gray-700">
                Fazer depois
              </button>
            ) : (
              <button type="button" onClick={back} disabled={pending} className="text-sm font-medium text-gray-600 hover:text-gray-800">
                Voltar
              </button>
            )}
          </div>
          {step < TOTAL - 1 ? (
            <button
              type="button"
              onClick={next}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
            >
              {step === 0 ? 'Vamos começar' : 'Continuar'}
            </button>
          ) : (
            <button
              type="submit"
              form="onboarding-form"
              disabled={pending}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {pending ? 'Salvando...' : 'Concluir configuração'}
            </button>
          )}
        </>
      }
    >
      {/* Todos os passos ficam montados (só escondidos) para o formulário enviar tudo junto, inclusive a logo. */}
      <form
        id="onboarding-form"
        action={formAction}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
            e.preventDefault();
            if (step < TOTAL - 1) next();
          }
        }}
        className="space-y-4"
      >
        <input type="hidden" name="complete_onboarding" value="1" />

        <div className={step === 0 ? 'space-y-3' : 'hidden'}>
          <p className="text-sm text-gray-700">
            Olá! Este é o <strong>{PRODUCT_NAME}</strong>, onde você cadastra projetos, acompanha o orçamento, guarda notas
            fiscais e fotos e gera a prestação de contas.
          </p>
          <p className="text-sm text-gray-700">
            Para começar, vamos configurar os dados da sua instituição. Leva cerca de 2 minutos e você pode mudar tudo depois.
          </p>
          <ul className="space-y-1.5 text-sm text-gray-600">
            <li>1. Nome e CNPJ</li>
            <li>2. Telefone, e-mail e endereço</li>
            <li>3. Logo{brandColorEnabled ? ', cor da marca' : ''} (opcional) e uma frase sobre vocês</li>
          </ul>
        </div>

        <div className={step === 1 ? 'space-y-4' : 'hidden'}>
          <HelpField
            label="Nome da instituição"
            hint="Razão social ou o nome pelo qual vocês são conhecidos. Aparece no menu, na tela de login e no topo dos relatórios."
            example="Associação Amigos do Bem"
          >
            <input name="company_name" value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="organization" />
          </HelpField>
          <HelpField
            label="CNPJ"
            optional
            hint="Aparece nos relatórios e na declaração de recebimento. Digite só os números; a pontuação é automática."
            example="12.345.678/0001-90"
          >
            <input
              name="cnpj"
              value={cnpj}
              onChange={(e) => setCnpj(maskCnpj(e.target.value))}
              inputMode="numeric"
              className={input}
            />
          </HelpField>
        </div>

        <div className={step === 2 ? 'space-y-4' : 'hidden'}>
          <HelpField label="Telefone" optional hint="Para contato nos documentos impressos." example="(11) 3000-0000">
            <input name="phone" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="tel" className={input} />
          </HelpField>
          <HelpField
            label="E-mail institucional"
            optional
            hint="E-mail oficial da instituição, que sai nos documentos. Não é o e-mail do seu login."
            example="contato@suainstituicao.org.br"
          >
            <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </HelpField>
          <HelpField label="Endereço" optional hint="Endereço completo, como deve sair no cabeçalho dos relatórios." example="Rua das Flores, 100 - Centro - Cidade/UF">
            <AddressField value={address} onChange={setAddress} />
          </HelpField>
        </div>

        <div className={step === 3 ? 'space-y-4' : 'hidden'}>
          <HelpField
            label="Logo"
            optional
            hint="Imagem PNG, JPG ou SVG. Aparece no menu lateral, no login e nos relatórios. Se não tiver agora, é só deixar em branco e enviar depois em Configurações."
          >
            <div className="flex items-center gap-3">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="Prévia da logo" className="h-14 w-14 rounded-lg border border-gray-200 object-contain" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-gray-300 text-gray-400">
                  <ImagePlus size={20} />
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                name="logo"
                accept="image/*"
                className="text-xs"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setLogoPreview(f ? URL.createObjectURL(f) : null);
                }}
              />
            </div>
          </HelpField>
          {brandColorEnabled && (
            <div>
              <p className="text-sm font-medium text-gray-700">
                Cor da sua marca <span className="font-normal text-gray-400">(opcional)</span>
              </p>
              <p className="mb-2 text-xs text-gray-500">Aparece nos botões, nos destaques e na tela de login. Dá para mudar depois em Configurações.</p>
              <BrandColorPicker color={color ?? DEFAULT_BRAND} onChange={setColor} />
              {color && <input type="hidden" name="brand_color" value={color} />}
            </div>
          )}
          <HelpField
            label="Sobre a instituição"
            optional
            hint="Uma frase dizendo quem vocês são (até 300 caracteres). A inteligência artificial usa isso para entender editais e escrever projetos no contexto certo."
            example="associação sem fins lucrativos que atende crianças com deficiência"
          >
            <textarea name="about" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={300} rows={3} className={input} />
          </HelpField>
        </div>

        <div className={step === 4 ? 'space-y-3' : 'hidden'}>
          <p className="text-sm text-gray-700">Confira os dados. Se algo estiver errado, volte e corrija.</p>
          <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 text-sm">
            {[
              ['Nome', name],
              ['CNPJ', cnpj],
              ['Telefone', phone],
              ['E-mail', email],
              ['Endereço', address],
              ['Logo', logoPreview ? 'Selecionada' : 'Sem logo por enquanto'],
              ['Sobre', about],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 px-3 py-2">
                <dt className="w-20 shrink-0 text-gray-500">{k}</dt>
                <dd className="min-w-0 break-words text-gray-900">{v || <span className="text-gray-400">não informado</span>}</dd>
              </div>
            ))}
          </dl>
          {brandColorEnabled && (
            <p className="flex items-center gap-2 text-sm text-gray-600">
              <span className="h-5 w-5 rounded-full" style={{ backgroundColor: color ?? DEFAULT_BRAND }} />
              {color ? 'Cor da marca escolhida' : 'Cor padrão'}
            </p>
          )}
        </div>

        {error && <p className="text-sm text-status-danger">{error}</p>}
      </form>
    </WizardModal>
  );
}
