import { MatchSummary } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenHudEditor: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onOpenHudEditor, onOpenSettings, onTitle }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div className="hud-panel rounded-xl w-full max-w-sm p-6 text-center">
        <h2 className="font-display text-3xl font-extrabold tracking-wide text-white mb-1">Paused</h2>
        <p className="text-xs text-slate-400 mb-5">Nepal Battleground</p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onOpenHudEditor}
            className="w-full py-2 rounded-md hud-btn text-slate-100 font-semibold text-xs cursor-pointer"
          >
            HUD & Sensitivity Editor
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2 rounded-md hud-btn text-slate-100 font-semibold text-xs cursor-pointer"
          >
            Graphics & Weather
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2 rounded-md hud-btn text-slate-100 font-semibold text-xs cursor-pointer"
          >
            Restart Match
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 rounded-md border border-white/15 hover:bg-white/10 text-slate-300 text-xs cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface OutcomeModalProps {
  summary: MatchSummary;
  vBadge?: boolean;
  onPlayAgain: () => void;
  onTitle: () => void;
}

export function OutcomeModal({ summary, vBadge, onPlayAgain, onTitle }: OutcomeModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="hud-panel rounded-xl w-full max-w-md p-7 text-center border border-amber-500/35">
        {summary.victory && (
          <div className="flex flex-col items-center mb-3">
            {/* Animated waving Nepal Double-Pennant National Flag SVG */}
            <div className="flex items-end gap-2">
              <svg
                width="68"
                height="82"
                viewBox="0 0 68 82"
                aria-label="Nepal National Flag"
                className="drop-shadow-[0_0_14px_rgba(220,20,60,0.45)]"
              >
                <rect x="6" y="4" width="4" height="76" rx="2" fill="#d97706" />
                <circle cx="8" cy="4" r="3" fill="#fde047" />
                <g>
                  <animateTransform
                    attributeName="transform"
                    type="skewY"
                    values="0;2.5;0;-2.2;0"
                    dur="2.4s"
                    repeatCount="indefinite"
                  />
                  <polygon
                    points="10,8 54,32 26,32 60,64 10,64"
                    fill="#dc143c"
                    stroke="#003893"
                    strokeWidth="3.2"
                    strokeLinejoin="round"
                  />
                  {/* Upper Moon */}
                  <circle cx="23" cy="24" r="5" fill="#ffffff" />
                  <circle cx="23" cy="22.4" r="4.3" fill="#dc143c" />
                  <circle cx="23" cy="25.2" r="2" fill="#ffffff" />
                  {/* Lower 12-ray Sun */}
                  <circle cx="24" cy="50" r="6" fill="#ffffff" />
                  <circle cx="24" cy="50" r="8.2" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeDasharray="1.8 2.45" />
                </g>
              </svg>
            </div>
            <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-gradient-to-r from-red-700/80 via-amber-500/80 to-blue-800/80 border border-amber-200/60 text-[10px] font-bold tracking-widest uppercase text-white">
              <span>Salute Nepal</span>
              {vBadge && (
                <span className="px-1 rounded bg-amber-300 text-slate-950 font-black">V</span>
              )}
            </div>
          </div>
        )}
        <div className="text-xs font-mono-hud text-slate-400 mb-1">
          RANK #{summary.placement} / {summary.totalPlayers} · {summary.mode.toUpperCase()}
        </div>
        <h2
          className={`font-display text-5xl font-extrabold tracking-wide mb-5 ${
            summary.victory ? 'text-amber-400' : 'text-red-400'
          }`}
        >
          {summary.victory ? 'BOOYAH!' : 'ELIMINATED'}
        </h2>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">KILLS</div>
            <div className="font-mono-hud text-2xl font-bold text-white">{summary.kills}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">HEADSHOTS</div>
            <div className="font-mono-hud text-2xl font-bold text-red-400">{summary.headshots}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">DAMAGE</div>
            <div className="font-mono-hud text-2xl font-bold text-amber-300">{summary.damageDealt}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-mono-hud text-slate-300 mb-6">
          <span>Best Kills: {summary.bestKills}</span>
          <span>Time: {Math.round(summary.survivalTime)}s</span>
          <span className="text-amber-400">+{summary.goldEarned} Gold</span>
          <span className="text-sky-300">+{summary.xpEarned} XP</span>
          <span className={summary.rankDelta >= 0 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
            {summary.rankDelta >= 0 ? `+${summary.rankDelta}` : summary.rankDelta} RP
          </span>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="px-5 py-3 rounded-md hud-btn text-slate-100 text-sm font-semibold cursor-pointer"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
