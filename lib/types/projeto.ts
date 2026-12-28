// Os rótulos de tipo de instrumento, categoria e tipos de documento agora são
// cadastráveis por organização (veja lib/vocabulary.ts e Configurações > Listas).

export type ProjectStatus = {
  id: string;
  name: string;
  sort_order: number;
  is_closed?: boolean;
  is_running?: boolean;
};

export type FundingSource = {
  id: string;
  name: string;
  report_template?: string | null;
};

export type Project = {
  id: string;
  code: string;
  title: string;
  object: string | null;
  funding_source_id: string | null;
  status_id: string | null;
  granting_partner: string | null;
  parliamentarian_name: string | null;
  parliamentary_amendment_number: string | null;
  edital_number: string | null;
  term_number: string | null;
  process_number: string | null;
  tr_number: string | null;
  term_type: string | null; // chave de um tipo de instrumento cadastrado em Configurações
  signature_date: string | null;
  start_date: string | null;
  end_date: string | null;
  approved_value: number;
  counterpart_value: number;
  ai_draft: string | null;
  ai_draft_warnings: string[] | null;
  ai_draft_generated_at: string | null;
  next_patrimony_number: number;
  responsible_id: string | null;
  year: number;
  notes: string | null;
  custom_values?: Record<string, string> | null;
  introduction?: string | null;
  cover_fields?: string[] | null;
  justification?: string | null;
  general_objective?: string | null;
  specific_objectives?: string | null;
  target_audience?: string | null;
  beneficiaries_planned?: number | null;
  execution_location?: string | null;
  expected_results?: string | null;
  monitoring_methods?: string | null;
  technical_capacity?: string | null;
  counterpart_description?: string | null;
  other_information?: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectWithRelations = Project & {
  funding_sources: FundingSource | null;
  project_statuses: ProjectStatus | null;
};

export type BudgetItem = {
  id: string;
  project_id: string;
  item_name: string;
  category: string; // chave de uma categoria cadastrada em Configurações
  unit: string | null;
  quantity_planned: number;
  unit_value_planned: number;
  quantity_current: number | null;
  unit_value_current: number | null;
  quantity_executed: number;
  total_value_executed: number;
  notes: string | null;
};

export type ProjectRequirement = {
  id: string;
  project_id: string;
  source_document_id: string | null;
  source_reference: string | null;
  description: string;
  category: 'permitido' | 'proibido' | 'obrigatorio' | 'prazo' | 'informativo';
  status: 'atendido' | 'pendente' | 'nao_aplicavel';
  created_manually: boolean;
};

export type ProjectDocument = {
  id: string;
  project_id: string;
  doc_type: string; // chave de um tipo de documento cadastrado em Configurações
  file_name: string;
  file_path: string;
  notes: string | null;
  uploaded_at: string;
};

export type SupplierDocument = {
  id: string;
  project_id: string;
  budget_item_id: string | null;
  supplier_name: string;
  supplier_document: string | null;
  doc_type: string; // chave de um tipo de documento cadastrado em Configurações
  file_name: string;
  file_path: string;
  notes: string | null;
  expires_at?: string | null; // validade da certidão (opcional)
  uploaded_at: string;
};

export type Invoice = {
  id: string;
  project_id: string;
  supplier_name: string;
  supplier_document: string | null;
  invoice_number: string | null;
  issue_date: string | null;
  value: number;
  file_path: string | null;
  payment_status: 'pendente' | 'pago';
  payment_date: string | null;
  payment_proof_path: string | null;
  notes: string | null;
};

export type InvoiceItem = {
  id: string;
  invoice_id: string;
  budget_item_id: string;
  quantity: number;
  unit_value: number;
  total_value: number;
};

export type ProjectPhoto = {
  id: string;
  project_id: string;
  budget_item_ids: string[];
  file_path: string;
  caption: string | null;
  context: 'antes' | 'durante' | 'depois' | 'sem_contexto';
  uploaded_at: string;
  taken_at?: string | null;
  stamped?: boolean;
  frame_x?: number;
  frame_y?: number;
  frame_zoom?: number;
};

// Foto já com URL assinada resolvida no servidor, pronta para exibir no client
export type ProjectPhotoWithUrl = ProjectPhoto & { url: string | null };

export type BankStatement = {
  id: string;
  project_id: string;
  account_type: 'corrente' | 'investimento';
  bank_name: string | null;
  agency: string | null;
  account_number: string | null;
  period_start: string | null;
  period_end: string | null;
  file_path: string | null;
  uploaded_at: string;
};

// Somatório calculado no client/server a partir dos budget_items de um projeto
export type ProjectFinancialSummary = {
  approved_value: number;
  total_planned: number;
  total_executed: number;
  balance: number;
  execution_percentage: number;
};

export type GoalStatus = 'nao_iniciada' | 'em_andamento' | 'cumprida' | 'parcial' | 'superada' | 'nao_cumprida';

export type ProjectGoal = {
  id: string;
  project_id: string;
  number: number;
  description: string;
  physical_indicator: string | null;
  unit: string | null;
  quantity_planned: number;
  quantity_achieved: number;
  start_date: string | null;
  end_date: string | null;
  execution_description: string | null;
  verification_means: string | null;
  result_notes: string | null;
  status: GoalStatus;
};

export type ProjectDisbursement = {
  id: string;
  project_id: string;
  year: number;
  month: number;
  value_grantor: number;
  value_counterpart: number;
  received: boolean;
};
