import { DM_Sans } from 'next/font/google';

// Fonte da marca Peo Sistemas nas telas de entrada (login, cadastro, recuperar senha).
const dmSans = DM_Sans({ subsets: ['latin'], weight: ['400', '500', '700', '800'], display: 'swap' });

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className={dmSans.className}>{children}</div>;
}
