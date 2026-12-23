import { useEffect, useRef, useState } from 'react';
import type { Game, GameResult, Settings } from '../game/core';
import { launch } from '../game/launch';
import { loadModels } from '../game/library';
import type { MissionDef } from '../data/content';
import { Hud } from './Hud';
import { Btn } from './common';
import { sfx } from '../game/audio';
import { tr } from '../i18n';

interface Props {
  mission: MissionDef;
  settings: Settings;
  onEnd(r: GameResult): void;
  onAbort(): void;
  onRestart(): void;
  onSens(v: number): void;
}

export function GameView({ mission, settings, onEnd, onAbort, onRestart, onSens }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');
  const [sens, setSens] = useState(settings.sens);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    if (!mount.current) return;
    let raf = 0;
    let gone = false;
    void loadModels().then(() => {
    if (gone || !mount.current) return;
    try {
      game.current = launch({
        mount: mount.current,
        mission,
        settings: { ...settings },
        onEnd: (r) => endRef.current(r),
        onPause: (p) => setPaused(p),
      });
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : 'WebGL could not be started.');
      return;
    }
    const loop = () => {
      raf = requestAnimationFrame(loop);
      setTick((t) => (t + 1) % 1e6);
    };
    raf = requestAnimationFrame(loop);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      game.current?.dispose();
      game.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mission]);

  const g = game.current;

  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-ink p-8 text-center">
        <div className="font-display text-4xl font-bold uppercase tracking-wide text-red-300">{tr('3D could not start')}</div>
        <p className="max-w-md text-stone-300">{tr('Your browser was unable to create a WebGL context. Try enabling hardware acceleration, or lower the graphics quality in Settings.')}</p>
        <p className="font-mono text-xs text-stone-500">{error}</p>
        <Btn onClick={onAbort}>{tr('Back to campaign')}</Btn>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-black">
      <div ref={mount} className="absolute inset-0 cursor-crosshair" />
      {!g && <div className="absolute inset-x-0 bottom-10 z-10 text-center font-mono text-[11px] uppercase tracking-[0.3em] text-stone-400">{tr('Loading models…')}</div>}
      {g && <Hud h={g.hud} mission={mission} />}

      {g && !g.locked && !paused && !g.over && g.time > 1.5 && (
        <div className="pointer-events-none absolute left-1/2 top-[13%] -translate-x-1/2 bg-black/60 px-4 py-1.5 font-mono text-[11px] tracking-[0.3em] text-white/85" style={{ animation: 'blink 1.6s infinite' }}>
          {tr('CLICK TO CAPTURE MOUSE')}
        </div>
      )}

      {g?.hud.dead && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-950/40 anim-in">
          <div className="text-center">
            <div className="font-display text-6xl font-bold uppercase tracking-[0.2em] text-red-200 md:text-7xl" style={{ animation: 'bannerIn 0.8s both' }}>
              {tr(mission.mode === 'aa' ? 'Base lost' : mission.mode === 'infantry' ? 'Killed in action' : mission.mode === 'tank' ? 'Vehicle destroyed' : 'Aircraft lost')}
            </div>
          </div>
        </div>
      )}

      {/* intro card */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black" style={{ animation: 'introCard 2.6s ease-in forwards' }}>
        <div className="text-center">
          <div className="font-mono text-xs uppercase tracking-[0.5em] anim-up" style={{ color: mission.accent }}>
            {mission.date}
          </div>
          <div className="mt-3 font-display text-6xl font-bold uppercase tracking-wide text-white md:text-8xl" style={{ animation: 'titleIn 1.2s cubic-bezier(0.2,0.7,0.2,1) both' }}>
            {mission.title}
          </div>
          <div className="mx-auto my-4 h-px w-80 hairline" />
          <div className="font-mono text-xs uppercase tracking-[0.35em] text-stone-300 anim-up" style={{ animationDelay: '0.5s' }}>
            {mission.location}
          </div>
          <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.3em] text-stone-500 anim-up" style={{ animationDelay: '0.8s' }}>
            {mission.unit}
          </div>
        </div>
      </div>

      {paused && g && !g.over && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 backdrop-blur-md anim-in">
          <div className="panel cut w-[min(880px,94vw)] p-7 md:p-9">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.4em]" style={{ color: mission.accent }}>
                  {tr('Mission')} {String(mission.num).padStart(2, '0')} · {tr('Paused')}
                </div>
                <div className="font-display text-5xl font-bold uppercase leading-none tracking-wide">{mission.title}</div>
              </div>
              <div className="hidden text-right font-mono text-[11px] text-stone-400 sm:block">
                <div>{tr('TIME')} {Math.floor(g.time / 60)}:{String(Math.floor(g.time % 60)).padStart(2, '0')}</div>
                <div>{tr('SCORE')} {Math.round(g.hud.score)}</div>
              </div>
            </div>
            <div className="my-5 hairline" />
            <div className="grid gap-7 md:grid-cols-[240px_1fr]">
              <div className="flex flex-col gap-3">
                <Btn primary accent={mission.accent} onClick={() => g.resume()}>
                  {tr('Resume')}
                </Btn>
                <Btn onClick={onRestart}>{tr('Restart mission')}</Btn>
                <Btn onClick={onAbort}>{tr('Abort to campaign')}</Btn>
                <label className="mt-3 block">
                  <div className="mb-2 flex justify-between font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">
                    <span>{tr('Mouse sensitivity')}</span>
                    <span className="text-stone-200">{sens.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={sens}
                    className="w-full"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSens(v);
                      g.settings.sens = v;
                      onSens(v);
                    }}
                  />
                </label>
              </div>
              <div>
                <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.35em] text-stone-400">{tr('Controls')}</div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {mission.controls.map(([k, v]) => (
                    <div key={k + v} className="flex items-center justify-between gap-3 border-b border-white/5 pb-1.5 text-sm">
                      <span className="text-stone-300">{v}</span>
                      <span className="shrink-0 rounded-sm border border-white/20 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-stone-100">{k}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-1.5 text-sm">
                    <span className="text-stone-300">{tr('Pause')}</span>
                    <span className="rounded-sm border border-white/20 bg-white/5 px-2 py-0.5 font-mono text-[11px]">ESC / P</span>
                  </div>
                </div>
                <div className="mt-4 text-[13px] leading-relaxed text-stone-400">
                  <b className="text-stone-200">{tr('Objective')} · </b>
                  {tr(g.hud.objective)}. {tr(g.hud.objDetail)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function stopMenuAudio() {
  sfx.stopMusic();
}
