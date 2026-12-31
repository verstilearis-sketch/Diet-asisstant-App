import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';

const LINKS = [
  { href: '/how-it-works', label: 'How it works' },
  { href: '/numbers', label: 'The numbers' },
  { href: '/faq', label: 'FAQ' },
  { href: '/blog', label: 'Blog' },
  { href: '/about', label: 'About' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms' },
];

export function SiteFooter() {
  return (
    <footer className="container" style={{ paddingTop: '2rem', paddingBottom: '2.5rem', textAlign: 'center' }}>
      <nav className="site-footer-links" aria-label="Footer">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href}>{l.label}</Link>
        ))}
      </nav>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.25rem' }}>
        <ThemeToggle />
      </div>
      <p style={{ color: 'var(--color-faint)', fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-2)' }}>
        For informational purposes only — not medical advice. © 2026 Zaiq.
      </p>
    </footer>
  );
}
