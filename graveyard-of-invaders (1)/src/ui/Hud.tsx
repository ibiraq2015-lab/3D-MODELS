import type { Hud as HudState, Marker } from '../game/core';
import type { MissionDef } from '../data/content';
import { tr } from '../i18n';

const amber = '#f2b451';

function Compass({ heading }: { heading: number }) {
  const marks: { d: number; label: string; major: boolean }[] = [];
  const names: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const start = Math.floor((heading - 70) / 15) * 15;
  for (let d = start; d <= heading + 70; d += 15) {
    const n = ((d % 360) + 360) % 360;
    marks.push({ d, label: names[n] ?? String(n), major: n % 45 === 0 });
  }
  return (
    <div className="absolute left-1/2 top-4 h-9 w-[380px] max-w-[60vw] -translate-x-1/2 overflow-hidden hud-shadow" style={{ maskImage: 'linear-gradient(90deg, transparent, #000 20%, #000 80%, transparent)' }}>
      {marks.map((m) => (
        <div key={m.d} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `calc(50% + ${(m.d - heading) * 3.1}px)` }}>
          <div className={`w-px ${m.major ? 'h-2.5 bg-white' : 'h-1.5 bg-white/60'}`} />
          <div className={`font-mono ${m.major ? 'text-[13px] font-semibold text-white' : 'text-[10px] text-white/70'}`}>{tr(m.label)}</div>
        </div>
      ))}
      <div className="absolute left-1/2 top-0 h-3 w-0.5 -translate-x-1/2" style={{ background: amber }} />
    </div>
  );
}

function MarkerEl({ m, lock }: { m: Marker; lock: number }) {
  const style = { left: `${m.x * 100}%`, top: `${m.y * 100}%` };
  const dist = m.dist >= 1000 ? `${(m.dist / 1000).toFixed(1)} ${tr('km')}` : `${Math.round(m.dist)} ${tr('m')}`;
  if (m.kind === 'friend') {
    if (m.edge) return null;
    return (
      <div className="absolute -translate-x-1/2 -translate-y-full" style={style}>
        <div className="h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-sky-400 opacity-80" />
      </div>
    );
  }
  if (m.kind === 'lead') {
    if (m.edge) return null;
    return (
      <div className="absolute -translate-x-1/2 -translate-y-1/2" style={style}>
        <div className="relative h-9 w-9 rounded-full border-2 border-lime-300 shadow-[0_0_10px_rgba(190,242,100,0.8)]">
          <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-300" />
        </div>
        <div className="absolute left-1/2 top-full mt-0.5 -translate-x-1/2 font-mono text-[9px] font-semibold tracking-widest text-lime-300 hud-shadow">{tr('LEAD')}</div>
      </div>
    );
  }
  if (m.kind === 'obj') {
    return (
      <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center hud-shadow" style={style}>
        <div className="h-3.5 w-3.5 rotate-45 border-2" style={{ borderColor: amber, background: m.edge ? amber : 'rgba(242,180,81,0.25)' }} />
        <div className="mt-1.5 whitespace-nowrap font-display text-[13px] font-semibold tracking-[0.2em]" style={{ color: amber }}>
          {tr(m.label)}
        </div>
        <div className="font-mono text-[10px] text-white/80">{dist}</div>
      </div>
    );
  }
  if (m.kind === 'enemy') {
    return (
      <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center hud-shadow" style={style}>
        <div className="h-0 w-0 border-x-[7px] border-t-[11px] border-x-transparent border-t-red-500" />
        {m.label && <div className="mt-0.5 whitespace-nowrap font-mono text-[10px] font-semibold text-red-400">{tr(m.label)} · {dist}</div>}
      </div>
    );
  }
  const locked = m.kind === 'lock';
  const col = m.kind === 'threat' ? '#ff5d5d' : locked ? (lock >= 1 ? '#ff4040' : '#ffd34d') : '#ffb070';
  const size = locked ? 46 - lock * 14 : 26;
  if (m.edge) {
    return (
      <div className="absolute -translate-x-1/2 -translate-y-1/2 hud-shadow" style={style}>
        <div className="h-2.5 w-2.5 rotate-45" style={{ background: col }} />
      </div>
    );
  }
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2 hud-shadow" style={style}>
      <div className="relative" style={{ width: size, height: size }}>
        {[
          'left-0 top-0 border-l-2 border-t-2',
          'right-0 top-0 border-r-2 border-t-2',
          'left-0 bottom-0 border-l-2 border-b-2',
          'right-0 bottom-0 border-r-2 border-b-2',
        ].map((c) => (
          <div key={c} className={`absolute h-2 w-2 ${c}`} style={{ borderColor: col }} />
        ))}
        {locked && lock >= 1 && <div className="absolute inset-1.5 rotate-45 border-2 border-red-500" style={{ animation: 'blink 0.3s infinite' }} />}
      </div>
      <div className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-center font-mono text-[10px] leading-tight" style={{ color: col }}>
        {(locked || m.kind === 'threat' || m.dist < 4200) && (
          <>
            {locked ? <b>{tr(lock >= 1 ? 'SHOOT' : 'LOCKING')} · </b> : null}
            {tr(m.label)}
            <div className="text-white/75">{dist}</div>
          </>
        )}
      </div>
    </div>
  );
}

