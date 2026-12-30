'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

// Native-app session handoff: shell loads /auth/app#code=<one-time code>.
// Fragment is cleared immediately, code exchanged server-side once, session
// set, then dashboard. No third-party scripts on this page.
export default function AppHandoffPage() {
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const hash = window.location.hash.replace(/^#/, '');
        window.history.replaceState(null, '', window.location.pathname);
        const code = new URLSearchParams(hash).get('code');
        if (!code) {
          window.location.replace('/auth');
          return;
        }
        const res = await fetch('/api/auth/handoff', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) throw new Error('Handoff code expired. Sign in again.');
        const { access_token, refresh_token } = await res.json();
        const { error } = await getSupabase().auth.setSession({
          access_token,
          refresh_token,
        });
        if (error) throw error;
        window.location.replace('/dashboard');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Sign-in handoff failed.');
      }
    })();
  }, []);

  return (
    <main style={{ padding: 32, textAlign: 'center', fontFamily: 'sans-serif' }}>
      <p>{error || 'Finishing sign-in…'}</p>
      {!!error && <a href="/auth">Back to sign in</a>}
    </main>
  );
}
