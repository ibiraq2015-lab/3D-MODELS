import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { type MissionDef } from '../data/content';
import { CREDITS } from '../data/credits';
import { arsenal, figures, getLang, missions, timeline, tr, type Lang } from '../i18n';
import type { GameResult, Settings } from '../game/core';
import { sfx } from '../game/audio';
import { Backdrop, Btn, DIFFS, MODE_ICON, Stars, TopBar, useKey, type Save } from './common';

/* ───────────────────────── Title ───────────────────────── */

export function Title({ onStart }: { onStart: () => void }) {
  useEffect(() => {
    const go = () => {
      sfx.init();
      sfx.ui('start');
      onStart();
    };
    window.addEventListener('keydown', go);
    window.addEventListener('pointerdown', go);
    return () => {
      window.removeEventListener('keydown', go);
      window.removeEventListener('pointerdown', go);
    };
  }, [onStart]);
  return (
    <Backdrop dim={0.35}>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div className="font-mono text-[11px] uppercase tracking-[0.6em] text-sand anim-up">{tr('Bilad al-Rafidayn · The land between two rivers')}</div>
        <h1 className="mt-4 font-display text-[12vw] font-extrabold uppercase leading-[0.9] text-stone-100 drop-shadow-[0_6px_40px_rgba(0,0,0,0.8)] md:text-[112px]" style={{ animation: 'titleIn 1.6s cubic-bezier(0.2,0.7,0.2,1) both' }}>
          {tr('Graveyard of Invaders')}
        </h1>
        <div className="mt-5 flex items-center gap-4 anim-up" style={{ animationDelay: '0.7s' }}>
          <div className="h-px w-16 bg-sand md:w-28" />
          <div className="font-display text-xl font-semibold uppercase tracking-[0.4em] text-stone-200 md:text-2xl">{tr('War Chronicles · 1980 — 2026')}</div>
          <div className="h-px w-16 bg-sand md:w-28" />
        </div>
        <div className="mt-16 font-display text-xl uppercase tracking-[0.5em] text-stone-100 anim-up" style={{ animationDelay: '1.3s' }}>
          <span style={{ animation: 'blink 1.8s infinite' }}>{tr('Press any key')}</span>
        </div>
      </div>
      <p className="absolute bottom-6 left-1/2 w-[min(760px,90vw)] -translate-x-1/2 text-center text-[12px] leading-relaxed text-stone-400 anim-in" style={{ animationDelay: '1.6s' }}>
        {tr('An original game based on real events. Missions are interpretive composites, not simulations. Real people fought, suffered and died in these wars; the perspective shifts from mission to mission and the game takes no side.')}
      </p>
    </Backdrop>
  );
}

/* ───────────────────────── Language gate (first launch) ───────────────────────── */

