/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { HighwayShowcaseModal } from './components/HighwayShowcaseModal';
import { HudEditor } from './components/HudEditor';
import { DrawerTab, LobbyDrawers } from './components/LobbyDrawers';
import { OutcomeModal, PauseModal } from './components/PauseAndOutcome';
import { TitleOverlay } from './components/TitleOverlay';
import { MISSIONS } from './game/data';
import { FreeFireNepalEngine } from './game/engine';
import { LobbyEmoteId } from './game/entities';
import { getRankTierFromPoints } from './game/rules';
import { loadProgress, loadSettings, saveProgress, saveSettings } from './game/storage';
import { GameMode, GameSettings, HudSnapshot, MatchSummary, PlayerProgress, TimeOfDay, WeatherType } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FreeFireNepalEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [mode, setMode] = useState<GameMode>('br');
  const [squadSize, setSquadSize] = useState<1 | 2 | 4>(1);
  const [activeEmote, setActiveEmote] = useState<LobbyEmoteId>('idle');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(null);
  const [hudEditorOpen, setHudEditorOpen] = useState(false);
  const [highwayOpen, setHighwayOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('highway') === '1';
  });
  const [queueState, setQueueState] = useState<{ mode: GameMode; filled: number; total: number; seconds: number } | null>(null);
  const queueTimerRef = useRef<number | null>(null);
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const p = new URLSearchParams(window.location.search);
    return p.get('autostart') !== '1' && p.get('highway') !== '1';
  });

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    if (!showSplash) return;
    const t = window.setTimeout(() => setShowSplash(false), 1150);
    return () => window.clearTimeout(t);
  }, [showSplash]);

  useEffect(() => {
    if (highwayOpen) return;
    const container = mountRef.current;
    if (!container) return;

    const engine = new FreeFireNepalEngine(container, settingsRef.current, progressRef.current.bestKills, {
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: (endSummary) => {
        setSummary(endSummary);
        setProgress((prev) => {
          const isClash = endSummary.mode === 'clash';
          const rankedActive = settingsRef.current.rankedMode && (endSummary.mode === 'br' || isClash);
          const next: PlayerProgress = {
            ...prev,
            gold: prev.gold + endSummary.goldEarned,
            diamonds: prev.diamonds + (endSummary.victory ? 20 : endSummary.kills >= 3 ? 5 : 0),
            xp: prev.xp + (endSummary.xpEarned || 0),
            rankPoints: rankedActive && !isClash ? Math.max(0, prev.rankPoints + endSummary.rankDelta) : prev.rankPoints,
            csRankPoints: rankedActive && isClash ? Math.max(0, prev.csRankPoints + endSummary.rankDelta) : prev.csRankPoints,
            bestKills: Math.max(prev.bestKills, endSummary.kills),
            matchesPlayed: prev.matchesPlayed + 1,
            victories: prev.victories + (endSummary.victory ? 1 : 0),
          };
          saveProgress(next);
          return next;
        });
      },
      onMissionEvent: (metric, amount) => {
        setProgress((prev) => {
          const cur = prev.missions.progress[metric] || 0;
          const next: PlayerProgress = {
            ...prev,
            missions: {
              ...prev.missions,
              progress: {
                ...prev.missions.progress,
                [metric]: cur + amount,
              },
            },
          };
          saveProgress(next);
          return next;
        });
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1, ?mode=br|clash|lonewolf|training, ?tod=night, ?weather=rain, ?touch=1
    const params = new URLSearchParams(window.location.search);
    const todParam = params.get('tod');
    const weatherParam = params.get('weather');
    const touchParam = params.get('touch');
    if (todParam || weatherParam || touchParam === '1') {
      const validTods: TimeOfDay[] = ['morning', 'noon', 'golden', 'monsoon', 'night'];
      const validWeathers: WeatherType[] = ['clear', 'fog', 'snow', 'rain'];
      const patched: GameSettings = {
        ...settingsRef.current,
        ...(todParam && validTods.includes(todParam as TimeOfDay) ? { timeOfDay: todParam as TimeOfDay } : {}),
        ...(weatherParam && validWeathers.includes(weatherParam as WeatherType)
          ? { weather: weatherParam as WeatherType }
          : {}),
        ...(touchParam === '1' ? { touchControls: 'always' as const } : {}),
      };
      settingsRef.current = patched;
      setSettings(patched);
      engine.applySettings(patched);
    }
    if (params.get('autostart') === '1') {
      const m = params.get('mode');
      const startMode: GameMode =
        m === 'clash'
          ? 'clash'
          : m === 'lonewolf'
          ? 'lonewolf'
          : m === 'training'
          ? 'training'
          : m === 'custom'
          ? 'custom'
          : 'br';
      setMode(startMode);
      engine.startMatch(startMode);
    }

    return () => {
      if (queueTimerRef.current !== null) window.clearInterval(queueTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [highwayOpen]);

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  const handleClaimMission = (missionId: string) => {
    const def = MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    setProgress((prev) => {
      if (prev.missions.claimed.includes(missionId)) return prev;
      const next: PlayerProgress = {
        ...prev,
        gold: prev.gold + def.rewardGold,
        diamonds: prev.diamonds + def.rewardDiamonds,
        missions: {
          ...prev.missions,
          claimed: [...prev.missions.claimed, missionId],
        },
      };
      saveProgress(next);
      return next;
    });
  };

  const cancelQueue = () => {
    if (queueTimerRef.current !== null) {
      window.clearInterval(queueTimerRef.current);
      queueTimerRef.current = null;
    }
    setQueueState(null);
  };

  const launchMatch = (m: GameMode) => {
    cancelQueue();
    setSummary(null);
    setDrawerTab(null);
    setHudEditorOpen(false);
    engineRef.current?.startMatch(m);
  };

  const handleDeploy = (overrideMode?: GameMode) => {
    const m = overrideMode || mode;
    // Training and Custom Room deploy immediately; BR/Clash/LoneWolf run brief hybrid matchmaking queue with AI backfill
    if (overrideMode || m === 'training' || m === 'custom') {
      launchMatch(m);
      return;
    }
    cancelQueue();
    const total = m === 'lonewolf' ? 2 : m === 'clash' ? 8 : 12;
    let filled = 1;
    let ticks = 0;
    setQueueState({ mode: m, filled, total, seconds: 0 });
    queueTimerRef.current = window.setInterval(() => {
      ticks += 1;
      filled = Math.min(total, filled + Math.ceil(total / 4));
      setQueueState({ mode: m, filled, total, seconds: +(ticks * 0.45).toFixed(1) });
      if (ticks >= 4) {
        launchMatch(m);
      }
    }, 450);
  };

  const phase = hud?.phase || 'title';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1118]">
      {/* Isolated WebGL Canvas Container (never re-mounted on React HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen — Free Fire 3D Character Lobby */}
      {phase === 'title' && !drawerTab && !hudEditorOpen && (
        <TitleOverlay
          mode={mode}
          onSelectMode={setMode}
          squadSize={squadSize}
          onSelectSquadSize={(sz) => {
            setSquadSize(sz);
            engineRef.current?.setSquadSize(sz);
          }}
          activeEmote={activeEmote}
          onSelectEmote={(em) => {
            setActiveEmote(em);
            engineRef.current?.setLobbyEmote(em);
          }}
          onDeploy={() => handleDeploy()}
          onOpenDrawer={(tab) => setDrawerTab(tab)}
          onOpenHudEditor={() => setHudEditorOpen(true)}
          muted={settings.muted}
          onToggleMute={() => handleUpdateSettings({ ...settings, muted: !settings.muted })}
          selectedHeroId={settings.selectedHeroId}
          vBadge={settings.vBadge}
          progress={progress}
          displayName={settings.displayName}
          onChangeDisplayName={(name) => handleUpdateSettings({ ...settings, displayName: name })}
          profilePhotoDataUrl={settings.profilePhotoDataUrl}
          rankedMode={settings.rankedMode}
          onToggleRanked={() => handleUpdateSettings({ ...settings, rankedMode: !settings.rankedMode })}
          onOpenHighwayShowcase={() => setHighwayOpen(true)}
        />
      )}

      {/* Hybrid Matchmaking Queue Overlay (Real Player Queue + Auto AI Bot Backfill) */}
      {queueState && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="hud-panel rounded-xl w-full max-w-sm p-6 text-center border border-amber-400/50">
            <div className="text-[10px] font-mono-hud uppercase tracking-widest text-amber-300 mb-1">
              Kathmandu Edge · {settings.rankedMode ? 'Ranked' : 'Casual'} Queue
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white tracking-wide uppercase mb-1">
              Matchmaking
            </h2>
            <p className="text-xs text-slate-300 mb-4">
              {getRankTierFromPoints(queueState.mode === 'clash' ? progress.csRankPoints : progress.rankPoints).tier} Bracket ·{' '}
              AI Bot Backfill Active
            </p>
            <div className="h-2 rounded-full bg-black/60 border border-white/15 overflow-hidden mb-2">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${(queueState.filled / queueState.total) * 100}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono-hud text-slate-300 mb-5">
              <span>Slots {queueState.filled}/{queueState.total}</span>
              <span>{queueState.seconds.toFixed(1)}s</span>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => launchMatch(queueState.mode)}
                className="flex-1 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase cursor-pointer"
              >
                Enter Match
              </button>
              <button
                type="button"
                onClick={cancelQueue}
                className="px-4 py-2.5 rounded-md hud-btn text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && hud && !hudEditorOpen && !drawerTab && (
        <GameHud
          snap={hud}
          layout={settings.hudPresets[settings.activeHudPreset]}
          hudScale={settings.hudScale}
          touchControls={settings.touchControls}
          selectedHeroId={settings.selectedHeroId}
          muted={settings.muted}
          onToggleMute={() => handleUpdateSettings({ ...settings, muted: !settings.muted })}
          onPause={() => engineRef.current?.pause()}
          onOpenHudEditor={() => {
            engineRef.current?.pause();
            setHudEditorOpen(true);
          }}
          onFireHeld={(held) => engineRef.current?.setButtonFire(held)}
          onVirtualMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onAction={(a) => engineRef.current?.triggerAction(a)}
          onBuyClash={(w) => engineRef.current?.buyClashWeapon(w)}
          onBuyClashSupply={(item) => engineRef.current?.buyClashSupply(item)}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !hudEditorOpen && !drawerTab && (
        <PauseModal
          onResume={() => engineRef.current?.resume()}
          onRestart={() => handleDeploy(mode)}
          onOpenHudEditor={() => setHudEditorOpen(true)}
          onOpenSettings={() => setDrawerTab('settings')}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Victory / Eliminated Outcome Modal */}
      {phase === 'gameover' && summary && !hudEditorOpen && !drawerTab && (
        <OutcomeModal
          summary={summary}
          vBadge={settings.vBadge}
          onPlayAgain={() => handleDeploy(mode)}
          onTitle={() => {
            setSummary(null);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* Drag-and-Drop HUD Editor */}
      {hudEditorOpen && (
        <HudEditor
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setHudEditorOpen(false)}
        />
      )}

      {/* Lobby / Settings / Heroes / Missions / Architecture Drawer */}
      {drawerTab && (
        <LobbyDrawers
          tab={drawerTab}
          onChangeTab={setDrawerTab}
          onClose={() => setDrawerTab(null)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          progress={progress}
          onClaimMission={handleClaimMission}
        />
      )}

      {/* Standalone Procedural PBR Nepali Highway Showcase */}
      {highwayOpen && (
        <HighwayShowcaseModal onClose={() => setHighwayOpen(false)} />
      )}

      {/* Branded Loading Screen Splash */}
      {showSplash && (
        <div
          onClick={() => setShowSplash(false)}
          className="fixed inset-0 z-50 bg-[#070d16] flex flex-col items-center justify-center cursor-pointer select-none"
        >
          <svg width="58" height="70" viewBox="0 0 68 82" aria-label="Nepal Flag" className="mb-4 drop-shadow-[0_0_18px_rgba(220,20,60,0.55)]">
            <rect x="6" y="4" width="4" height="76" rx="2" fill="#d97706" />
            <polygon points="10,8 54,32 26,32 60,64 10,64" fill="#dc143c" stroke="#003893" strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="23" cy="24" r="4.8" fill="#ffffff" />
            <circle cx="23" cy="22.4" r="4.1" fill="#dc143c" />
            <circle cx="23" cy="25.2" r="1.9" fill="#ffffff" />
            <circle cx="24" cy="50" r="5.6" fill="#ffffff" />
          </svg>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-widest text-white uppercase">
            Nepal <span className="text-amber-400">Free Fire</span>
          </h1>
          <p className="mt-2 text-xs font-mono-hud tracking-[0.2em] uppercase text-amber-300/90">
            Nepal Free Fire - Made by Anup Pariyar
          </p>
          <div className="mt-6 w-52 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-red-500 via-amber-400 to-sky-400 w-4/5 animate-pulse" />
          </div>
        </div>
      )}
    </div>
  );
}
