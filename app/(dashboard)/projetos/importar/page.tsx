import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { CsvImport } from '@/components/projetos/csv-import';

export default async function ImportarProjetosPage() {
  if (!(await currentUserIsStaff())) redirect('/projetos');
  return (
    <div className="max-w-3xl">
      <Link href="/projetos" className="text-sm text-gray-500 hover:text-gray-900">← Projetos</Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold text-gray-900">Importar projetos</h1>
      <p className="mb-5 text-sm text-gray-500">Cadastre vários projetos de uma vez a partir de uma planilha do Excel.</p>
      <CsvImport />
    </div>
  );
}
