import type { Metadata } from 'next';
import { Chakra_Petch, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-chakra',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PERIGEE — Orbital Flight & Freelancer Action',
  description:
    'Open-world 3D black-hole star system flight and combat game with Isogonal Aegis fields, hexagonal jump portals, orbital trade rings, outlaw hubs, and desert Kagomite storms.',
  openGraph: {
    title: 'PERIGEE — Orbital Flight & Freelancer Action',
    description:
      'Open-world 3D black-hole star system flight and combat game with Isogonal Aegis fields, hexagonal jump portals, orbital trade rings, outlaw hubs, and desert Kagomite storms.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PERIGEE — Orbital Flight & Freelancer Action',
    description:
      'Open-world 3D black-hole star system flight and combat game with Isogonal Aegis fields, hexagonal jump portals, orbital trade rings, outlaw hubs, and desert Kagomite storms.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#020306] text-slate-100 overflow-hidden select-none"
      >
        {children}
      </body>
    </html>
  );
}
