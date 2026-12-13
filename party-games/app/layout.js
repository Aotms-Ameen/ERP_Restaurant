import './globals.css';
// Clean white / black / orange skin. Loaded second so it overrides globals.css;
// remove this one line to fall back to the original neon theme.
import './theme-clean.css';
import SiteHeader from '@/components/party/SiteHeader';
import { LanguageProvider } from '@/components/i18n/LanguageProvider';

export const metadata = {
  title: 'Party Animal · Bring the Vibe',
  description: 'Party Animal: party games for 2 to 16 players on one screen. Predators, prey and small sips.',
  applicationName: 'Party Animal',
  openGraph: { title: 'Party Animal', description: 'Party games for 2 to 16 players on one screen. Predators, prey and small sips.', siteName: 'Party Animal', type: 'website' },
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🍸</text></svg>" },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&family=Noto+Sans+Thai:wght@400;500;700;900&display=swap" rel="stylesheet" />
      </head>
      <body>
        <LanguageProvider>
          <div className="bg-glow" aria-hidden="true" />
          <div className="app">
            <SiteHeader />
            <main>{children}</main>
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
