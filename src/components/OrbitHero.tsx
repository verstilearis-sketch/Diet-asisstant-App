'use client';

import * as React from 'react';
import {
  BarcodeIcon, BotIcon, CameraIcon, FlameIcon, SaladIcon,
  SmileIcon, SparklesIcon, TrophyIcon,
} from '@/components/icons';

/* Front-page hero: an editorial serif headline over a slowly
   turning ring of curved glass cards, each one a real moment
   from the app. Cards counter-rotate so they always face the
   reader; under reduced motion the ring simply rests. */

type OrbitCard = {
  icon: React.ReactNode;
  title: string;
  line: string;
  tint: string;
};

const CARDS: OrbitCard[] = [
  { icon: <SaladIcon size={20} />, title: 'Your meal plan', line: 'Built around the food you actually eat', tint: 'var(--tile-mint)' },
  { icon: <FlameIcon size={20} />, title: 'Calorie gauge', line: 'Your day at a glance, honest numbers', tint: 'var(--tile-lemon)' },
  { icon: <BarcodeIcon size={20} />, title: 'Scan a pack', line: 'Point, scan, know what is inside', tint: 'var(--tile-sky)' },
  { icon: <CameraIcon size={20} />, title: 'Photo a plate', line: 'One still, portions estimated for you', tint: 'var(--tile-coral)' },
  { icon: <SmileIcon size={20} />, title: 'Mood check-in', line: 'Morning, day, night — patterns emerge', tint: 'var(--tile-lemon)' },
  { icon: <BotIcon size={20} />, title: 'Ask the coach', line: 'Answers that know your plan and goal', tint: 'var(--tile-mint)' },
  { icon: <TrophyIcon size={20} />, title: 'Milestones', line: 'Two days in already counts', tint: 'var(--tile-sky)' },
  { icon: <SparklesIcon size={20} />, title: 'Monthly Wrapped', line: 'Your month, told back to you', tint: 'var(--tile-coral)' },
];

const NOTES = [
  { text: 'nun chai, counted', className: 'orbit-note orbit-note-a' },
  { text: 'kahwa before the walk', className: 'orbit-note orbit-note-b' },
  { text: 'rogan josh, portioned', className: 'orbit-note orbit-note-c' },
  { text: 'haakh, weighed in', className: 'orbit-note orbit-note-d' },
];

export function OrbitHero({ children }: { children: React.ReactNode }) {
  return (
    <section className="orbit-hero" aria-label="Zaiq — food that fits your body">
      {/* Connector lines draw in behind the ring */}
      <svg className="orbit-lines" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M120 520 C 340 380, 460 300, 600 320" />
        <path d="M1080 500 C 880 380, 740 300, 600 320" />
        <path d="M600 640 C 600 520, 600 430, 600 340" />
      </svg>

      <div className="orbit-copy">
        <p className="hero-badge orbit-in" style={{ animationDelay: '0ms' }}>AI nutrition planner</p>
        <h1 className="orbit-title orbit-in" style={{ animationDelay: '90ms' }}>
          Food that fits <em>your body</em>
        </h1>
        <p className="orbit-sub orbit-in" style={{ animationDelay: '180ms' }}>
          Zaiq computes your daily calories with the Mifflin-St Jeor equation and
          builds a 7-day meal plan around the food you actually eat — macros,
          portions and all.
        </p>
        <div className="orbit-cta orbit-in" style={{ animationDelay: '270ms' }}>{children}</div>
      </div>

      <div className="orbit-stage" aria-hidden="true">
        <div className="orbit-ring">
          {CARDS.map((card, i) => (
            <div
              key={card.title}
              className="orbit-slot"
              style={{ '--a': `${(360 / CARDS.length) * i}deg` } as React.CSSProperties}
            >
              <div className="orbit-card" style={{ background: `var(--lg-sheen), color-mix(in srgb, ${card.tint} 34%, var(--glass-2))` }}>
                <span className="orbit-card-icon">{card.icon}</span>
                <strong>{card.title}</strong>
                <span>{card.line}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="orbit-core">
          <span className="orbit-core-mark">Z</span>
        </div>
        {NOTES.map((note) => (
          <span key={note.text} className={note.className}>{note.text}</span>
        ))}
        <svg className="orbit-badge" viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <path id="orbit-badge-circle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
          </defs>
          <text>
            <textPath href="#orbit-badge-circle">real math · real food · zaiq · </textPath>
          </text>
        </svg>
      </div>
    </section>
  );
}
