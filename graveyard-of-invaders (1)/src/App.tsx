import { useCallback, useEffect, useRef, useState } from 'react';
import { missions, setLang, type Lang } from './i18n';
import type { GameResult, Settings } from './game/core';
import { sfx } from './game/audio';
import { loadModels } from './game/library';
import { loadSave, storeSave, type Save } from './ui/common';
import { Briefing, Campaign, Debrief, LanguageGate, MainMenu, SettingsScreen, Title, type Screen } from './ui/Menus';
import { ArsenalScreen, DossierScreen, TimelineScreen } from './ui/Archive';
import { GameView } from './ui/GameView';

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [save, setSave] = useState<Save>(() => {
    const s = loadSave();
    setLang(s.lang ?? 'en');
    return s;
  });
  // applied during render so every child reads the right language
  setLang(save.lang ?? 'en');
  const pickLang = useCallback((l: Lang) => setSave((v) => ({ ...v, lang: l })), []);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<GameResult | null>(null);
  const [stars, setStars] = useState(0);
  const [runId, setRunId] = useState(0);
  const [figure, setFigure] = useState<string | undefined>();
  const [dossierFrom, setDossierFrom] = useState<Screen>('menu');
  const mission = missions()[index];

  useEffect(() => storeSave(save), [save]);
  useEffect(() => {
    sfx.setVolume(save.settings.volume);
  }, [save.settings.volume]);
  useEffect(() => {
    if (screen === 'game') sfx.stopMusic();
    else if (screen !== 'title') sfx.startMusic();
  }, [screen]);

  // models decode in the background while the player is in the menus
  useEffect(() => {
    const id = setTimeout(() => void loadModels(), 300);
    return () => clearTimeout(id);
  }, []);

  const setSettings = useCallback((s: Settings) => setSave((v) => ({ ...v, settings: s })), []);
  const setDiff = useCallback((d: 0 | 1 | 2) => setSave((v) => ({ ...v, settings: { ...v.settings, difficulty: d } })), []);
  const toMenu = useCallback(() => setScreen('menu'), []);
  const start = useCallback(() => {
    sfx.init();
    setScreen('menu');
  }, []);

  const lastDeploy = useRef(0);
  const deploy = useCallback(() => {
    const now = performance.now();
    if (now - lastDeploy.current < 700) return;
    lastDeploy.current = now;
    sfx.init();
    setRunId((r) => r + 1);
    setScreen('game');
  }, []);

  const onEnd = useCallback(
    (r: GameResult) => {
      const m = missions()[index];
      let st = 0;
      if (r.win) {
        st = 1 + (r.hp > 0.5 ? 1 : 0) + (save.settings.difficulty >= 1 ? 1 : 0);
        setSave((v) => {
          const prev = v.done[m.id];
          return { ...v, done: { ...v.done, [m.id]: { score: Math.max(prev?.score ?? 0, r.score), stars: Math.max(prev?.stars ?? 0, st) } } };
        });
      }
      setStars(st);
      setResult(r);
      setScreen('debrief');
    },
    [index, save.settings.difficulty],
  );

  if (!save.lang) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-ink">
        <LanguageGate onPick={pickLang} />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-ink">
      <div key={screen + (screen === 'game' ? runId : '')} className="absolute inset-0 anim-in">
        {screen === 'title' && <Title onStart={start} />}
        {screen === 'menu' && (
          <MainMenu
            save={save}
            go={(s) => {
              if (s === 'dossier') {
                setFigure(undefined);
                setDossierFrom('menu');
              }
              setScreen(s);
            }}
          />
        )}
        {screen === 'campaign' && <Campaign save={save} index={index} setIndex={setIndex} onBack={toMenu} onOpen={() => setScreen('briefing')} onDiff={setDiff} />}
        {screen === 'briefing' && (
          <Briefing
            m={mission}
            settings={save.settings}
            onBack={() => setScreen('campaign')}
            onDeploy={deploy}
            onDiff={setDiff}
            onFigure={(id) => {
              setFigure(id);
              setDossierFrom('briefing');
              setScreen('dossier');
            }}
          />
        )}
        {screen === 'game' && (
          <GameView
            key={runId}
            mission={mission}
            settings={save.settings}
            onEnd={onEnd}
            onAbort={() => setScreen('campaign')}
            onRestart={() => setRunId((r) => r + 1)}
            onSens={(v) => setSave((s) => ({ ...s, settings: { ...s.settings, sens: v } }))}
          />
        )}
        {screen === 'debrief' && result && (
          <Debrief
            m={mission}
            r={result}
            stars={stars}
            hasNext={index < missions().length - 1}
            onNext={() => {
              setIndex(index + 1);
              setScreen('briefing');
            }}
            onRetry={deploy}
            onCampaign={() => setScreen('campaign')}
          />
        )}
        {screen === 'timeline' && (
          <TimelineScreen
            onBack={toMenu}
            onPlay={(id) => {
              setIndex(Math.max(0, missions().findIndex((m) => m.id === id)));
              setScreen('briefing');
            }}
          />
        )}
        {screen === 'dossier' && (
          <DossierScreen
            initial={figure}
            onBack={() => setScreen(dossierFrom)}
            onMission={(i) => {
              setIndex(i);
              setScreen('briefing');
            }}
          />
        )}
        {screen === 'arsenal' && <ArsenalScreen onBack={toMenu} />}
        {screen === 'settings' && <SettingsScreen onLang={pickLang} save={save} onChange={setSettings} onBack={toMenu} onReset={() => setSave((v) => ({ ...v, done: {} }))} />}
      </div>
    </div>
  );
}
