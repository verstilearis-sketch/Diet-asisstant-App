import Link from 'next/link';
import { ZaiqIcon } from '@/components/icons';
import { SiteNav } from '@/components/SiteNav';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = {
  title: 'Privacy Policy — Zaiq',
  description: 'How Zaiq collects, uses, and protects your data.',
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What we collect',
    body: [
      'Account information: your name and email address, provided when you sign up directly or via Google sign-in.',
      'Health profile: the details you enter in the questionnaire — such as age, height, weight, health goals, activity level, and dietary preferences — used to build your personalized plan.',
      'App activity: your meal plans, daily logs (meals, water, exercise, weight, mood), and messages you send to the in-app health coach.',
    ],
  },
  {
    title: 'How we use it',
    body: [
      'Your data is used only to operate Zaiq for you: generating your meal plans, tracking your progress, and powering the health coach.',
      'We never sell your personal information and never share it with advertisers.',
    ],
  },
  {
    title: 'Where it is stored',
    body: [
      'Your account and app data are stored securely in our cloud database, protected by industry-standard encryption in transit and at rest.',
      'When you use AI features (meal analysis, the health coach, photo estimates), the text or image you submit — and, for the health coach, a summary of your profile and plan plus your chat history — is sent to one of our AI processing providers solely to generate your result: Google Gemini, Groq, or OpenRouter. Only if all three are unavailable does the coach fall back to Pollinations, a free keyless service; it is never contacted while another provider can answer. We never use your inputs to train models ourselves, and we never sell your data. Voice input, where you use the microphone button, is transcribed by the speech service of your browser vendor (for example Google, in Chrome) — Zaiq never records or uploads your audio and only receives the resulting text, which you can edit before saving or sending. On longer dictation fields, that transcript text (only the words you just dictated, nothing else from the field) is then sent to the same AI providers named above for a cleanup pass that fixes misheard words and spelling; you can switch back to your original words, or turn this polish off entirely, from the note that appears after dictating. Note that these providers process this data under their own privacy policies, and some may use it to improve their services — so please avoid including highly sensitive personal details in health coach messages.',
    ],
  },
  {
    title: 'Nutrition data sources',
    body: [
      'Zaiq looks up real nutrition values from published food-composition databases where possible: the ICMR National Institute of Nutrition\'s Indian Food Composition Tables (2017), the Anuvaad Indian Nutrient Databank, Open Food Facts (ODbL license), and the U.S. Department of Agriculture\'s FoodData Central.',
      'When a food isn\'t in these databases, our AI estimates its nutrition from your description — those entries are marked as estimates in the app.',
    ],
  },
  {
    title: 'Your control',
    body: [
      'Reset data on the dashboard permanently deletes your profile, diet plans and daily logs from our database and signs you out. Your Google sign-in identity itself is not deleted by Reset data — to remove that too, revoke Zaiq in your Google Account settings or contact us.',
      'Google sign-in users can also revoke Zaiq\'s access at any time from their Google Account security settings.',
    ],
  },
  {
    title: 'Contact',
    body: [
      'For privacy questions or data requests, contact us at the support email listed on our Google OAuth consent screen.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="page-shell">
      <SiteNav />
    <div className="auth-wrap" style={{ alignItems: 'flex-start', paddingTop: '4rem', paddingBottom: '4rem' }}>
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />
      <div className="glass-card fade-in-up" style={{ maxWidth: 720, width: '100%', padding: '2.5rem' }}>
        <Link href="/" style={{ display: 'inline-block', marginBottom: '1.5rem' }} aria-label="Zaiq home">
          <span className="auth-logo" style={{ marginBottom: 0 }}><ZaiqIcon size={33} /></span>
        </Link>
        <h1 style={{ fontSize: '1.75rem', marginBottom: '0.4rem' }}>Privacy Policy</h1>
        <p style={{ color: 'var(--color-muted)', fontSize: '0.88rem', marginBottom: '2rem' }}>
          Last updated: December 29, 2026
        </p>
        {SECTIONS.map((s) => (
          <section key={s.title} style={{ marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: '1.05rem', marginBottom: '0.6rem' }}>{s.title}</h2>
            <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {s.body.map((p, i) => (
                <li key={i} style={{ fontSize: '0.9rem', color: 'var(--color-muted)', lineHeight: 1.7 }}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
        <Link href="/" className="btn-secondary" style={{ display: 'inline-block', textDecoration: 'none', marginTop: '0.5rem' }}>
          Back to home
        </Link>
        <p style={{ marginTop: '1.5rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
          Also see our <Link href="/terms" style={{ color: 'var(--color-text)', textDecoration: 'underline' }}>Terms of Service</Link>.
        </p>
      </div>
    </div>
      <SiteFooter />
    </div>
  );
}
