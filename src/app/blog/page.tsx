import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteNav } from '@/components/SiteNav';
import { ZaiqIcon } from '@/components/icons';
import { ARTICLES } from '@/data/articles';

export const metadata: Metadata = {
  title: 'Blog — Zaiq',
  description:
    'Practical nutrition guides: BMR, TDEE, BMI, Indian meal plans, and Kashmiri diet strategies — all backed by real science.',
  alternates: { canonical: '/blog' },
};

export default function BlogIndex() {
  return (
    <div className="page-shell">
      <SiteNav />

      <main className="container" style={{ maxWidth: 760, paddingTop: '3rem', paddingBottom: '4rem' }}>
        <div className="eyebrow" style={{ marginBottom: '1rem' }}>Blog</div>
        <h1 style={{ fontSize: 'var(--fs-display)', marginBottom: 'var(--sp-2)', lineHeight: 1.15 }}>
          Nutrition, explained properly.
        </h1>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-body)', lineHeight: 1.7, marginBottom: 'var(--sp-6)', maxWidth: 600 }}>
          No miracle foods, no detox teas. Just the science behind the numbers your plan is built on —
          and practical guides for eating well in India.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {ARTICLES.map((a) => (
            <Link
              key={a.slug}
              href={`/blog/${a.slug}`}
              style={{
                display: 'block',
                padding: '1.5rem',
                borderRadius: '1rem',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                textDecoration: 'none',
              }}
            >
              <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)', color: 'var(--color-text)', lineHeight: 1.35 }}>
                {a.title}
              </h2>
              <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-body)', lineHeight: 1.65, marginBottom: 'var(--sp-1)' }}>
                {a.description}
              </p>
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
                {a.readMinutes} min read
              </span>
            </Link>
          ))}
        </div>
      </main>

      <footer style={{ borderTop: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <Link href="/" className="brand" style={{ fontSize: 'var(--fs-body)' }}>
            <span className="brand-mark" style={{ width: 36, height: 36 }}><ZaiqIcon size={20} /></span>
            Zaiq
          </Link>
          <nav style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }} aria-label="Footer">
            <Link href="/how-it-works" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>How it works</Link>
            <Link href="/numbers" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>The numbers</Link>
            <Link href="/faq" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>FAQ</Link>
            <Link href="/blog" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>Blog</Link>
            <Link href="/about" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>About</Link>
            <Link href="/privacy" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>Privacy Policy</Link>
            <Link href="/terms" className="nav-link" style={{ fontSize: 'var(--fs-caption)' }}>Terms</Link>
          </nav>
          <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)', maxWidth: 480 }}>
            For informational purposes only — not medical advice. © 2026 Zaiq.
          </p>
        </div>
      </footer>
    </div>
  );
}