function Radar({ h, label }: { h: HudState; label: string }) {
  const R = 62;
  const colors = ['#5cc4ff', '#ff4b4b', '#f2b451', '#ffa24b'];
  return (
    <div className="relative" style={{ width: R * 2, height: R * 2 }}>
      <div className="absolute inset-0 rounded-full border border-white/25 bg-black/45 backdrop-blur-sm" />
      <div className="absolute inset-[25%] rounded-full border border-white/10" />
      <div className="absolute left-1/2 top-0 h-full w-px bg-white/10" />
      <div className="absolute left-0 top-1/2 h-px w-full bg-white/10" />
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div className="absolute left-1/2 top-1/2 h-1/2 w-1/2 origin-top-left" style={{ background: 'conic-gradient(from 0deg, rgba(242,180,81,0.28), transparent 60deg)', animation: 'sweep 3.2s linear infinite' }} />
      </div>
      {h.blips.map((b, i) => {
        const d = Math.hypot(b.x, b.y);
        const k = d > h.radarRange ? h.radarRange / d : 1;
        const x = R + ((b.x * k) / h.radarRange) * (R - 5);
        const y = R - ((b.y * k) / h.radarRange) * (R - 5);
        return <div key={i} className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: x, top: y, background: colors[b.k] ?? '#fff', opacity: k < 1 ? 0.5 : 1, boxShadow: `0 0 5px ${colors[b.k]}` }} />;
      })}
      <div className="absolute left-1/2 top-1/2 h-0 w-0 -translate-x-1/2 -translate-y-[70%] border-x-[4px] border-b-[8px] border-x-transparent border-b-white" />
      <div className="absolute -bottom-4 left-0 right-0 text-center font-mono text-[9px] tracking-widest text-white/60">{label}</div>
    </div>
  );
}

function Bar({ v, color, w = 180, danger }: { v: number; color: string; w?: number; danger?: boolean }) {
  return (
    <div className="relative h-2 skew-x-[-18deg] overflow-hidden bg-black/55 ring-1 ring-white/20" style={{ width: w }}>
      <div className="h-full transition-[width] duration-100" style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: danger ? '#ff4b4b' : color }} />
      <div className="absolute inset-0" style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 9px, rgba(0,0,0,0.55) 9px 10px)' }} />
    </div>
  );
}

