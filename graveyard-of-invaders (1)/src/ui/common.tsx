import { useEffect, type ReactNode } from 'react';
import { sfx } from '../game/audio';
import type { Settings } from '../game/core';
import { KEY_ART } from '../data/content';

import { tr, type Lang } from '../i18n';

export interface Save {
  lang?: Lang;
  done: Record<string, { score: number; stars: number }>;
  settings: Settings;
}

const KEY = 'two-rivers-save-v1';

export function loadSave(): Save {
  const def: Save = { done: {}, settings: { sens: 1, volume: 0.8, quality: 'high', difficulty: 1 } };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<Save>;
    return { lang: p.lang, done: p.done ?? {}, settings: { ...def.settings, ...(p.settings ?? {}) } };
  } catch {
    return def;
  }
}

export function storeSave(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export function useKey(handler: (e: KeyboardEvent) => void, deps: unknown[] = []) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => handler(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function Btn({ children, onClick, primary, small, disabled, className = '', accent }: { children: ReactNode; onClick?: () => void; primary?: boolean; small?: boolean; disabled?: boolean; className?: string; accent?: string }) {
  return (
    <button
      disabled={disabled}
      onMouseEnter={() => sfx.ui('hover')}
      onClick={() => {
        sfx.init();
        sfx.ui(primary ? 'start' : 'click');
        onClick?.();
      }}
      style={primary && accent ? { background: accent } : undefined}
      className={`cut-sm group relative font-display font-semibold uppercase tracking-[0.18em] transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none ${small ? 'px-4 py-2 text-sm' : 'px-7 py-3 text-lg'} ${
        primary ? 'bg-sand text-ink hover:brightness-110 hover:translate-x-0.5' : 'bg-white/5 text-stone-200 border border-white/15 hover:bg-white/12 hover:border-sand/70 hover:text-sand-2'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Backdrop({ image = KEY_ART, dim = 0.72, children }: { image?: string; dim?: number; children: ReactNode }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink grain">
      <div key={image} className="absolute inset-0 anim-in">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${image})`, animation: 'kenburns 40s ease-in-out infinite alternate' }} />
      </div>
      <div className="absolute inset-0" style={{ background: `linear-gradient(${document.documentElement.dir === 'rtl' ? 270 : 90}deg, rgba(7,9,10,${Math.min(1, dim + 0.2)}) 0%, rgba(7,9,10,${dim}) 45%, rgba(7,9,10,${dim * 0.55}) 100%)` }} />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/60" />
      <div className="absolute inset-0 scan pointer-events-none" />
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

export function TopBar({ title, kicker, onBack, right }: { title: string; kicker: string; onBack: () => void; right?: ReactNode }) {
  useKey((e) => {
    if (e.code === 'Escape') {
      sfx.ui('back');
      onBack();
    }
  }, [onBack]);
  return (
    <header className="flex items-end justify-between gap-6 px-6 pt-6 md:px-12 md:pt-9">
      <div className="flex items-end gap-5 anim-r">
        <button
          onClick={() => {
            sfx.ui('back');
            onBack();
          }}
          onMouseEnter={() => sfx.ui('hover')}
          aria-label={tr('Back')}
          className="cut-sm mb-1 flex h-11 w-11 items-center justify-center border border-white/15 bg-white/5 text-xl text-stone-300 transition hover:border-sand hover:text-sand"
        >
          <span className="rtl:rotate-180">‹</span>
        </button>
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.35em] text-sand">{kicker}</div>
          <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-wide text-stone-100 md:text-5xl">{title}</h1>
        </div>
      </div>
      <div className="anim-l hidden items-center gap-4 sm:flex">{right}</div>
    </header>
  );
}

export function Stars({ n, size = 16 }: { n: number; size?: number }) {
  return (
    <span className="inline-flex gap-1" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" className={i < n ? 'text-sand' : 'text-white/15'}>
          <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z" />
        </svg>
      ))}
    </span>
  );
}

export const MODE_ICON: Record<string, string> = { infantry: '⌖', flight: '✈', tank: '▰', aa: '◎' };
export const DIFFS = ['RECRUIT', 'REGULAR', 'VETERAN'];
