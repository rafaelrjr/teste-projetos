export const EXPENSE_TYPES = ['Despesa corrente', 'Despesa de capital'];
export const RESOURCE_SOURCES = ['Repasse', 'Contrapartida financeira', 'Contrapartida em bens e serviços'];

export type SigefExtras = {
  project: { counterpart_value: number | null; counterpart_financial: number | null; counterpart_goods: number | null };
  items: { id: string; item_name: string; category: string; expense_type: string | null; resource_source: string | null; budget_code: string | null }[];
  goals: { id: string; number: number; description: string; steps: string | null }[];
};
