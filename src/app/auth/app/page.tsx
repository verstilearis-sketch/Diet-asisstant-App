'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

// Native-app session handoff: the Android shell loads this page with the
// session tokens in the URL fragment (fragments are never sent to the
// server). We set the session, scrub the fragment from history, and go
// to the dashboard. This avoids unreliable WebView localStorage injection
// on some devices (e.g. Poco/MIUI).
export default function AppHandoffPage() {
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const hash = window.location.hash.replace(/^#/, '');
        const params = new URLSearchParams(hash);
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        window.history.replaceState(null, '', window.location.pathname);
        if (!access_token || !refresh_token) {
          window.location.replace('/auth');
          return;
        }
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
    </main>
  );
}
