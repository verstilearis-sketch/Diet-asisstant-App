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
      'Session and security records: when you sign in or out, Zaiq records the time, a coarse place derived from your IP address (city/region/country where available, with the IP itself masked), and your browser, operating system and device type from the user-agent. This is for security — so unfamiliar logins stand out — and aggregate product insights only. It is never used to estimate your earnings or income, infer sensitive attributes, or set your price: any future subscription uses the same published tiers for everyone (students pay less, long-term plans cost less per month) and is never priced by device, IP or location. The last 50 session records are kept, shown to you in Accounts, included in your data export, and deleted with Delete Data.',
      'App activity: your meal plans, daily logs (meals, water, exercise, weight, mood), and messages you send to the in-app health coach.',
      'Optional health conditions and lab values: only if you choose to tick conditions (such as high blood pressure, diabetes, lactose intolerance, acne-prone skin or nasal congestion) or enter lab values (such as cholesterol, blood sugar or blood pressure) in onboarding or Accounts. They are used only for general nutrition guidance — which foods to encourage or limit, with reasons — and are shared with the health coach as part of your profile context. Zaiq never diagnoses anything from them. If you upload a lab report photo or PDF, it is sent to our third-party AI processing providers only to extract the values for you to check; the report itself is not stored, only the numbers you confirm. You can edit or remove conditions and values any time in Accounts; they are included in your data export and deleted with Delete Data.',
      'Optional religion: only if you choose to answer the religion question in onboarding. It is never inferred from your name, location, language or food, and it is used only to offer occasion-aware planning (for example, asking before Ramadan or Navratri whether you will be fasting). You can change or remove it any time, and declining changes nothing about your plan.',
      'Optional coarse location and timezone: only if you agree to share location, Zaiq stores rounded, area-level coordinates (about 11 km precision) and your timezone so timings like sehri, iftar and reminders follow your local clock. Never a precise pin, never background tracking, and you can remove it any time; without it, timings use your selected province and device timezone and are labelled approximate.',
    ],
  },
  {
    title: 'How we use it',
    body: [
      'Your data is used only to operate Zaiq for you: generating your meal plans, tracking your progress, and powering the health coach.',
      'We never sell your personal information and never share it with advertisers. We use privacy-friendly page analytics from our hosting provider to count visits; it does not build advertising profiles.',
    ],
  },
  {
    title: 'Where it is stored',
    body: [
      'Your account and app data are stored securely in our cloud database, protected by industry-standard encryption in transit and at rest.',
      'When you use AI features (meal analysis, the health coach, photo estimates), the text or image you submit — and, for the health coach, a summary of your profile and plan plus your chat history — is sent to one of our third-party AI processing providers solely to generate your result. Only if our primary providers are all unavailable does the coach fall back to a free keyless AI service; it is never contacted while another provider can answer. We never use your inputs to train models ourselves, and we never sell your data. Food photos you take with the Camera button are sent to our third-party vision providers only to identify the food and estimate portions; Zaiq does not store the photo. The optional body photo in onboarding is separate from your profile photo: it is sent to the same vision providers only to estimate your body type, then discarded — Zaiq never stores it in your profile or cloud, only the body type you confirm is saved. Your profile photo (from Google or uploaded by you) is stored with your plan and is never analysed. Barcode scans look the code up in a public food database; only the food you confirm is saved to your log. Voice input, where you use the microphone button, is transcribed by the speech service of your browser vendor — Zaiq never records or uploads your audio and only receives the resulting text, which you can edit before saving or sending. On longer dictation fields, that transcript text (only the words you just dictated, nothing else from the field) is then sent to the same AI processing providers for a cleanup pass that fixes misheard words and spelling; you can switch back to your original words, or turn this polish off entirely, from the note that appears after dictating. Note that these providers process this data under their own privacy policies, and some may use it to improve their services — so please avoid including highly sensitive personal details in health coach messages.',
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
        <h1 style={{ fontSize: 'var(--fs-title)', marginBottom: 'var(--sp-1)' }}>Privacy Policy</h1>
        <p style={{ color: 'var(--color-muted)', fontSize: 'var(--fs-caption)', marginBottom: 'var(--sp-6)' }}>
          Last updated: December 29, 2026
        </p>
        {SECTIONS.map((s) => (
          <section key={s.title} style={{ marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-1)' }}>{s.title}</h2>
            <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {s.body.map((p, i) => (
                <li key={i} style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-muted)', lineHeight: 1.7 }}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
        <Link href="/" className="btn-secondary" style={{ display: 'inline-block', textDecoration: 'none', marginTop: '0.5rem' }}>
          Back to home
        </Link>
        <p style={{ marginTop: '1.5rem', fontSize: 'var(--fs-caption)', color: 'var(--color-muted)' }}>
          Also see our <Link href="/terms" style={{ color: 'var(--color-text)', textDecoration: 'underline' }}>Terms of Service</Link>.
        </p>
      </div>
    </div>
      <SiteFooter />
    </div>
  );
}
