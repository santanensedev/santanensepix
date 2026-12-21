import type { Metadata, Viewport } from 'next';
import { Montserrat } from 'next/font/google';
import './globals.css';

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-montserrat',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Santanense Pix — Gestão de Cobranças',
  description: 'Aplicação interna da Viação Santanense para geração e acompanhamento de cobranças Pix via Woovi.',
  icons: {
    icon: '/favicon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#009EAA',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={montserrat.variable}>
      <body className="min-h-screen bg-[#F5F7F8] font-sans text-brand-ink antialiased selection:bg-brand-teal/20 selection:text-brand-teal-deep">
        {children}
      </body>
    </html>
  );
}
