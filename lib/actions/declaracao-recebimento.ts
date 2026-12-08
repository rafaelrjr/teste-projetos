'use server';

import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';
import { buildReceiptRows, receiptDeclarationTitle, type ReceiptSelection } from '@/lib/utils/receipt-declaration';
import type { Invoice, InvoiceItem, BudgetItem } from '@/lib/types/projeto';

export type ReceiptXlsxResult = { error: string } | { base64: string; filename: string };

const THIN = { style: 'thin' as const };
const MEDIUM = { style: 'medium' as const };

// Extensões de imagem que o gerador de Excel consegue embutir. Se a logo
// cadastrada for SVG (o campo de upload aceita), ela não entra no Excel —
// o formato de planilha exige raster — mas continua aparecendo normalmente
// no PDF, que é HTML e não tem essa limitação.
const EMBEDDABLE_IMAGE_EXT: Record<string, 'png' | 'jpeg' | 'gif'> = {
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  gif: 'gif',
};

export async function generateReceiptDeclarationXlsx(
  projectId: string,
  selections: ReceiptSelection[]
): Promise<ReceiptXlsxResult> {
  if (!projectId || selections.length === 0) {
    return { error: 'Selecione ao menos uma nota fiscal.' };
  }

  const supabase = await createClient();
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('term_number, term_type, invoices(*, invoice_items(*)), budget_items(*)')
    .eq('id', projectId)
    .single();

  if (projectError || !project) {
    return { error: 'Projeto não encontrado.' };
  }
  if (!project.term_number) {
    return { error: 'Cadastre o número do termo no projeto antes de gerar a declaração.' };
  }

  const rows = buildReceiptRows(
    (project.invoices ?? []) as (Invoice & { invoice_items?: InvoiceItem[] })[],
    (project.budget_items ?? []) as BudgetItem[],
    selections
  );
  if (rows.length === 0) {
    return { error: 'Nenhuma nota fiscal válida selecionada.' };
  }

  const org = await getOrganizationSettings().catch(() => null);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Declaração');

  sheet.columns = [
    { width: 9.1 },
    { width: 44.4 },
    { width: 33.7 },
    { width: 19.1 },
    { width: 15.6 },
    { width: 14.3 },
    { width: 33.1 },
  ];

  function mergedHeaderLine(row: number, value: string, size: number, border?: boolean) {
    const range = `B${row}:G${row}`;
    sheet.mergeCells(range);
    const cell = sheet.getCell(`B${row}`);
    cell.value = value;
    cell.font = { bold: true, size };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    if (border) {
      cell.border = { top: MEDIUM, bottom: MEDIUM, left: MEDIUM, right: MEDIUM };
    }
  }

  mergedHeaderLine(1, receiptDeclarationTitle(project.term_type, project.term_number, vocabLabels(await getVocabulary(), 'term_type')), 18, true);
  mergedHeaderLine(2, [org?.company_name ?? 'Instituição', org?.cnpj ? `CNPJ: ${org.cnpj}` : null].filter(Boolean).join('  '), 11);
  mergedHeaderLine(3, org?.address ?? '', 11);
  mergedHeaderLine(4, org?.email ? `E-mail: ${org.email}` : '', 11);
  mergedHeaderLine(5, org?.phone ? `Telefone: ${org.phone}` : '', 11);
  sheet.getRow(1).height = 22.5;
  for (let r = 2; r <= 5; r++) sheet.getRow(r).height = 13.5;

  // Logo da instituição, no canto esquerdo (coluna A, que fica só de
  // margem no restante da tabela) — se falhar por qualquer motivo (sem
  // logo cadastrada, formato SVG, erro ao baixar), a declaração segue sem
  // ela normalmente.
  if (org?.logo_path) {
    try {
      const ext = org.logo_path.split('.').pop()?.toLowerCase() ?? '';
      const extension = EMBEDDABLE_IMAGE_EXT[ext];
      if (extension) {
        const { data: logoBlob } = await supabase.storage.from('organization-assets').download(org.logo_path);
        if (logoBlob) {
          const arrayBuffer = await logoBlob.arrayBuffer();
          const base64Logo = Buffer.from(arrayBuffer).toString('base64');
          const imageId = workbook.addImage({ base64: `data:image/${extension};base64,${base64Logo}`, extension });
          sheet.addImage(imageId, { tl: { col: 0.1, row: 0.15 }, ext: { width: 60, height: 60 } });
        }
      }
    } catch {
      // segue sem a logo
    }
  }

  const headers = ['FORNECEDOR', 'ITEM', 'Nº NF', 'VALOR', 'DATA', 'ASSINATURA DO RECEBEDOR'];
  headers.forEach((label, i) => {
    const col = i + 2; // começa na coluna B
    const cell = sheet.getCell(6, col);
    cell.value = label;
    cell.font = { bold: true, size: 12 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: MEDIUM,
      bottom: THIN,
      left: col === 2 ? MEDIUM : THIN,
      right: col === 7 ? MEDIUM : THIN,
    };
  });
  sheet.getRow(6).height = 22.2;

  let rowNum = 7;
  for (const row of rows) {
    const values = [row.supplierName, row.itemDescription, row.invoiceNumber, row.value, new Date(`${row.date}T00:00:00`), ''];
    values.forEach((value, i) => {
      const col = i + 2;
      const cell = sheet.getCell(rowNum, col);
      cell.value = value;
      cell.alignment = { vertical: 'middle', wrapText: true, horizontal: i >= 2 ? 'center' : 'left' };
      cell.border = {
        bottom: THIN,
        left: col === 2 ? MEDIUM : THIN,
        right: col === 7 ? MEDIUM : THIN,
      };
      if (i === 3) cell.numFmt = '"R$" #,##0.00';
      if (i === 4) cell.numFmt = 'dd/mm/yyyy';
    });
    sheet.getRow(rowNum).height = 22.2;
    rowNum++;
  }

  rowNum++; // linha em branco, como no modelo
  const declCell = sheet.getCell(rowNum, 2);
  declCell.value = 'DECLARO QUE RECEBI AS MERCADORIAS DESCRITAS NAS NOTAS FISCAIS ACIMA RELACIONADAS.';
  declCell.font = { bold: true, size: 11 };

  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = Buffer.from(buffer).toString('base64');
  const safeTermNumber = project.term_number.replace(/[^\w.-]+/g, '_');

  return { base64, filename: `Declaracao_Recebimento_${safeTermNumber}.xlsx` };
}
