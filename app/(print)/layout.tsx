import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { FitToScreen } from '@/components/ui/fit-to-screen';

export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  return <div className="min-h-screen bg-gray-100 print:bg-white"><FitToScreen>{children}</FitToScreen></div>;
}
