import type { Metadata } from 'next';
import { Basic } from 'next/font/google';
import { AuthProvider } from '@/context/AuthContext';
import { CompanyProvider } from '@/context/CompanyContext';
import { ToastProvider } from '@/components/providers/ToastProvider';
import './globals.css';

const basic = Basic({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-basic',
  weight: ['400'],
});

export const metadata: Metadata = {
  title: 'Clear Land CRM',
  description: 'Real estate CRM',
  icons: {
    icon: '/logo2.png',
    apple: '/logo2.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={basic.variable}>
      <body className="font-sans">
        <CompanyProvider>
          <AuthProvider>
            {children}
            <ToastProvider />
          </AuthProvider>
        </CompanyProvider>
      </body>
    </html>
  );
}
