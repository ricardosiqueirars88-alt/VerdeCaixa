import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/context/ThemeContext';
import { FinanceProvider } from '@/context/FinanceContext';

export const metadata: Metadata = {
  title: 'Família Fuzita Siqueira — Fluxo de Caixa',
  description:
    'Controle financeiro multi-contas pessoal e familiar com transporte automático de saldo mensal, reservas, acertos com terceiros e relatórios em Excel/CSV.',
  icons: {
    icon: '/logo-familia-light.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#064E3B' },
    { media: '(prefers-color-scheme: dark)', color: '#080A09' },
  ],
};

const themeInitScript = `
(function() {
  try {
    var t = localStorage.getItem('verdecaixa_theme');
    var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-[#f5f7f6] text-zinc-950 dark:bg-[#080a09] dark:text-zinc-50 transition-colors duration-200">
        <ThemeProvider>
          <FinanceProvider>{children}</FinanceProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
