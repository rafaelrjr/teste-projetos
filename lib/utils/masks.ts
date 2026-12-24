// Máscaras e formatação de documentos e contatos brasileiros.
// As funções "mask*" servem para campos de digitação (aceitam texto parcial);
// "formatDocument" e "formatPhone" servem para exibir valores já salvos, com ou sem pontuação.

const digits = (v: string) => v.replace(/\D/g, '');

export function maskCnpj(v: string): string {
  const d = digits(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export function maskCpf(v: string): string {
  const d = digits(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

// CPF até 11 dígitos, CNPJ a partir do 12º.
export function maskCpfCnpj(v: string): string {
  return digits(v).length > 11 ? maskCnpj(v) : maskCpf(v);
}

export function maskCep(v: string): string {
  const d = digits(v).slice(0, 8);
  return d.replace(/^(\d{5})(\d)/, '$1-$2');
}

// (XX) XXXX-XXXX para fixo e (XX) XXXXX-XXXX para celular.
export function maskPhone(v: string): string {
  const d = digits(v).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return d.replace(/^(\d{2})(\d+)/, '($1) $2');
  if (d.length <= 10) return d.replace(/^(\d{2})(\d{4})(\d+)/, '($1) $2-$3');
  return d.replace(/^(\d{2})(\d{5})(\d+)/, '($1) $2-$3');
}

export type MaskKind = 'cnpj' | 'cpf' | 'cpfcnpj' | 'cep' | 'phone';

export const MASKS: Record<MaskKind, (v: string) => string> = {
  cnpj: maskCnpj,
  cpf: maskCpf,
  cpfcnpj: maskCpfCnpj,
  cep: maskCep,
  phone: maskPhone,
};

// Exibição: formata se o valor tem o número de dígitos de um CPF ou CNPJ; senão devolve como está.
export function formatDocument(v: string | null | undefined): string {
  if (!v) return '';
  const d = digits(v);
  if (d.length === 11) return maskCpf(d);
  if (d.length === 14) return maskCnpj(d);
  return v;
}

export function formatPhone(v: string | null | undefined): string {
  if (!v) return '';
  const d = digits(v);
  if (d.length === 10 || d.length === 11) return maskPhone(d);
  return v;
}

export function formatCep(v: string | null | undefined): string {
  if (!v) return '';
  const d = digits(v);
  return d.length === 8 ? maskCep(d) : v;
}
