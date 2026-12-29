import type { MetadataRoute } from 'next';

const BASE = 'https://diet-asisstant-app.vercel.app';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/onboarding', '/auth/callback', '/api/'],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
