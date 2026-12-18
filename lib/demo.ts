// Contas fictícias do modo demonstração (DEMO_MODE=true). Só aparecem na tela
// de login quando essa variável está ligada; em produção, não use.
export const DEMO_PASSWORD = 'Demo@2026';

export const DEMO_INSTITUTIONS = [
  { slug: 'amigos-crianca', name: 'Associação Amigos da Criança', domain: 'amigos.example.com' },
  { slug: 'lar-vida-nova', name: 'Lar Vida Nova', domain: 'larvidanova.example.com' },
  { slug: 'esporte-todos', name: 'Instituto Esporte para Todos', domain: 'esportetodos.example.com' },
];

export const DEMO_ROLES = [
  { prefix: 'admin', label: 'Administrador' },
  { prefix: 'gestor', label: 'Gestor' },
  { prefix: 'colaborador', label: 'Colaborador' },
];
