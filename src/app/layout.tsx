import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import { GlobalChrome } from '@/components/GlobalChrome';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f4ee' },
    { media: '(prefers-color-scheme: dark)', color: '#0c120f' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL('https://diet-asisstant-app.vercel.app'),
  title: 'Zaiq — AI-Powered Nutrition & Fitness Planner',
  description: 'Get a personalized diet plan based on your goals, lifestyle, and location. Powered by smart AI nutrition science.',
  keywords: ['diet plan', 'nutrition', 'weight loss', 'meal plan', 'BMI calculator', 'fitness', 'calorie tracker'],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Zaiq',
    description: 'Your personal AI nutrition coach',
    type: 'website',
  },
  verification: {
    google: '_O3jFaMKeggtCMbXhQ7ba6OVyuCQzc-p0sU7ar0Zilo',
  },
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <GlobalChrome />
        <main id="main-content">
          {children}
        </main>
        <Analytics />
      </body>
    </html>
  );
}
