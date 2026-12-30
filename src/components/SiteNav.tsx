"use client";

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ZaiqIcon, HomeIcon, InfoIcon, BlogIcon, ShieldIcon } from '@/components/icons';
import { ThemeToggle } from '@/components/ThemeToggle';

export interface NavLink {
  href: string;
  label: string;
}

const DEFAULT_LINKS: NavLink[] = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/blog', label: 'Blog' },
  { href: '/privacy', label: 'Privacy Policy' },
];

const LINK_ICONS: Record<string, (p: { size?: number }) => React.ReactNode> = {
  '/': HomeIcon,
  '/about': InfoIcon,
  '/blog': BlogIcon,
  '/privacy': ShieldIcon,
};

/**
 * Site header: three-bar menu on the left holding the brand and
 * page links in a downward list, Get Started + Sign in beside it,
 * theme switch pushed to the right edge.
 */
export function SiteNav({ links = DEFAULT_LINKS }: { links?: NavLink[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  // Warm the signup chunk on finger-down so the tap feels instant on phones.
  const warmAuth = () => router.prefetch('/auth?mode=signup');

  const [prevPathname, setPrevPathname] = React.useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  React.useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const onBrandClick = (e: React.MouseEvent) => {
    if (pathname === '/') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setOpen(false);
  };

  return (
    <nav className="site-nav" ref={rootRef}>
      <div className="site-nav-inner">
        <div className="nav-left">
          <button
            ref={buttonRef}
            type="button"
            className="nav-menu-btn"
            aria-expanded={open}
            aria-controls="site-nav-menu"
            aria-haspopup="true"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            <span className={`nav-bars ${open ? 'nav-bars-open' : ''}`} aria-hidden="true">
              <span /><span /><span />
            </span>
          </button>
          <Link href="/" className="nav-wordmark" onClick={onBrandClick} aria-label="Zaiq, AI Nutrition Planner, home">
            <span className="nav-wordmark-name">Zaiq</span>
            <span className="nav-wordmark-tag">AI Nutrition Planner</span>
          </Link>
          <Link href="/auth?mode=signup" prefetch={true} onPointerDown={warmAuth} className="nav-cta-solid">
            Get Started
          </Link>
          <Link href="/auth?mode=signin" className="btn-ghost nav-signin">Sign in</Link>
        </div>
        <div className="nav-right">
          <ThemeToggle />
        </div>
      </div>

      {open && (
        <div id="site-nav-menu" ref={panelRef} className="nav-menu-panel" role="menu" aria-label="Site">
          <Link href="/" className="brand nav-menu-brand" onClick={onBrandClick} aria-label="Zaiq home">
            <span className="brand-mark"><ZaiqIcon size={26} /></span>
            Zaiq
          </Link>
          {links.map((l) => {
            const Icon = LINK_ICONS[l.href];
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                role="menuitem"
                aria-current={active ? 'page' : undefined}
                className={`nav-menu-link ${active ? 'nav-menu-link-active' : ''}`}
                onClick={() => setOpen(false)}
              >
                {Icon ? <Icon size={18} /> : null}
                {l.label}
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );
}