export function Hud({ h, mission }: { h: HudState; mission: MissionDef }) {
  const t = h.time;
  const mode = mission.mode;
  const hpFrac = h.hp / h.hpMax;
  const low = hpFrac < 0.35;
  const hitAge = t - h.hitT;
  const acc = mission.accent;
  const sub = h.subtitle;
  const ban = h.banner;

  return (
    <div dir="ltr" className="pointer-events-none absolute inset-0 select-none overflow-hidden font-body text-white">
      {/* vignette + damage */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 35%, rgba(190,10,10,0.75) 100%)', opacity: Math.min(1, h.flash + (low ? 0.25 + Math.sin(t * 5) * 0.12 : 0)) }} />
      {h.vision && mode === 'infantry' && (
        <>
          <div className="absolute inset-0 scan opacity-70" />
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.92) 68%)' }} />
          <div className="absolute right-6 top-20 font-mono text-[10px] tracking-[0.3em] text-lime-300/80">AN/PVS-14 · GAIN AUTO</div>
        </>
      )}
      {h.vision && mode === 'tank' && (
        <>
          <div className="absolute inset-0 scan opacity-60" />
          <div className="absolute right-6 top-20 font-mono text-[10px] tracking-[0.3em] text-white/80">TIS · WHITE HOT</div>
        </>
      )}

      {/* scope */}
      {h.scope && (
        <div className="absolute inset-0">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 0, transparent 37vh, rgba(0,0,0,0.97) 38.5vh)' }} />
          <div className="absolute left-1/2 top-1/2 h-[74vh] w-px -translate-x-1/2 -translate-y-1/2 bg-black/70" />
          <div className="absolute left-1/2 top-1/2 h-px w-[74vh] -translate-x-1/2 -translate-y-1/2 bg-black/70" />
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="absolute left-1/2 h-px -translate-x-1/2 bg-black/70" style={{ top: `calc(50% + ${i * 4}vh)`, width: `${9 - i * 1.6}vh` }} />
          ))}
          <div className="absolute left-1/2 top-[calc(50%+31vh)] -translate-x-1/2 font-mono text-[11px] tracking-widest text-black/80">{mode === 'tank' ? 'GPS ×10 · HEAT' : '4×24'}</div>
        </div>
      )}

      {/* markers */}
      {h.markers.map((m, i) => (
        <MarkerEl key={i} m={m} lock={h.lock} />
      ))}

      {/* crosshairs */}
      {mode === 'infantry' && !h.dead && (
        <div className="absolute left-1/2 top-1/2" style={{ opacity: 1 - Math.min(1, h.ads * 1.6) }}>
          {[0, 90, 180, 270].map((r) => (
            <div key={r} className="absolute h-[2px] w-2.5 bg-white shadow-[0_0_2px_#000]" style={{ transform: `translate(-50%,-50%) rotate(${r}deg) translateX(${6 + h.spread}px)` }} />
          ))}
          <div className="absolute h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_2px_#000]" />
        </div>
      )}
      {mode === 'tank' && !h.dead && (
        <>
          {!h.scope && <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_3px_#000]" />}
          <div className="absolute -translate-x-1/2 -translate-y-1/2 hud-glow" style={{ left: `${h.gunX * 100}%`, top: `${h.gunY * 100}%` }}>
            <svg width="54" height="54" viewBox="0 0 54 54">
              <circle cx="27" cy="27" r="17" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
              <circle cx="27" cy="27" r="17" fill="none" stroke={h.reload > 0 ? '#ffb451' : '#7dff8a'} strokeWidth="2.5" strokeDasharray={`${(h.reload > 0 ? h.reload : 1) * 106.8} 106.8`} transform="rotate(-90 27 27)" />
              <path d="M27 2v9M27 43v9M2 27h9M43 27h9" stroke="#fff" strokeWidth="2" />
            </svg>
          </div>
        </>
      )}
      {mode === 'flight' && !h.dead && (
        <>
          <div className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/80 shadow-[0_0_6px_rgba(0,0,0,0.8)]" />
          <div className="absolute -translate-x-1/2 -translate-y-1/2 hud-glow" style={{ left: `${h.noseX * 100}%`, top: `${h.noseY * 100}%` }}>
            <svg width="120" height="56" viewBox="0 0 150 70" fill="none" stroke="#7dffa0" strokeWidth="2.4">
              <path d="M40 35h22l6 8 7-16 7 16 6-8h22" />
              <circle cx="75" cy="35" r="2.5" fill="#7dffa0" />
            </svg>
          </div>
        </>
      )}
      {mode === 'aa' && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hud-glow">
          <svg width="150" height="150" viewBox="0 0 150 150" fill="none" stroke={h.overheated ? '#ff5d5d' : '#ffb070'} strokeWidth="1.6">
            <circle cx="75" cy="75" r="46" opacity="0.6" />
            <circle cx="75" cy="75" r="2" fill="currentColor" />
            <path d="M75 12v24M75 114v24M12 75h24M114 75h24" />
            <path d="M75 52v10M75 88v10M52 75h10M88 75h10" opacity="0.8" />
          </svg>
          <div className="absolute left-1/2 top-full mt-1 flex -translate-x-1/2 flex-col items-center gap-1">
            <div className="font-mono text-[10px] tracking-[0.25em]" style={{ color: h.overheated ? '#ff5d5d' : '#ffd9a8' }}>
              {tr('BARREL TEMP')}
            </div>
            <Bar v={h.heat} color="#ffb070" w={150} danger={h.heat > 0.75 || h.overheated} />
          </div>
        </div>
      )}

      {/* hit marker */}
      {hitAge < 0.2 && (
        <div className="absolute left-1/2 top-1/2" style={{ opacity: 1 - hitAge / 0.2 }}>
          {[45, 135, 225, 315].map((r) => (
            <div key={r} className="absolute h-[2.5px] w-3" style={{ background: h.hitKind === 2 ? '#ff4040' : '#fff', boxShadow: '0 0 3px #000', transform: `translate(-50%,-50%) rotate(${r}deg) translateX(${11 + hitAge * 30}px)` }} />
          ))}
        </div>
      )}

      {/* damage direction */}
      {h.dmg.map((d, i) => (
        <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `rotate(${d.ang}rad)`, opacity: Math.max(0, 1 - (t - d.t) / 1.2) }}>
          <div className="absolute -left-12 h-5 w-24 rounded-[50%]" style={{ top: 'calc(-1 * min(26vh, 220px))', background: 'radial-gradient(ellipse at 50% 100%, rgba(255,40,40,0.95), transparent 70%)' }} />
        </div>
      ))}

      <Compass heading={h.heading} />

      {/* objective */}
      <div className="absolute left-5 top-5 max-w-[320px] hud-shadow md:left-8 md:top-7">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rotate-45" style={{ background: acc }} />
          <div className="font-mono text-[10px] tracking-[0.35em] text-white/70">{tr('OBJECTIVE')} {h.wave && `· ${tr(h.wave)}`}</div>
        </div>
        <div className="mt-1 font-display text-2xl font-semibold uppercase leading-tight tracking-wide">{tr(h.objective)}</div>
        {h.objDetail && <div className="mt-0.5 text-[13px] text-white/80">{tr(h.objDetail)}</div>}
        {h.progress > 0 && (
          <div className="mt-2">
            <Bar v={h.progress} color={acc} w={220} />
          </div>
        )}
      </div>

      {/* feed */}
      <div className="absolute right-5 top-[88px] flex flex-col items-end gap-1 md:right-8">
        {h.feed.map((f) => (
          <div key={f.id} className="cut-sm px-3 py-1 font-mono text-[11px] tracking-wide anim-l" style={{ background: f.kind === 'bad' ? 'rgba(170,20,20,0.75)' : 'rgba(0,0,0,0.55)', color: f.kind === 'head' ? '#ffd34d' : f.kind === 'info' ? '#9fd8ff' : '#fff', opacity: Math.min(1, (f.t + 5 - t) / 1) }}>
            {tr(f.text)}
          </div>
        ))}
      </div>
      <div className="absolute right-5 top-5 text-right hud-shadow md:right-8 md:top-7">
        <div className="font-mono text-[10px] tracking-[0.35em] text-white/60">{tr('SCORE')}</div>
        <div className="font-display text-3xl font-semibold leading-none tabular-nums">{Math.round(h.score).toLocaleString()}</div>
      </div>

      {/* flight tapes */}
      {mode === 'flight' && (
        <>
          <div className="absolute left-[calc(50%-270px)] top-1/2 -translate-y-1/2 text-right font-mono text-lime-300 hud-shadow max-md:left-6">
            <div className="text-[10px] tracking-[0.3em] opacity-70">{tr('SPD KT')}</div>
            <div className="border border-lime-300/60 bg-black/40 px-2 py-0.5 text-2xl font-semibold tabular-nums">{Math.round(h.speed)}</div>
            <div className="mt-2 text-[10px] tracking-[0.3em] opacity-70">{tr('THR')}</div>
            <div className="ml-auto mt-1 h-16 w-2 bg-black/50 ring-1 ring-lime-300/50">
              <div className="w-full" style={{ height: `${h.throttle * 100}%`, marginTop: `${(1 - h.throttle) * 64}px`, background: h.throttle > 0.9 ? '#ffb451' : '#bef264' }} />
            </div>
          </div>
          <div className="absolute left-[calc(50%+200px)] top-1/2 -translate-y-1/2 font-mono text-lime-300 hud-shadow max-md:left-auto max-md:right-6">
            <div className="text-[10px] tracking-[0.3em] opacity-70">{tr('ALT FT AGL')}</div>
            <div className={`border bg-black/40 px-2 py-0.5 text-2xl font-semibold tabular-nums ${h.alt < 250 ? 'border-red-400 text-red-300' : 'border-lime-300/60'}`}>{Math.round(h.alt / 10) * 10}</div>
            <div className="mt-2 text-[10px] tracking-[0.3em] opacity-70">{tr('HDG')} {String(Math.round(h.heading)).padStart(3, '0')}</div>
          </div>
          <div className="absolute bottom-7 left-1/2 h-[84px] w-[84px] -translate-x-1/2 overflow-hidden rounded-full border border-white/40 bg-sky-900/60">
            <div className="absolute left-[-50%] top-1/2 h-[200%] w-[200%] bg-amber-900/80" style={{ transform: `rotate(${h.roll}rad) translateY(${h.pitch * 60}px)`, transformOrigin: '50% 0%', borderTop: '2px solid #fff' }} />
            <div className="absolute left-1/2 top-1/2 h-0.5 w-9 -translate-x-1/2 bg-amber-300" />
          </div>
        </>
      )}

      {/* warning */}
      {h.warn && (
        <div className="absolute left-1/2 top-[22%] -translate-x-1/2 border border-red-500/70 bg-red-950/70 px-5 py-1.5 font-display text-xl font-bold tracking-[0.25em] text-red-200" style={{ animation: 'warn 0.5s infinite' }}>
          {tr(h.warn)}
        </div>
      )}

      {/* banner */}
      {ban && (
        <div key={ban.title} className="absolute left-1/2 top-[30%] w-full -translate-x-1/2 text-center hud-shadow">
          <div className="font-display text-5xl font-bold uppercase md:text-6xl" style={{ animation: 'bannerIn 0.7s cubic-bezier(0.2,0.7,0.2,1) both', color: '#fff' }}>
            {tr(ban.title)}
          </div>
          <div className="mx-auto my-2 h-px w-72" style={{ background: `linear-gradient(90deg, transparent, ${acc}, transparent)` }} />
          <div className="font-mono text-xs uppercase tracking-[0.35em] text-white/85 anim-up">{tr(ban.sub)}</div>
        </div>
      )}

      {h.heal > 0 && <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(90,230,140,0.4) 100%)', opacity: h.heal }} />}
      {h.lowHp && (
        <div className="absolute bottom-[86px] left-[172px] flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.2em] text-red-200 hud-shadow md:left-[184px]" style={{ animation: 'blink 0.9s infinite' }}>
          <span className="rounded-sm bg-white px-1.5 text-black">H</span> {tr((h.slots[0]?.count ?? 0) > 0 ? 'USE STIM' : 'NO STIMS — FIND A CRATE')}
        </div>
      )}

      {/* prompt */}
      {h.prompt && (
        <div className="absolute left-1/2 top-[62%] -translate-x-1/2 text-center">
          <div className="cut-sm bg-black/65 px-5 py-2 font-display text-lg font-semibold tracking-[0.2em]">{tr(h.prompt)}</div>
          {h.promptProg > 0 && (
            <div className="mx-auto mt-1 h-1 w-full bg-white/20">
              <div className="h-full" style={{ width: `${h.promptProg * 100}%`, background: acc }} />
            </div>
          )}
        </div>
      )}

      {/* subtitle */}
      {sub && (
        <div key={sub.text} className="absolute bottom-[32%] left-1/2 w-[min(720px,88vw)] -translate-x-1/2 text-center anim-up">
          <span dir="auto" className="rounded-sm bg-black/60 px-3 py-1.5 text-[15px] leading-relaxed box-decoration-clone">
            <b className="me-2 font-display tracking-[0.2em]" style={{ color: acc }}>
              {tr(sub.who)}
            </b>
            {tr(sub.text)}
          </span>
        </div>
      )}

      {/* bottom-left: vitals + radar */}
      <div className="absolute bottom-6 left-5 flex items-end gap-5 md:left-8">
        <Radar h={h} label={mode === 'flight' ? '5 KM' : mode === 'aa' ? '2.4 KM' : mode === 'tank' ? '320 M' : '55 M'} />
        <div className="pb-1 hud-shadow">
          <div className="flex items-baseline gap-2">
            <div className="font-display text-4xl font-bold leading-none tabular-nums" style={{ color: low ? '#ff6b6b' : '#fff' }}>
              {Math.max(0, Math.round(h.hp))}
            </div>
            <div className="font-mono text-[10px] tracking-[0.3em] text-white/65">{tr(mode === 'infantry' ? 'HEALTH' : mode === 'aa' ? 'BASE INTEGRITY' : mode === 'tank' ? 'ARMOUR' : 'AIRFRAME')}</div>
          </div>
          <div className="mt-1.5">
            <Bar v={hpFrac} color="#e9e4d8" danger={low} />
          </div>
          {mode === 'tank' && <div className="mt-2 font-mono text-[11px] text-white/75">{Math.round(h.speed)} {tr('KM/H')}</div>}
        </div>
      </div>

      {/* bottom-right: weapon */}
      <div className="absolute bottom-6 right-5 text-right hud-shadow md:right-8">
        <div className="mb-2 flex justify-end gap-2">
          {h.slots.map((s, i) => (
            <div key={i} className="cut-sm relative overflow-hidden bg-black/55 px-2.5 py-1 text-left ring-1 ring-white/15">
              {s.cd > 0 && <div className="absolute inset-y-0 left-0 bg-white/15" style={{ width: `${Math.min(1, s.cd) * 100}%` }} />}
              <div className="relative flex items-center gap-2">
                <span className="rounded-sm bg-white/90 px-1 font-mono text-[10px] font-semibold text-black">{s.key}</span>
                <span className={`font-mono text-[10px] tracking-widest ${s.count === 0 ? 'text-red-400' : 'text-white/85'}`}>{tr(s.label)}</span>
                {s.count >= 0 && <span className="font-display text-lg font-semibold leading-none tabular-nums">{s.count}</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="font-mono text-[10px] tracking-[0.35em] text-white/65">
          {h.weapon} · {tr(h.fireMode)}
        </div>
        {h.ammo >= 0 && (
          <div className="flex items-baseline justify-end gap-2">
            <div className="font-display text-6xl font-bold leading-none tabular-nums" style={{ color: h.ammo === 0 ? '#ff6b6b' : '#fff' }}>
              {h.ammo}
            </div>
            {h.reserve >= 0 && <div className="font-display text-2xl font-medium tabular-nums text-white/60">/ {h.reserve}</div>}
          </div>
        )}
        {h.reload > 0 && (
          <div className="mt-1 flex items-center justify-end gap-2">
            <span className="font-mono text-[10px] tracking-[0.3em]" style={{ color: amber }}>
              {tr(mode === 'tank' ? 'LOADING' : 'RELOADING')}
            </span>
            <Bar v={h.reload} color={amber} w={120} />
          </div>
        )}
        {mode === 'infantry' && h.ammo === 0 && h.reserve === 0 && <div className="font-mono text-[11px] text-red-400">{tr('NO AMMO — FIND A CRATE')}</div>}
      </div>
    </div>
  );
}
