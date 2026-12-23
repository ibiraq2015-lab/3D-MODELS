import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ERAS as RAW_ERAS, type Figure, type Tag } from '../data/content';
import { arsenal, eras, figures, getLang, missions, timeline, tr } from '../i18n';
import { buildCram, buildDrone, buildHeli, buildJet, buildTank, type JetKind } from '../game/models';
import { sfx } from '../game/audio';
import { loadModels, prop } from '../game/library';
import { Backdrop, Btn, TopBar, useKey } from './common';

/* ───────────────────────── Timeline ───────────────────────── */

const TAGS: Record<Tag, { label: string; color: string }> = {
  war: { label: 'Conflict', color: '#ff7a4d' },
  politics: { label: 'Politics', color: '#6fb1ff' },
  atrocity: { label: 'Atrocity', color: '#ff4d6a' },
  diplomacy: { label: 'Diplomacy', color: '#5fd3a0' },
  uprising: { label: 'Uprising', color: '#f2d04b' },
};

const eraOf = (y: number) => eras()[Math.max(0, RAW_ERAS.findIndex((e) => y >= e.from && y <= e.to))];

export function TimelineScreen({ onBack, onPlay }: { onBack: () => void; onPlay: (missionId: string) => void }) {
  const [sel, setSel] = useState(0);
  const ev = timeline()[sel];
  const era = eraOf(ev.y);
  const list = useRef<HTMLDivElement>(null);
  const positions = useMemo(() => {
    const byYear = new Map<number, number[]>();
    timeline().forEach((e, i) => byYear.set(e.y, [...(byYear.get(e.y) ?? []), i]));
    return timeline().map((e, i) => {
      const arr = byYear.get(e.y)!;
      return ((e.y - 1980 + (arr.indexOf(i) + 0.5) / arr.length) / 47) * 100;
    });
  }, []);
  useKey((e) => {
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      setSel((s) => Math.min(timeline().length - 1, s + 1));
      sfx.ui('hover');
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      setSel((s) => Math.max(0, s - 1));
      sfx.ui('hover');
    }
  }, []);
  useEffect(() => {
    // scroll only the list itself; scrollIntoView would also drag the page header away
    const box = list.current;
    const el = box?.querySelector<HTMLElement>(`[data-i="${sel}"]`);
    if (box && el) box.scrollTo({ top: el.offsetTop - box.offsetTop - box.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' });
  }, [sel]);
  const events = timeline().map((e, i) => ({ e, i })).filter(({ e }) => eraOf(e.y).id === era.id);

  return (
    <Backdrop dim={0.84}>
      <div className="flex h-full flex-col">
        <TopBar title={tr('Timeline')} kicker={tr('Iraq · 1980 — 2026')} onBack={onBack} right={<div className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">{tr('← → step through events')}</div>} />

        {/* scrubber */}
        <div dir="ltr" className="px-6 pt-7 md:px-12 anim-up">
          <div className="relative h-[74px]">
            <div className="absolute inset-x-0 top-0 flex h-6 gap-px">
              {eras().map((e) => (
                <button
                  key={e.id}
                  onClick={() => {
                    sfx.ui('click');
                    setSel(timeline().findIndex((t) => eraOf(t.y).id === e.id));
                  }}
                  className={`h-full overflow-hidden whitespace-nowrap px-2 text-left font-mono text-[9px] uppercase tracking-[0.2em] transition ${e.id === era.id ? 'bg-sand text-ink' : 'bg-white/8 text-stone-400 hover:bg-white/15 hover:text-stone-100'}`}
                  style={{ width: `${((e.to - e.from + 1) / 47) * 100}%`, marginLeft: e.id === 'gulf' ? `${(1 / 47) * 100}%` : 0 }}
                >
                  {e.from}–{String(e.to).slice(2)} {e.title}
                </button>
              ))}
            </div>
            <div className="absolute inset-x-0 top-[44px] h-px bg-white/25" />
            {Array.from({ length: 48 }, (_, k) => 1980 + k).map((y) => (
              <div key={y} className="absolute top-[40px]" style={{ left: `${((y - 1980) / 47) * 100}%` }}>
                <div className={`w-px ${y % 5 === 0 ? 'h-3 bg-white/60' : 'h-1.5 bg-white/25'}`} />
                {y % 5 === 0 && <div className="absolute left-0 top-4 -translate-x-1/2 font-mono text-[10px] text-stone-400">{y}</div>}
              </div>
            ))}
            {timeline().map((e, i) => {
              const on = i === sel;
              const c = TAGS[e.tag].color;
              return (
                <button
                  key={i}
                  aria-label={`${e.date}: ${e.title}`}
                  title={`${e.date} — ${e.title}`}
                  onMouseEnter={() => sfx.ui('hover')}
                  onClick={() => {
                    sfx.ui('click');
                    setSel(i);
                  }}
                  className="absolute top-[44px] -translate-x-1/2 -translate-y-1/2 p-1"
                  style={{ left: `${positions[i]}%`, zIndex: on ? 5 : 1 }}
                >
                  <div className={`transition-all duration-200 ${e.mission ? 'rotate-45' : 'rounded-full'}`} style={{ width: on ? 15 : e.mission ? 10 : 7, height: on ? 15 : e.mission ? 10 : 7, background: c, boxShadow: on ? `0 0 0 3px #07090a, 0 0 0 5px ${c}, 0 0 18px ${c}` : 'none', opacity: on || eraOf(e.y).id === era.id ? 1 : 0.45 }} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-6 px-6 pb-6 pt-4 md:px-12 overflow-y-auto lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:overflow-visible">
          {/* focus card */}
          <article key={sel} className="panel cut flex flex-col justify-between p-6 anim-r md:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="cut-sm px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.25em] text-ink" style={{ background: TAGS[ev.tag].color }}>
                  {tr(TAGS[ev.tag].label)}
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.3em] text-stone-400">{ev.date}</span>
              </div>
              <div className="mt-3 font-display text-[110px] font-extrabold leading-[0.8] text-white/8 md:text-[150px]">{ev.y}</div>
              <h2 className="-mt-8 font-display text-5xl font-bold uppercase leading-[0.95] tracking-wide text-stone-50 md:-mt-12 md:text-6xl">{ev.title}</h2>
              <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-stone-200">{ev.text}</p>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">
                {era.title} · {sel + 1} / {timeline().length}
              </div>
              <div className="flex gap-2">
                {ev.mission && (
                  <Btn primary small onClick={() => onPlay(ev.mission!)}>
                    {tr('Play this mission →')}
                  </Btn>
                )}
                <Btn small disabled={sel === 0} onClick={() => setSel(sel - 1)}>
                  {tr('‹ Prev')}
                </Btn>
                <Btn small disabled={sel === timeline().length - 1} onClick={() => setSel(sel + 1)}>
                  {tr('Next ›')}
                </Btn>
              </div>
            </div>
          </article>

          {/* era list */}
          <div className="flex min-h-0 flex-col anim-l">
            <div className="mb-3">
              <div className="font-display text-3xl font-bold uppercase tracking-wide text-stone-100">
                {era.title} <span className="text-stone-500">{era.from}–{era.to}</span>
              </div>
              <div className="text-sm text-stone-400">{era.blurb}</div>
            </div>
            <div ref={list} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-2">
              {events.map(({ e, i }) => {
                const on = i === sel;
                return (
                  <button
                    key={i}
                    data-i={i}
                    onClick={() => {
                      sfx.ui('click');
                      setSel(i);
                    }}
                    className={`flex w-full items-center gap-4 border-s-2 px-4 py-2.5 text-left transition ${on ? 'bg-white/10' : 'bg-white/[0.03] hover:bg-white/[0.07]'}`}
                    style={{ borderColor: on ? TAGS[e.tag].color : 'transparent' }}
                  >
                    <div className="w-28 shrink-0 font-mono text-[10px] uppercase tracking-[0.15em] text-stone-400">{e.date}</div>
                    <div className="min-w-0 flex-1">
                      <div className={`truncate font-display text-xl font-semibold uppercase tracking-wide ${on ? 'text-stone-50' : 'text-stone-300'}`}>{e.title}</div>
                    </div>
                    {e.mission && <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.2em] text-sand">{tr('◆ Playable')}</span>}
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TAGS[e.tag].color }} />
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

/* ───────────────────────── Dossiers ───────────────────────── */

const GROUP_COLOR: Record<string, string> = {
  Iraq: '#e8a33d',
  Kurdistan: '#f2d04b',
  'United States': '#6fb1ff',
  Iran: '#5fd3a0',
  'United Kingdom': '#c48bff',
  'Non-state': '#ff6b6b',
  International: '#9aa7ad',
};

function MonoMark({ ini, c, size }: { ini: string; c: string; size: number }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className="absolute inset-[12%] rotate-45 border" style={{ borderColor: c, background: `linear-gradient(135deg, ${c}33, transparent)` }} />
      <div className="absolute inset-0 flex items-center justify-center font-display font-bold uppercase" style={{ color: c, fontSize: size * 0.36 }}>
        {ini}
      </div>
    </div>
  );
}

function Monogram({ f, size = 56 }: { f: Figure; size?: number }) {
  if (getLang() === 'ar') return <MonoMark ini={f.name[0]} c={GROUP_COLOR[f.group]} size={size} />;
  const parts = f.name.replace(/^(H\.|L\.)\s/, '').split(' ').filter((p) => !/^(al-|de|W\.|H\.|R\.)/i.test(p) || p.length > 3);
  const ini = (parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.replace(/^al-/i, '')[0] ?? '');
  return <MonoMark ini={ini.toUpperCase()} c={GROUP_COLOR[f.group]} size={size} />;
}

export function DossierScreen({ initial, onBack, onMission }: { initial?: string; onBack: () => void; onMission: (index: number) => void }) {
  const groups = ['All', ...Object.keys(GROUP_COLOR)];
  const [group, setGroup] = useState('All');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(initial ?? 'saddam');
  const f = figures().find((x) => x.id === sel) ?? figures()[0];
  const list = figures().filter((x) => (group === 'All' || x.group === group) && (x.name + x.role).toLowerCase().includes(q.toLowerCase()));
  const related = missions().map((m, i) => ({ m, i })).filter(({ m }) => m.figures.includes(f.id));
  return (
    <Backdrop dim={0.86}>
      <div className="flex h-full flex-col">
        <TopBar title={tr('Dossiers')} kicker={getLang() === 'ar' ? `${figures().length} شخصية حقيقية · ملخصات واقعية` : `${figures().length} real figures · factual summaries`} onBack={onBack} right={<input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search name or role')} aria-label="Search dossiers" className="cut-sm w-60 border border-white/15 bg-white/5 px-3 py-2 font-mono text-xs text-stone-100 placeholder:text-stone-500" />} />
        <div className="flex flex-wrap gap-1.5 px-6 pt-5 md:px-12 anim-up">
          {groups.map((gname) => (
            <button
              key={gname}
              onMouseEnter={() => sfx.ui('hover')}
              onClick={() => {
                sfx.ui('click');
                setGroup(gname);
              }}
              className={`cut-sm flex items-center gap-2 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] transition ${group === gname ? 'bg-stone-100 text-ink' : 'bg-white/5 text-stone-400 hover:text-stone-100'}`}
            >
              {gname !== 'All' && <span className="h-1.5 w-1.5 rotate-45" style={{ background: GROUP_COLOR[gname] }} />}
              {tr(gname)}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 gap-6 px-6 pb-6 pt-4 md:px-12 lg:grid-cols-[1fr_420px]">
          <div className="min-h-0 overflow-y-auto pr-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((x, i) => {
                const on = x.id === f.id;
                return (
                  <button
                    key={x.id}
                    onMouseEnter={() => sfx.ui('hover')}
                    onClick={() => {
                      sfx.ui('click');
                      setSel(x.id);
                    }}
                    className={`cut-sm flex items-center gap-3 border p-3 text-left transition anim-up ${on ? 'border-sand/80 bg-white/10' : 'border-white/8 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.07]'}`}
                    style={{ animationDelay: `${Math.min(i, 20) * 18}ms` }}
                  >
                    <Monogram f={x} size={46} />
                    <div className="min-w-0">
                      <div className="truncate font-display text-xl font-semibold uppercase leading-tight tracking-wide text-stone-100">{x.name}</div>
                      <div className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-stone-400">{x.role}</div>
                    </div>
                  </button>
                );
              })}
              {list.length === 0 && <div className="col-span-full py-10 text-center text-stone-500">{tr('No dossier matches that search.')}</div>}
            </div>
          </div>
          <aside key={f.id} className="panel cut flex min-h-0 flex-col overflow-y-auto p-6 anim-l">
            <div className="flex items-center gap-4">
              <Monogram f={f} size={84} />
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.3em]" style={{ color: GROUP_COLOR[f.group] }}>
                  {tr(f.group)} · {tr(f.kind)}
                </div>
                <h2 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-wide text-stone-50">{f.name}</h2>
              </div>
            </div>
            <div className="my-4 hairline" />
            <dl className="grid grid-cols-[90px_1fr] gap-y-2 font-mono text-[11px] uppercase tracking-[0.15em]">
              <dt className="text-stone-500">{tr('Role')}</dt>
              <dd className="text-stone-100">{f.role}</dd>
              <dt className="text-stone-500">{tr('Active')}</dt>
              <dd className="text-stone-100">{f.years}</dd>
            </dl>
            <p className="mt-4 text-[15px] leading-relaxed text-stone-200">{f.bio}</p>
            {related.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">{tr('Appears in the briefing for')}</div>
                <div className="flex flex-wrap gap-2">
                  {related.map(({ m, i }) => (
                    <button key={m.id} onClick={() => { sfx.ui('click'); onMission(i); }} className="cut-sm border border-white/15 bg-white/5 px-3 py-1.5 font-display text-base font-semibold uppercase tracking-wide text-stone-100 transition hover:border-sand hover:text-sand-2">
                      {m.year} · {m.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-auto pt-5 text-[11px] leading-relaxed text-stone-500">{tr('Dossiers are short factual summaries for context. No real person is depicted or playable in any mission.')}</div>
          </aside>
        </div>
      </div>
    </Backdrop>
  );
}

/* ───────────────────────── Arsenal ───────────────────────── */

function buildModel(id: string): { obj: THREE.Object3D; spin?: THREE.Object3D; ground: boolean } {
  if (id === 'heli') {
    const h = buildHeli();
    return { obj: h.g, spin: h.rotor, ground: false };
  }
  if (id === 'm1' || id === 't72') return { obj: buildTank(id).g, ground: true };
  if (id === 'drone') return { obj: buildDrone(1), ground: false };
  if (id === 'cram' && prop('cram')) return { obj: prop('cram')!.clone(true), ground: true };
  if (id === 'cram') return { obj: buildCram().g, ground: true };
  return { obj: buildJet(id as JetKind).g, ground: false };
}

function ModelViewer({ model }: { model: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    void loadModels().then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;touch-action:none';
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2d1c, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dc, 3.2);
    key.position.set(8, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -12;
    sc.right = sc.top = 12;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xe8a33d, 2.2);
    rim.position.set(-9, 5, -8);
    scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(11, 48), new THREE.ShadowMaterial({ opacity: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const grid = new THREE.PolarGridHelper(11, 16, 5, 64, 0xe8a33d, 0x5a5142);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    grid.position.y = 0.01;
    scene.add(grid);
    const pivot = new THREE.Group();
    scene.add(pivot);
    const { obj, spin, ground } = buildModel(model);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const k = 12 / Math.max(size.x, size.z, size.y * 1.6);
    obj.scale.multiplyScalar(k);
    obj.position.set(-centre.x * k, ground ? -box.min.y * k : -centre.y * k + 3.2, -centre.z * k);
    obj.traverse((o) => {
      o.castShadow = true;
    });
    pivot.add(obj);
    let rotY = -0.7;
    let rotX = 0.24;
    let dist = 30;
    let drag = false;
    let idle = 0;
    let lx = 0;
    let ly = 0;
    const cv = renderer.domElement;
    const down = (e: PointerEvent) => {
      drag = true;
      lx = e.clientX;
      ly = e.clientY;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      rotY += (e.clientX - lx) * 0.008;
      rotX = Math.max(-0.1, Math.min(1.2, rotX + (e.clientY - ly) * 0.005));
      lx = e.clientX;
      ly = e.clientY;
      idle = 0;
    };
    const up = () => {
      drag = false;
      cv.style.cursor = 'grab';
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(16, Math.min(48, dist + e.deltaY * 0.02));
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    const resize = () => {
      const w = el.clientWidth || 600;
      const h = el.clientHeight || 400;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      idle += dt;
      if (!drag && idle > 1.2) rotY += dt * 0.28;
      if (spin) spin.rotation.y += dt * 9;
      pivot.rotation.y = rotY;
      cam.position.set(0, 3 + Math.sin(rotX) * dist, Math.cos(rotX) * dist);
      cam.lookAt(0, 2.4, 0);
      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      cv.removeEventListener('wheel', wheel);
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
    };
  }, [model, ready]);
  if (failed) return <div className="flex h-full items-center justify-center text-stone-500">{tr('3D preview unavailable in this browser.')}</div>;
  return <div ref={ref} className="h-full w-full" />;
}

export function ArsenalScreen({ onBack }: { onBack: () => void }) {
  const [i, setI] = useState(0);
  const it = arsenal()[i];
  useKey((e) => {
    if (e.code === 'ArrowDown') {
      setI((v) => (v + 1) % arsenal().length);
      sfx.ui('hover');
    } else if (e.code === 'ArrowUp') {
      setI((v) => (v + arsenal().length - 1) % arsenal().length);
      sfx.ui('hover');
    }
  }, []);
  return (
    <Backdrop dim={0.9}>
      <div className="flex h-full flex-col">
        <TopBar title={tr('Arsenal')} kicker={tr('Aircraft & vehicles · drag to rotate · scroll to zoom')} onBack={onBack} />
        <div className="grid min-h-0 flex-1 gap-5 px-6 pb-6 pt-5 md:px-12 lg:grid-cols-[250px_1fr_340px]">
          <nav className="flex gap-1.5 overflow-auto anim-r lg:flex-col" aria-label="Arsenal list">
            {arsenal().map((a, k) => (
              <button
                key={a.id}
                onMouseEnter={() => sfx.ui('hover')}
                onClick={() => {
                  sfx.ui('click');
                  setI(k);
                }}
                className={`shrink-0 border-s-2 px-3 py-2 text-left transition ${k === i ? 'border-sand bg-white/10' : 'border-transparent bg-white/[0.03] hover:bg-white/[0.07]'}`}
              >
                <div className={`font-display text-xl font-semibold uppercase leading-tight tracking-wide ${k === i ? 'text-stone-50' : 'text-stone-400'}`}>{a.name}</div>
                <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-stone-500">{a.cls}</div>
              </button>
            ))}
          </nav>
          <div className="relative min-h-[280px] overflow-hidden border border-white/8 anim-in" style={{ background: 'radial-gradient(ellipse at 50% 65%, rgba(232,163,61,0.13), rgba(7,9,10,0.2) 65%)' }}>
            <ModelViewer model={it.model} />
            <div key={it.id} className="pointer-events-none absolute start-5 top-4 anim-r">
              <div className="font-mono text-[10px] uppercase tracking-[0.35em] text-sand">{it.cls}</div>
              <div className="font-display text-5xl font-extrabold uppercase leading-none tracking-wide text-stone-50 md:text-6xl">{it.name}</div>
            </div>
            <div className="pointer-events-none absolute bottom-3 end-4 font-mono text-[9px] uppercase tracking-[0.3em] text-stone-500">{tr('Stylised model · not to scale')}</div>
          </div>
          <aside key={it.id} className="panel cut overflow-y-auto p-5 anim-l">
            <dl className="grid grid-cols-2 gap-3">
              {[[tr('Origin'), it.origin], [tr('In Iraq'), it.era], ...it.stats].map(([k2, v]) => (
                <div key={k2} className="border-b border-white/8 pb-2">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.3em] text-stone-500">{k2}</dt>
                  <dd className="font-display text-xl font-semibold uppercase leading-tight tracking-wide text-stone-100">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[14px] leading-relaxed text-stone-200">{it.text}</p>
          </aside>
        </div>
      </div>
    </Backdrop>
  );
}
