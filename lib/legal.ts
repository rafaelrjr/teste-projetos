// Versão vigente dos textos legais. Ao mudar os textos, mude a versão:
// o aceite de cada pessoa fica gravado junto com a versão que ela aceitou.
export const LEGAL_VERSION = '2026-12-19';

// Cadastro público de instituições: só abre quando SIGNUP_ENABLED=true.
export const signupEnabled = () => process.env.SIGNUP_ENABLED === 'true';

// Enquanto não houver revisão jurídica, as páginas mostram um aviso de "modelo".
export const legalReviewed = () => process.env.LEGAL_REVIEWED === 'true';

export const OWNER_NAME = process.env.NEXT_PUBLIC_OWNER_NAME || 'o responsável pelo Peo Projetos';
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contato@seudominio.com.br';
