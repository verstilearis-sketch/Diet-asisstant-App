import Link from 'next/link';
import { ZaiqIcon } from '@/components/icons';

// ── Custom 404 ────────────────────────────────────────────────────

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        background: 'var(--color-bg)',
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: '26rem' }}>
        <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'center' }}>
          <ZaiqIcon size={56} />
        </div>
        <h1 style={{ fontSize: 'var(--fs-display)', marginBottom: 'var(--sp-1)', color: 'var(--color-text)' }}>
          Page not found
        </h1>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-body)', lineHeight: 1.6, marginBottom: 'var(--sp-6)' }}>
          This page wandered off the meal plan. Let&apos;s get you back on track.
        </p>
        <Link
          href="/"
          className="btn-primary"
          style={{ display: 'inline-block', textDecoration: 'none', padding: '0.75rem 1.75rem' }}
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
