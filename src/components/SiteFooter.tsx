import Link from 'next/link';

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
      <p style={{ color: 'var(--color-faint)', fontSize: '0.75rem', marginTop: '1rem' }}>
        For informational purposes only — not medical advice. © 2026 Zaiq.
      </p>
    </footer>
  );
}
