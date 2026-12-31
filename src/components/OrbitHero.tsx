'use client';

import * as React from 'react';
import {
  BarcodeIcon, BotIcon, CameraIcon, FlameIcon, SaladIcon,
  SmileIcon, SparklesIcon, TrophyIcon,
} from '@/components/icons';

/* Front-page hero: an editorial serif headline over a slowly
   turning ring of curved glass cards around the ZAIQ wordmark,
   each card a real moment from the app. Cards counter-rotate so
   they always face the reader; the wordmark sits at depth zero
   in the same scene, so front cards pass over it and back cards
   pass behind it. Under reduced motion the ring simply rests. */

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

export function OrbitHero({ children }: { children: React.ReactNode }) {
  return (
    <section className="orbit-hero" aria-label="Zaiq — food that fits your body">
      <div className="orbit-copy">
        <p className="hero-badge orbit-in" style={{ animationDelay: '0ms' }}>Nutrition planner</p>
        <h1 className="orbit-title orbit-in" style={{ animationDelay: '90ms' }}>
          Food that fits <em>your body</em>
        </h1>
        <p className="orbit-sub orbit-in" style={{ animationDelay: '180ms' }}>
          Zaiq computes your daily calories with the Mifflin-St Jeor equation and
          builds a 7-day meal plan around the food you actually eat, with macros
          and portions included.
        </p>
        <div className="orbit-cta orbit-in" style={{ animationDelay: '270ms' }}>{children}</div>
      </div>

      <div className="orbit-stage" aria-hidden="true">
        <div className="orbit-scene">
          <div className="orbit-ring">
            {CARDS.map((card, i) => (
              <div
                key={card.title}
                className="orbit-slot"
                style={{ '--a': `${(360 / CARDS.length) * i}deg` } as React.CSSProperties}
              >
                <div
                  className="orbit-card"
                  style={{ '--orbit-tint': card.tint } as React.CSSProperties}
                >
                  <span className="orbit-card-icon">{card.icon}</span>
                  <strong>{card.title}</strong>
                  <span>{card.line}</span>
                </div>
              </div>
            ))}
          </div>
          {/* Wordmark lives in the same 3D scene at depth zero:
              cards swinging in front pass over it, cards behind
              are covered by it. It also turns around its own
              vertical axis; front and back faces both read ZAIQ,
              so it spins like a sign, never mirrored. */}
          <div className="orbit-wordmark">
            <span className="orbit-wordmark-spin">
              <span className="orbit-wordmark-face">ZAIQ</span>
              <span className="orbit-wordmark-face orbit-wordmark-back" aria-hidden="true">ZAIQ</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
