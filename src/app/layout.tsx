import type { Metadata, Viewport } from 'next';
import { InstallAppPrompt } from '@/components/pwa/InstallAppPrompt';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#1E3A8A',
};

export const metadata: Metadata = {
  title: "TIDR (Ta'ang Immigration Daily Report)",
  description:
    "TIDR (Ta'ang Immigration Daily Report) — Township & Headquarters Daily Reporting System.",
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'TIDR',
  },
  icons: {
    apple: '/fonts/IDTL_logo.png',
    icon: [
      { url: '/fonts/IDTL_logo.png', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="my" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          as="font"
          type="font/ttf"
          href="/fonts/Pyidaungsu.ttf"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          as="font"
          type="font/ttf"
          href="/fonts/Pyidaungsu-Bold.ttf"
          crossOrigin="anonymous"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Myanmar:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-sans">
        <ThemeProvider>
          <OfflineBanner />
          {children}
          <ServiceWorkerRegister />
          <InstallAppPrompt />
        </ThemeProvider>
      </body>
    </html>
  );
}