export function LanguageGate({ onPick }: { onPick: (l: Lang) => void }) {
  const [hot, setHot] = useState<Lang>('en');
  useKey((e) => {
    if (e.code === 'ArrowLeft') setHot('en');
    else if (e.code === 'ArrowRight') setHot('ar');
    else if (e.code === 'Enter' || e.code === 'Space') onPick(hot);
    else if (e.code === 'KeyE') onPick('en');
    else if (e.code === 'KeyA') onPick('ar');
  }, [hot]);
  const opts: { id: Lang; big: string; small: string; font: string }[] = [
    { id: 'en', big: 'English', small: 'Play in English', font: '"Barlow Condensed", sans-serif' },
    { id: 'ar', big: 'العربية', small: 'العب بالعربية', font: '"Cairo", sans-serif' },
  ];
  return (
    <Backdrop dim={0.6}>
      <div dir="ltr" className="flex h-full flex-col items-center justify-center gap-10 px-6 text-center">
        <div className="anim-up">
          <div className="font-display text-4xl font-bold uppercase tracking-[0.12em] text-stone-100 md:text-5xl">Choose your language</div>
          <div dir="rtl" className="mt-2 text-3xl font-bold text-sand md:text-4xl" style={{ fontFamily: '"Cairo", sans-serif', letterSpacing: 0 }}>اختر لغتك</div>
        </div>
        <div className="grid w-full max-w-3xl gap-5 sm:grid-cols-2">
          {opts.map((o, i) => (
            <button
              key={o.id}
              lang={o.id}
              onMouseEnter={() => { sfx.ui('hover'); setHot(o.id); }}
              onClick={() => { sfx.init(); sfx.ui('start'); onPick(o.id); }}
              className={`cut panel group px-8 py-12 transition duration-200 anim-up ${hot === o.id ? 'border-sand bg-sand/10' : 'hover:border-white/40'}`}
              style={{ fontFamily: o.font, letterSpacing: 0, animationDelay: `${150 + i * 90}ms`, borderColor: hot === o.id ? '#e8a33d' : undefined }}
            >
              <div className={`text-6xl font-bold leading-tight transition ${hot === o.id ? 'text-stone-50' : 'text-stone-400'}`}>{o.big}</div>
              <div className={`mt-3 text-lg ${hot === o.id ? 'text-sand-2' : 'text-stone-500'}`}>{o.small}</div>
            </button>
          ))}
        </div>
        <div className="font-mono text-[11px] text-stone-500 anim-in">Settings → Language · الإعدادات ← اللغة</div>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Main menu ───────────────────────── */

export type Screen = 'title' | 'menu' | 'campaign' | 'briefing' | 'game' | 'debrief' | 'timeline' | 'dossier' | 'arsenal' | 'settings';

export function MainMenu({ save, go }: { save: Save; go: (s: Screen) => void }) {
  const ar = getLang() === 'ar';
  const items: { id: Screen; label: string; hint: string }[] = [
    { id: 'campaign', label: tr('Campaign'), hint: ar ? `${missions().length} مهمات · مشاة ودروع وطيران ودفاع جوي` : `${missions().length} missions · infantry, armour, air, air defence` },
    { id: 'timeline', label: tr('Timeline'), hint: ar ? `${timeline().length} حدثاً · 1980 إلى 2026` : `${timeline().length} events · 1980 to 2026` },
    { id: 'dossier', label: tr('Dossiers'), hint: ar ? `${figures().length} شخصية من رؤساء وقادة ورجال دين ومسلحين` : `${figures().length} presidents, commanders, clerics and militants` },
    { id: 'arsenal', label: tr('Arsenal'), hint: ar ? `${arsenal().length} طائرات وآليات بعرض ثلاثي الأبعاد` : `${arsenal().length} aircraft and vehicles to inspect in 3D` },
    { id: 'settings', label: tr('Settings'), hint: tr('Controls, audio, graphics, difficulty') },
  ];
  const [sel, setSel] = useState(0);
  const [fact, setFact] = useState(() => Math.floor(Math.random() * timeline().length));
  useEffect(() => {
    const id = setInterval(() => setFact((f) => (f + 1 + Math.floor(Math.random() * 5)) % timeline().length), 9000);
    return () => clearInterval(id);
  }, []);
  useKey((e) => {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      setSel((s) => (s + 1) % items.length);
      sfx.ui('hover');
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      setSel((s) => (s + items.length - 1) % items.length);
      sfx.ui('hover');
    } else if (e.code === 'Enter' || e.code === 'Space') {
      sfx.ui('click');
      go(items[sel].id);
    }
  }, [sel]);
  const done = Object.keys(save.done).length;
  const score = Object.values(save.done).reduce((a, b) => a + b.score, 0);
  const stars = Object.values(save.done).reduce((a, b) => a + b.stars, 0);
  const ev = timeline()[fact];
  return (
    <Backdrop dim={0.6}>
      <div className="flex h-full flex-col justify-between px-6 py-8 md:px-14 md:py-11">
        <div className="flex items-start justify-between">
          <div className="anim-r">
            <div className="font-display text-5xl font-extrabold uppercase leading-none tracking-wide text-stone-100 md:text-6xl">{tr('Graveyard of Invaders')}</div>
            <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.5em] text-sand">{tr('War Chronicles · 1980 — 2026')}</div>
          </div>
          <div className="anim-l text-right font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">
            <div>
              {tr('Campaign')} <span className="text-stone-100">{done}/{missions().length}</span>
            </div>
            <div className="mt-1 flex items-center justify-end gap-2">
              <Stars n={Math.min(3, Math.round(stars / missions().length))} size={12} />
              <span className="text-stone-100">{stars}/{missions().length * 3}</span>
            </div>
            <div className="mt-1">
              {tr('Score')} <span className="text-stone-100">{score.toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="grid items-end gap-8 lg:grid-cols-[1fr_400px]">
          <nav className="flex flex-col gap-1" aria-label="Main menu">
            {items.map((it, i) => {
              const on = i === sel;
              return (
                <button
                  key={it.id}
                  onMouseEnter={() => {
                    if (sel !== i) sfx.ui('hover');
                    setSel(i);
                  }}
                  onClick={() => {
                    sfx.ui('click');
                    go(it.id);
                  }}
                  className="group flex items-baseline gap-5 py-1 text-left anim-r"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <span className={`font-mono text-xs transition ${on ? 'text-sand' : 'text-stone-600'}`}>0{i + 1}</span>
                  <span className={`menu-item font-display font-bold uppercase leading-none tracking-wide transition-all duration-200 ${on ? 'translate-x-3 rtl:-translate-x-3 text-stone-50' : 'text-stone-500'}`}>{it.label}</span>
                  <span className={`hidden font-mono text-[11px] uppercase tracking-[0.2em] transition-all duration-300 md:block ${on ? 'translate-x-3 rtl:-translate-x-3 text-sand-2 opacity-100' : 'opacity-0'}`}>— {it.hint}</span>
                </button>
              );
            })}
          </nav>

          <aside key={fact} className="panel cut hidden p-5 anim-up lg:block">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.35em]">
              <span className="text-sand">{tr('From the timeline')}</span>
              <span className="text-stone-500">{ev.date}</span>
            </div>
            <div className="mt-2 font-display text-2xl font-semibold uppercase leading-tight tracking-wide text-stone-100">{ev.title}</div>
            <p className="mt-2 text-[13px] leading-relaxed text-stone-300">{ev.text}</p>
          </aside>
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">
          <div className="flex gap-5">
            <span><b className="text-stone-300">↑ ↓</b> {tr('Navigate')}</span>
            <span><b className="text-stone-300">Enter</b> {tr('Select')}</span>
            <span><b className="text-stone-300">Esc</b> {tr('Back')}</span>
          </div>
          <div className="hidden sm:block">{tr('Mouse + keyboard recommended')}</div>
        </div>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Campaign ───────────────────────── */

function DiffPicker({ value, onChange }: { value: number; onChange: (d: 0 | 1 | 2) => void }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Difficulty">
      {DIFFS.map((d, i) => (
        <button
          key={d}
          role="radio"
          aria-checked={value === i}
          onMouseEnter={() => sfx.ui('hover')}
          onClick={() => {
            sfx.ui('click');
            onChange(i as 0 | 1 | 2);
          }}
          className={`cut-sm px-3 py-2 font-mono text-[11px] tracking-[0.25em] transition ${value === i ? 'bg-stone-100 text-ink' : 'bg-white/5 text-stone-400 hover:text-stone-100'}`}
        >
          {tr(d)}
        </button>
      ))}
    </div>
  );
}

export function Campaign({ save, index, setIndex, onBack, onOpen, onDiff }: { save: Save; index: number; setIndex: (i: number) => void; onBack: () => void; onOpen: () => void; onDiff: (d: 0 | 1 | 2) => void }) {
  const m = missions()[index];
  useKey((e) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      setIndex(Math.min(missions().length - 1, index + 1));
      sfx.ui('hover');
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      setIndex(Math.max(0, index - 1));
      sfx.ui('hover');
    } else if (e.code === 'Enter') {
      sfx.ui('click');
      onOpen();
    }
  }, [index]);
  return (
    <Backdrop image={m.image} dim={0.7}>
      <div className="flex h-full flex-col">
        <TopBar title={tr('Campaign')} kicker={tr('Select a mission · any order')} onBack={onBack} right={<DiffPicker value={save.settings.difficulty} onChange={onDiff} />} />

        <div className="flex min-h-0 flex-1 flex-col justify-end gap-5 px-6 pb-6 md:px-12 md:pb-9">
          <div key={m.id} className="max-w-3xl anim-up">
            <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.35em]" style={{ color: m.accent }}>
              <span>{tr('Mission')} {String(m.num).padStart(2, '0')}</span>
              <span className="h-px w-8" style={{ background: m.accent }} />
              <span>{m.modeLabel}</span>
            </div>
            <h2 className="mt-1 mission-title font-display font-extrabold uppercase leading-[0.9] tracking-wide text-stone-50">{m.title}</h2>
            <div className="mt-2 font-display text-2xl font-medium uppercase tracking-[0.12em] text-stone-300">{m.operation}</div>
            <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-400">
              <span><b className="text-stone-200">{m.date}</b></span>
              <span>{m.location}</span>
              <span>{tr('You')}: <b className="text-stone-200">{m.role}</b></span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Btn primary accent={m.accent} onClick={onOpen}>
                {tr('Open briefing →')}
              </Btn>
              {save.done[m.id] && (
                <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.25em] text-stone-300">
                  <Stars n={save.done[m.id].stars} />
                  {tr('Best')} {save.done[m.id].score.toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* mission rail */}
          <div className="relative" dir="ltr">
            <div className="absolute left-0 right-0 top-[-10px] flex items-center justify-between font-mono text-[10px] tracking-[0.3em] text-stone-500">
              <span>1980</span>
              <div className="mx-3 h-px flex-1 bg-gradient-to-r from-white/30 via-white/10 to-white/30" />
              <span>2026</span>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2 pt-4">
              {missions().map((mm, i) => {
                const on = i === index;
                const d = save.done[mm.id];
                return (
                  <button
                    key={mm.id}
                    onMouseEnter={() => sfx.ui('hover')}
                    onClick={() => {
                      sfx.ui('click');
                      if (on) onOpen();
                      else setIndex(i);
                    }}
                    aria-pressed={on}
                    className={`cut group relative h-36 min-w-[168px] flex-1 overflow-hidden text-left transition-all duration-300 anim-up ${on ? 'ring-0' : 'opacity-70 hover:opacity-100'}`}
                    style={{ animationDelay: `${i * 60}ms`, outline: on ? `2px solid ${mm.accent}` : '1px solid rgba(255,255,255,0.12)', outlineOffset: -2 }}
                  >
                    <div className={`absolute inset-0 bg-cover bg-center transition-transform duration-700 ${on ? 'scale-110' : 'scale-100 grayscale-[55%] group-hover:scale-105'}`} style={{ backgroundImage: `url(${mm.image})` }} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/10" />
                    <div className="absolute left-3 top-2 flex items-center gap-2 font-mono text-[10px] tracking-[0.25em] text-white/90">
                      <span className="text-base leading-none" style={{ color: mm.accent }}>{MODE_ICON[mm.mode]}</span>
                      {mm.year}
                    </div>
                    {d && (
                      <div className="absolute right-3 top-2">
                        <Stars n={d.stars} size={11} />
                      </div>
                    )}
                    <div className="absolute bottom-2 left-3 right-3">
                      <div className="font-mono text-[9px] tracking-[0.3em] text-white/60">0{mm.num}</div>
                      <div dir="auto" className="font-display text-2xl font-bold uppercase leading-none tracking-wide text-white">{mm.title}</div>
                    </div>
                    {on && <div className="absolute bottom-0 left-0 h-1 w-full" style={{ background: mm.accent }} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Briefing ───────────────────────── */

export function Briefing({ m, settings, onBack, onDeploy, onDiff, onFigure }: { m: MissionDef; settings: Settings; onBack: () => void; onDeploy: () => void; onDiff: (d: 0 | 1 | 2) => void; onFigure: (id: string) => void }) {
  useKey((e) => {
    if (e.code === 'Enter') onDeploy();
  }, [onDeploy]);
  const figs = useMemo(() => m.figures.map((id) => figures().find((f) => f.id === id)!).filter(Boolean), [m]);
  return (
    <Backdrop image={m.image} dim={0.78}>
      <div className="flex h-full flex-col">
        <TopBar title={m.title} kicker={`${tr('Mission')} ${String(m.num).padStart(2, '0')} · ${tr('Briefing')}`} onBack={onBack} right={<DiffPicker value={settings.difficulty} onChange={onDiff} />} />
        <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-6 md:px-12 lg:grid-cols-[1.05fr_1fr]">
          <section className="anim-r">
            <div className="font-display text-2xl font-medium uppercase tracking-[0.14em]" style={{ color: m.accent }}>
              {m.operation}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-white/10 py-4 font-mono text-[11px] uppercase tracking-[0.18em]">
              {[
                [tr('Date'), m.date],
                [tr('Location'), m.location],
                [tr('Your role'), m.role],
                [tr('Unit'), m.unit],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-stone-500">{k}</dt>
                  <dd className="mt-0.5 text-stone-100 normal-case tracking-normal text-[13px] font-body">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 space-y-3 text-[15px] leading-relaxed text-stone-200">
              {m.brief.map((p, i) => (
                <p key={i} className={i === 0 ? 'first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-5xl first-letter:font-bold first-letter:leading-[0.85]' : ''}>
                  {p}
                </p>
              ))}
            </div>
            <div className="mt-6">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.35em] text-stone-500">{tr('Who was involved · open dossier')}</div>
              <div className="flex flex-wrap gap-2">
                {figs.map((f) => (
                  <button key={f.id} onMouseEnter={() => sfx.ui('hover')} onClick={() => { sfx.ui('click'); onFigure(f.id); }} className="cut-sm border border-white/12 bg-white/5 px-3 py-1.5 text-left transition hover:border-sand/70 hover:bg-white/10">
                    <div className="font-display text-base font-semibold uppercase leading-none tracking-wide text-stone-100">{f.name}</div>
                    <div className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.15em] text-stone-400">{f.role}</div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-4 anim-l">
            <div className="panel cut p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.35em] text-stone-500">{tr('Objectives')}</div>
              <ul className="mt-3 space-y-2.5">
                {m.objectives.map((o, i) => (
                  <li key={i} className="flex gap-3 text-[15px] text-stone-100">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rotate-45" style={{ background: m.accent }} />
                    {o}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-4 sm:grid-cols-[0.8fr_1.2fr]">
              <div className="panel cut p-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.35em] text-stone-500">{tr('Loadout')}</div>
                <ul className="mt-3 space-y-1.5 text-sm text-stone-200">
                  {m.loadout.map((l) => (
                    <li key={l} className="border-b border-white/5 pb-1.5">{l}</li>
                  ))}
                </ul>
              </div>
              <div className="panel cut p-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.35em] text-stone-500">{tr('Controls')}</div>
                <div className="mt-3 space-y-1.5">
                  {m.controls.map(([k, v]) => (
                    <div key={k + v} className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-stone-300">{v}</span>
                      <span className="shrink-0 rounded-sm border border-white/20 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-stone-100">{k}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-black/40 px-6 py-4 backdrop-blur md:px-12">
          <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">
            {tr('Difficulty')} <b className="text-stone-200">{tr(DIFFS[settings.difficulty])}</b> · {tr('Click the game view to capture the mouse · Esc to pause')}
          </div>
          <div className="flex items-center gap-3">
            <Btn onClick={onBack}>{tr('Back')}</Btn>
            <button
              onMouseEnter={() => sfx.ui('hover')}
              onClick={() => {
                sfx.ui('start');
                onDeploy();
              }}
              className="cut-sm px-10 py-3 font-display text-xl font-bold uppercase tracking-[0.25em] text-ink transition hover:brightness-110"
              style={{ background: m.accent, animation: 'pulseRing 1.6s infinite' }}
            >
              {tr('Deploy')}
            </button>
          </div>
        </footer>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Debrief ───────────────────────── */

const TIPS: Record<string, string> = {
  infantry: 'Health does not come back on its own: press H to use a stim, and refill stims at crates. Sprint and press C to slide between cover. Out of ammo? Pick up a fallen weapon with E.',
  flight: 'Stay below 500 ft to avoid SAM launches, or climb high above them with SPACE. When the warning sounds, dump flares (X) and brake-turn with S. Keep the ring on a target until SHOOT appears, then press F.',
  tank: 'Keep moving — a tank at speed is far harder to hit. Use smoke (Q) when several guns have your range, and let the green ring finish before you fire again.',
  aa: 'Aim at the green LEAD circle, not the target box. Fire in bursts so the barrel never overheats, and save interceptors (F) for drones about to dive.',
};

export function Debrief({ m, r, stars, hasNext, onNext, onRetry, onCampaign }: { m: MissionDef; r: GameResult; stars: number; hasNext: boolean; onNext: () => void; onRetry: () => void; onCampaign: () => void }) {
  const acc = r.shots > 0 ? Math.min(100, Math.round((r.hits / r.shots) * 100)) : 0;
  const stats: [string, string][] = [
    [tr('Score'), r.score.toLocaleString()],
    [tr(m.mode === 'aa' ? 'Intercepts' : m.mode === 'infantry' ? 'Hostiles down' : 'Targets destroyed'), String(r.kills)],
    [tr('Accuracy'), `${acc}%`],
    [tr(m.mode === 'infantry' ? 'Headshots' : m.mode === 'aa' ? 'Base integrity' : 'Condition'), m.mode === 'infantry' ? String(r.headshots) : `${Math.round(r.hp * 100)}%`],
    [tr('Time'), `${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}`],
  ];
  return (
    <Backdrop image={m.image} dim={0.8}>
      <div className="flex h-full flex-col justify-center gap-6 overflow-y-auto px-6 py-8 md:px-14">
        <div className="anim-r">
          <div className="font-mono text-[11px] uppercase tracking-[0.4em]" style={{ color: r.win ? m.accent : '#ff7b7b' }}>
            {tr('Mission')} {String(m.num).padStart(2, '0')} · {m.title} · {tr('Debrief')}
          </div>
          <h1 className={`font-display text-7xl font-extrabold uppercase leading-[0.9] tracking-wide md:text-9xl ${r.win ? 'text-stone-50' : 'text-red-200'}`} style={{ animation: 'titleIn 0.9s cubic-bezier(0.2,0.7,0.2,1) both' }}>
            {tr(r.win ? 'Mission complete' : 'Mission failed')}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-5">
            <p className="font-display text-2xl uppercase tracking-[0.12em] text-stone-300">{tr(r.reason)}</p>
            {r.win && <Stars n={stars} size={26} />}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
          <div className="grid grid-cols-2 gap-px overflow-hidden bg-white/10 anim-up cut sm:grid-cols-5 lg:grid-cols-3">
            {stats.map(([k, v], i) => (
              <div key={k} className="bg-[#0b0e0f]/90 p-4 anim-up" style={{ animationDelay: `${200 + i * 90}ms` }}>
                <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">{k}</div>
                <div className="mt-1 font-display text-4xl font-bold tabular-nums text-stone-50">{v}</div>
              </div>
            ))}
          </div>
          <div className="panel cut p-5 anim-up" style={{ animationDelay: '350ms' }}>
            <div className="font-mono text-[10px] uppercase tracking-[0.35em]" style={{ color: m.accent }}>
              {tr(r.win ? 'What happened next' : 'Field notes')}
            </div>
            <p className="mt-2 text-[15px] leading-relaxed text-stone-200">{r.win ? m.aftermath : tr(TIPS[m.mode])}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 anim-up" style={{ animationDelay: '500ms' }}>
          {r.win && hasNext && (
            <Btn primary accent={m.accent} onClick={onNext}>
              {tr('Next mission →')}
            </Btn>
          )}
          <Btn primary={!r.win} accent={m.accent} onClick={onRetry}>
            {tr(r.win ? 'Replay' : 'Try again')}
          </Btn>
          <Btn onClick={onCampaign}>{tr('Campaign')}</Btn>
        </div>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Settings ───────────────────────── */

function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-3 border-b border-white/8 py-5 md:grid-cols-[280px_1fr]">
      <div>
        <div className="font-display text-2xl font-semibold uppercase tracking-wide text-stone-100">{label}</div>
        <div className="text-[13px] text-stone-400">{hint}</div>
      </div>
      <div>{children}</div>
    </div>
  );
}

export function SettingsScreen({ save, onChange, onBack, onReset, onLang }: { save: Save; onChange: (s: Settings) => void; onBack: () => void; onReset: () => void; onLang: (l: Lang) => void }) {
  const s = save.settings;
  const [confirm, setConfirm] = useState(false);
  return (
    <Backdrop dim={0.8}>
      <div className="flex h-full flex-col">
        <TopBar title={tr('Settings')} kicker={tr('Options')} onBack={onBack} />
        <div className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-6 py-6 anim-up md:px-12">
          <Row label={tr('Language')} hint={tr('Switches every menu, briefing and radio line.')}>
            <div className="flex gap-1">
              {(['en', 'ar'] as const).map((l) => (
                <button key={l} onClick={() => { sfx.ui('click'); onLang(l); }} className={`cut-sm px-6 py-2 font-display text-lg font-semibold transition ${getLang() === l ? 'bg-stone-100 text-ink' : 'bg-white/5 text-stone-400 hover:text-stone-100'}`}>
                  {l === 'en' ? 'English' : 'العربية'}
                </button>
              ))}
            </div>
          </Row>
          <Row label={tr('Mouse sensitivity')} hint={tr('Applies to every mission. Also adjustable from the pause menu.')}>
            <div className="flex items-center gap-4">
              <input type="range" min={0.3} max={2.5} step={0.1} value={s.sens} className="w-full" onChange={(e) => onChange({ ...s, sens: Number(e.target.value) })} />
              <span className="w-10 text-right font-mono text-sm text-stone-100">{s.sens.toFixed(1)}</span>
            </div>
          </Row>
          <Row label={tr('Master volume')} hint={tr('All sound is synthesised live in your browser.')}>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.volume}
                className="w-full"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  sfx.setVolume(v);
                  onChange({ ...s, volume: v });
                }}
              />
              <span className="w-10 text-right font-mono text-sm text-stone-100">{Math.round(s.volume * 100)}</span>
            </div>
          </Row>
          <Row label={tr('Graphics')} hint={tr('High adds reflections, normal maps, soft shadows and bloom. Ultra adds ambient occlusion and 4K shadows for strong GPUs. Choose Low on integrated graphics.')}>
            <div className="flex gap-1">
              {(['low', 'high', 'ultra'] as const).map((q) => (
                <button key={q} onClick={() => { sfx.ui('click'); onChange({ ...s, quality: q }); }} className={`cut-sm px-5 py-2 font-mono text-[11px] uppercase tracking-[0.25em] transition ${s.quality === q ? 'bg-stone-100 text-ink' : 'bg-white/5 text-stone-400 hover:text-stone-100'}`}>
                  {tr(q)}
                </button>
              ))}
            </div>
          </Row>
          <Row label={tr('Difficulty')} hint={tr('Changes enemy accuracy, damage and numbers.')}>
            <DiffPicker value={s.difficulty} onChange={(d) => onChange({ ...s, difficulty: d })} />
          </Row>
          <Row label={tr('Model credits')} hint={tr('3D models used under CC BY 4.0. Each was modified for this game.')}>
            <ul className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2" dir="ltr">
              {CREDITS.map((c) => (
                <li key={c.url} className="truncate">
                  <a href={c.url} target="_blank" rel="noreferrer" className="text-stone-200 underline decoration-white/20 underline-offset-2 hover:text-sand-2">{c.title}</a>
                  <span className="text-stone-500"> — {c.author}</span>
                </li>
              ))}
              <li>
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="text-stone-400 underline decoration-white/20 underline-offset-2">CC BY 4.0</a>
              </li>
            </ul>
          </Row>
          <Row label={tr('Progress')} hint={tr('Clears stars and best scores stored in this browser.')}>
            {confirm ? (
              <div className="flex items-center gap-3">
                <Btn small onClick={() => { onReset(); setConfirm(false); }}>
                  {tr('Yes, erase')}
                </Btn>
                <Btn small onClick={() => setConfirm(false)}>
                  {tr('Cancel')}
                </Btn>
              </div>
            ) : (
              <Btn small onClick={() => setConfirm(true)}>
                {tr('Reset campaign progress')}
              </Btn>
            )}
          </Row>
        </div>
      </div>
    </Backdrop>
  );
}
