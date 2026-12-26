'use client';
import { enqueueOffline } from '@/lib/offline/queue';

import { useState, useEffect, useActionState, useRef, useTransition } from 'react';
import { Plus, X, FileText, Download, Trash2, Landmark, Pencil, Check, Upload } from 'lucide-react';
import {
  uploadBankStatement,
  updateBankStatementInfo,
  attachStatementFile,
  deleteBankStatement,
  getStatementFileUrl,
  type BankFormState,
} from '@/lib/actions/bancario';
import type { BankStatement } from '@/lib/types/projeto';

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  corrente: 'Conta corrente',
  investimento: 'Conta investimento',
};

function formatDate(dateStr: string) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('pt-BR');
}

function bankInfoLine(s: BankStatement) {
  const parts = [s.bank_name, s.agency ? `Ag. ${s.agency}` : null, s.account_number ? `Conta ${s.account_number}` : null].filter(Boolean);
  return parts.join(' · ');
}

export function BankStatementsSection({
  statements,
  projectId,
  readOnly = false,
}: {
  statements: BankStatement[];
  projectId: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState(statements);
  useEffect(() => setItems(statements), [statements]);
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [attachingId, setAttachingId] = useState<string | null>(null);

  function handleDelete(statement: BankStatement) {
    if (!confirm(statement.file_path ? 'Remover este extrato?' : 'Remover este registro da conta?')) return;
    startTransition(async () => {
      const result = await deleteBankStatement(statement.id, statement.file_path, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((s) => s.id !== statement.id));
      }
    });
  }

  function handleSaveInfo(statement: BankStatement, data: { bank_name: string; agency: string; account_number: string }) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set('statement_id', statement.id);
      formData.set('project_id', projectId);
      formData.set('bank_name', data.bank_name);
      formData.set('agency', data.agency);
      formData.set('account_number', data.account_number);

      const result = await updateBankStatementInfo({}, formData);
      if (result.error) {
        alert(result.error);
        return;
      }
      setItems((prev) =>
        prev.map((s) =>
          s.id === statement.id
            ? { ...s, bank_name: data.bank_name || null, agency: data.agency || null, account_number: data.account_number || null }
            : s
        )
      );
      setEditingId(null);
    });
  }

  async function handleDownload(filePath: string) {
    const url = await getStatementFileUrl(filePath);
    if (url) window.open(url, '_blank');
    else alert('Não foi possível gerar o link do arquivo.');
  }

  const grouped = {
    corrente: items.filter((s) => s.account_type === 'corrente'),
    investimento: items.filter((s) => s.account_type === 'investimento'),
  };

  return (
    <div className="space-y-4">
      {!readOnly && <UploadForm projectId={projectId} />}

      {(['corrente', 'investimento'] as const).map((type) => (
        <div key={type}>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-gray-500">
            <Landmark size={13} />
            {ACCOUNT_TYPE_LABEL[type]}
          </h3>
          <div className="space-y-1.5">
            {grouped[type].map((s) => {
              if (!readOnly && editingId === s.id) {
                return (
                  <EditBankInfoRow
                    key={s.id}
                    statement={s}
                    disabled={isPending}
                    onCancel={() => setEditingId(null)}
                    onSave={(data) => handleSaveInfo(s, data)}
                  />
                );
              }
              if (!readOnly && attachingId === s.id) {
                return (
                  <AttachFileRow
                    key={s.id}
                    statementId={s.id}
                    projectId={projectId}
                    onCancel={() => setAttachingId(null)}
                  />
                );
              }
              return (
                <div key={s.id} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-gray-700">
                      <FileText size={13} className="text-gray-400" />
                      {s.file_path && s.period_start && s.period_end ? (
                        `${formatDate(s.period_start)} — ${formatDate(s.period_end)}`
                      ) : (
                        <span className="italic text-gray-400">Conta cadastrada — nenhum extrato anexado ainda</span>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      {!readOnly && !s.file_path && (
                        <button
                          type="button"
                          onClick={() => setAttachingId(s.id)}
                          className="text-brand hover:opacity-70"
                          title="Anexar extrato agora" aria-label="Anexar extrato agora">
                          <Upload size={13} />
                        </button>
                      )}
                      {!readOnly && (
                        <button type="button" onClick={() => setEditingId(s.id)} className="text-gray-400 hover:text-gray-700" title="Editar banco/agência/conta" aria-label="Editar banco/agência/conta">
                          <Pencil size={13} />
                        </button>
                      )}
                      {s.file_path && (
                        <button type="button" onClick={() => handleDownload(s.file_path!)} className="text-gray-500 hover:text-gray-900" title="Baixar" aria-label="Baixar">
                          <Download size={14} />
                        </button>
                      )}
                      {!readOnly && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(s)}
                          className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                          title="Remover" aria-label="Remover">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  {bankInfoLine(s) && <p className="mt-0.5 text-xs text-gray-400">{bankInfoLine(s)}</p>}
                </div>
              );
            })}
            {grouped[type].length === 0 && <p className="text-xs text-gray-400">Nenhuma conta cadastrada.</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

function AttachFileRow({
  statementId,
  projectId,
  onCancel,
}: {
  statementId: string;
  projectId: string;
  onCancel: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [file, setFile] = useState<File | null>(null);

  function handleSubmit() {
    if (!periodStart || !periodEnd || !file) return;
    startTransition(async () => {
      const formData = new FormData();
      formData.set('statement_id', statementId);
      formData.set('project_id', projectId);
      formData.set('period_start', periodStart);
      formData.set('period_end', periodEnd);
      formData.set('file', file);

      const result = await attachStatementFile({}, formData);
      if (result.error) {
        alert(result.error);
        return;
      }
      onCancel();
    });
  }

  return (
    <div className="rounded-lg border border-brand/30 bg-brand-50 px-3 py-2">
      <p className="mb-2 text-xs font-medium text-gray-700">Anexar extrato a esta conta</p>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs" />
        <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs" />
      </div>
      <input
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="mt-1.5 w-full text-xs"
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={handleSubmit}
          className="flex items-center gap-1 rounded-md bg-status-ok px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
        >
          <Check size={12} />
          Salvar
        </button>
        <button type="button" onClick={onCancel} className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-white">
          Cancelar
        </button>
      </div>
    </div>
  );
}

function EditBankInfoRow({
  statement,
  disabled,
  onCancel,
  onSave,
}: {
  statement: BankStatement;
  disabled: boolean;
  onCancel: () => void;
  onSave: (data: { bank_name: string; agency: string; account_number: string }) => void;
}) {
  const [bankName, setBankName] = useState(statement.bank_name ?? '');
  const [agency, setAgency] = useState(statement.agency ?? '');
  const [accountNumber, setAccountNumber] = useState(statement.account_number ?? '');

  return (
    <div className="rounded-lg border border-brand/30 bg-brand-50 px-3 py-2">
      <div className="grid grid-cols-3 gap-1.5">
        <input
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
          placeholder="Banco"
          className="col-span-3 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs sm:col-span-1"
        />
        <input
          value={agency}
          onChange={(e) => setAgency(e.target.value)}
          placeholder="Agência"
          className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
        />
        <input
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          placeholder="Nº da conta"
          className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
        />
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSave({ bank_name: bankName, agency, account_number: accountNumber })}
          className="flex items-center gap-1 rounded-md bg-status-ok px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
        >
          <Check size={12} />
          Salvar
        </button>
        <button type="button" onClick={onCancel} className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-white">
          Cancelar
        </button>
      </div>
    </div>
  );
}

function UploadForm({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [accountType, setAccountType] = useState<'corrente' | 'investimento'>('corrente');

  const [state, formAction, pending] = useActionState<BankFormState, FormData>(
    async (prevState, formData) => {
      const saveOffline = async (): Promise<BankFormState> => {
        await enqueueOffline('extrato', projectId, String(formData.get('bank_name') ?? 'Conta bancária'), formData);
        formRef.current?.reset();
        setOpen(false);
        return { message: 'Sem sinal: o extrato foi salvo neste aparelho e será enviado quando a conexão voltar.' };
      };
      if (!navigator.onLine) return saveOffline();
      let result: BankFormState;
      try {
        result = await uploadBankStatement(prevState, formData);
      } catch {
        if (!navigator.onLine) return saveOffline();
        return { error: 'Falha de conexão ou arquivo grande demais. Tente de novo.' };
      }
      if (result.message) {
        formRef.current?.reset();
        setOpen(false);
      }
      return result;
    },
    {}
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-dark"
      >
        <Plus size={14} />
        Cadastrar conta / anexar extrato
      </button>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="account_type" value={accountType} />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-800">Conta bancária</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>

      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-gray-600">Tipo de conta</label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAccountType('corrente')}
            className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium ${
              accountType === 'corrente' ? 'border-brand bg-white text-brand' : 'border-gray-300 bg-white text-gray-500'
            }`}
          >
            Conta corrente
          </button>
          <button
            type="button"
            onClick={() => setAccountType('investimento')}
            className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium ${
              accountType === 'investimento' ? 'border-brand bg-white text-brand' : 'border-gray-300 bg-white text-gray-500'
            }`}
          >
            Conta investimento
          </button>
        </div>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Banco (opcional)</label>
          <input aria-label="Banco (opcional)" name="bank_name" placeholder="ex: Banco do Brasil" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Agência (opcional)</label>
          <input aria-label="Agência (opcional)" name="agency" placeholder="ex: 1234-5" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Nº da conta (opcional)</label>
          <input aria-label="Nº da conta (opcional)" name="account_number" placeholder="ex: 12345-6" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
        </div>
      </div>

      <p className="mb-3 text-xs text-gray-400">
        Não precisa anexar o extrato agora — pode cadastrar só os dados do banco acima e clicar em
        "Salvar", anexando o extrato depois. Se preferir anexar já, preencha o período e o arquivo
        abaixo também.
      </p>

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Início do período (opcional)</label>
          <input aria-label="Início do período (opcional)" type="date" name="period_start" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Fim do período (opcional)</label>
          <input aria-label="Fim do período (opcional)" type="date" name="period_end" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm" />
        </div>
      </div>

      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-gray-600">Arquivo do extrato (opcional)</label>
        <input aria-label="Arquivo do extrato (opcional)"
          type="file"
          name="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-xs"
        />
      </div>

      {state.error && <p className="mb-2 text-xs text-status-danger">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : 'Salvar'}
      </button>
    </form>
  );
}
