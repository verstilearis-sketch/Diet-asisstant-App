import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteNav } from '@/components/SiteNav';
import { notFound } from 'next/navigation';
import { ZaiqIcon } from '@/components/icons';
import { ARTICLES, getArticle, type ArticleBlock } from '@/data/articles';
import { ArticleSidebar } from '@/components/ArticleSidebar';
import { slugify } from '@/lib/slugify';

export async function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};
  return {
    title: `${article.title} — Zaiq`,
    description: article.description,
    keywords: article.keywords,
    alternates: { canonical: `/blog/${article.slug}` },
    openGraph: {
      title: article.title,
      description: article.description,
      type: 'article',
      publishedTime: article.date,
    },
  };
}

function Block({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case 'h2':
      return <h2 id={block.text ? slugify(block.text) : undefined} className="scroll-mt" style={{ fontSize: 'var(--fs-title)', marginTop: 'var(--sp-6)', marginBottom: 'var(--sp-1)', lineHeight: 1.3 }}>{block.text}</h2>;
    case 'h3':
      return <h3 style={{ fontSize: 'var(--fs-body)', marginTop: 'var(--sp-3)', marginBottom: 'var(--sp-1)' }}>{block.text}</h3>;
    case 'formula':
      return (
        <pre style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-border)',
          borderRadius: '0.75rem', padding: '1.25rem', overflowX: 'auto',
          fontSize: 'var(--fs-body)', lineHeight: 1.7, margin: '1.25rem 0', whiteSpace: 'pre-wrap',
        }}>
          {block.text}
        </pre>
      );
    case 'ul':
      return (
        <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', paddingLeft: '1.25rem', margin: '1rem 0', lineHeight: 1.7 }}>
          {block.items?.map((item, i) => <li key={i} style={{ color: 'var(--color-text)' }}>{item}</li>)}
        </ul>
      );
    case 'callout':
      return (
        <div style={{
          background: 'color-mix(in srgb, var(--color-accent) 8%, transparent)',
          border: '1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)',
          borderRadius: '0.75rem', padding: '1.25rem', margin: '1.5rem 0',
          fontSize: 'var(--fs-body)', lineHeight: 1.7,
        }}>
          {block.text}
        </div>
      );
    default:
      return <p style={{ margin: '1rem 0', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{block.text}</p>;
  }
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const related = ARTICLES.filter((a) => a.slug !== slug).slice(0, 2);

  const headings = article.blocks
    .filter((b) => b.type === 'h2' && b.text)
    .map((b) => ({ id: slugify(b.text!), text: b.text! }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    author: { '@type': 'Person', name: 'Salik Lone' },
  };

  return (
    <div className="page-shell">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <SiteNav />

      <div className="article-layout container">
        <ArticleSidebar article={article} articles={ARTICLES} />

        <main className="article-main">
          <Link href="/blog" className="nav-link" style={{ fontSize: 'var(--fs-caption)', display: 'inline-block', marginBottom: 'var(--sp-3)' }}>
            ← All articles
          </Link>
          <h1 style={{ fontSize: 'var(--fs-display)', lineHeight: 1.2, marginBottom: 'var(--sp-1)' }}>
            {article.title}
          </h1>
          <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)', marginBottom: 'var(--sp-3)' }}>
            By Salik Lone · {article.readMinutes} min read
          </p>

          {headings.length > 0 && (
            <details className="mobile-toc">
              <summary>On this page</summary>
              <nav aria-label="Table of contents">
                {headings.map((h) => (
                  <a key={h.id} href={`#${h.id}`}>{h.text}</a>
                ))}
              </nav>
            </details>
          )}

          <article style={{ fontSize: 'var(--fs-body)', color: 'var(--color-text)' }}>
            {article.blocks.map((b, i) => <Block key={i} block={b} />)}
          </article>

          <div style={{
            marginTop: '3rem', padding: '2rem', borderRadius: '1rem',
            background: 'var(--color-surface)', border: '1px solid var(--color-border)', textAlign: 'center',
          }}>
            <p style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-3)' }}>
              Get a plan built on your body&apos;s math — free.
            </p>
            <Link href="/auth?mode=signup" className="btn-primary" style={{ display: 'inline-block', textDecoration: 'none', padding: '0.75rem 2rem' }}>
              Get started
            </Link>
          </div>

          {related.length > 0 && (
            <div className="article-keep-reading" style={{ marginTop: '3rem' }}>
              <h2 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-3)' }}>Keep reading</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {related.map((r) => (
                  <Link key={r.slug} href={`/blog/${r.slug}`} style={{
                    display: 'block', padding: '1.25rem', borderRadius: '0.75rem',
                    background: 'var(--color-surface)', border: '1px solid var(--color-border)', textDecoration: 'none',
                  }}>
                    <span style={{ fontSize: 'var(--fs-body)', color: 'var(--color-text)', fontWeight: 600 }}>{r.title}</span>
                    <span style={{ display: 'block', color: 'var(--color-muted)', fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-1)' }}>
                      {r.readMinutes} min read
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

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
