import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Gauge,
  Layers,
  Radar,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_HIGHWAY_FLAGS,
  HighwayFeatureFlags,
  NepalHighwayShowcaseEngine,
} from '../game/highwayShowcase';

interface HighwayShowcaseModalProps {
  onClose: () => void;
}

type BooleanFlagKey = Exclude<keyof HighwayFeatureFlags, 'speedKmh'>;

const FEATURE_LIST: {
  key: BooleanFlagKey;
  num: string;
  label: string;
  hint: string;
}[] = [
  { key: 'proceduralNoise', num: '01', label: 'Procedural Noise', hint: 'Asphalt grain, cracks & brick' },
  { key: 'normalMap', num: '02', label: 'Normal Map', hint: 'Relief on road, wall & hood' },
  { key: 'roughnessMap', num: '03', label: 'Roughness Map', hint: 'Puddles 0.04 · tyres 0.90' },
  { key: 'ambientOcclusion', num: '04', label: 'Ambient Occlusion', hint: '1–2.5m contact shadows' },
  { key: 'hdriSky', num: '05', label: 'HDRI Sky & IBL', hint: 'Monsoon sunset dome' },
  { key: 'softShadows', num: '06', label: 'Soft Shadows', hint: 'PCF soft sun shadows' },
  { key: 'rayTracing', num: '07', label: 'Planar Reflections', hint: 'Wet-road mirror pass' },
  { key: 'emissiveLights', num: '08', label: 'Emissive Lights', hint: 'Blue hour dusk & signs' },
  { key: 'particles', num: '09', label: 'Particles', hint: 'Rain, ripples & wheel spray' },
  { key: 'volumetricLight', num: '10', label: 'Volumetric Light', hint: 'Headlight & lamp cones' },
  { key: 'motionBlur', num: '11', label: 'Motion Blur', hint: 'Radial shutter velocity' },
  { key: 'colorGrade', num: '12', label: 'Color Grade', hint: 'Filmic teal/warm & grain' },
  { key: 'waveReveal', num: '★', label: 'Wave Reveal', hint: 'Continuous scan pulse' },
];

const BASE_ONLY_FLAGS: HighwayFeatureFlags = {
  proceduralNoise: false,
  normalMap: false,
  roughnessMap: false,
  ambientOcclusion: false,
  hdriSky: false,
  softShadows: false,
  rayTracing: false,
  emissiveLights: false,
  particles: false,
  volumetricLight: false,
  motionBlur: false,
  colorGrade: false,
  waveReveal: false,
  speedKmh: 60,
};

const ALL_ON_FLAGS: HighwayFeatureFlags = {
  proceduralNoise: true,
  normalMap: true,
  roughnessMap: true,
  ambientOcclusion: true,
  hdriSky: true,
  softShadows: true,
  rayTracing: true,
  emissiveLights: true,
  particles: true,
  volumetricLight: true,
  motionBlur: true,
  colorGrade: true,
  waveReveal: false,
  speedKmh: 100,
};

export function HighwayShowcaseModal({ onClose }: HighwayShowcaseModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NepalHighwayShowcaseEngine | null>(null);
  const [flags, setFlags] = useState<HighwayFeatureFlags>(DEFAULT_HIGHWAY_FLAGS);
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new NepalHighwayShowcaseEngine(el, DEFAULT_HIGHWAY_FLAGS);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.applyFlags(flags);
  }, [flags]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const toggleFlag = (key: BooleanFlagKey) => {
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSpeed = () => {
    setFlags((prev) => ({ ...prev, speedKmh: prev.speedKmh === 60 ? 100 : 60 }));
  };

  const triggerWave = () => {
    engineRef.current?.triggerWaveReveal();
  };

  const activeCount = FEATURE_LIST.filter((f) => flags[f.key]).length;

  return (
    <div
      data-highway-modal="true"
      className="fixed inset-0 z-50 bg-[#05080d] flex items-center justify-center overflow-hidden select-none"
      role="dialog"
      aria-label="Free Fire Nepal PBR Highway Showcase"
    >
      {/* Full 16:9 WebGL2 Highway Viewport */}
      <div
        ref={mountRef}
        data-testid="highway-canvas-mount"
        className="w-full h-full max-w-[177.78vh] max-h-[56.25vw] relative"
      />

      {/* Top Left Minimal Header */}
      <div className="fixed top-3 left-3 md:top-4 md:left-4 z-20 flex flex-wrap items-center gap-2 pointer-events-auto">
        <div className="hud-panel px-3 py-1.5 rounded-md border border-amber-500/40 flex items-center gap-2.5">
          <svg width="13" height="16" viewBox="0 0 26 32" aria-label="Nepal Flag" className="shrink-0">
            <polygon points="2,2 22,14 10,14 24,29 2,29" fill="#dc143c" stroke="#003893" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="8" cy="10" r="2.2" fill="#fff" />
            <circle cx="8.5" cy="22" r="2.6" fill="#fff" />
          </svg>
          <div className="leading-tight">
            <div className="font-display text-sm font-extrabold tracking-wider text-white uppercase">
              Free Fire <span className="text-amber-400">Nepal</span>
            </div>
            <div className="text-[10px] font-mono-hud text-slate-300">
              PBR Highway Base · {flags.emissiveLights ? 'Blue Hour Dusk' : 'Monsoon Sunset'}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-speed={flags.speedKmh}
          onClick={toggleSpeed}
          aria-pressed={flags.speedKmh === 100}
          className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono-hud font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
            flags.speedKmh === 100
              ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-lg shadow-amber-900/40'
              : 'hud-btn text-slate-100 border-white/15 hover:text-amber-300'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>{flags.speedKmh} km/h{flags.speedKmh === 100 ? ' (+6° FOV)' : ''}</span>
        </button>

        <button
          type="button"
          data-wave-trigger="true"
          onClick={triggerWave}
          className="hud-btn px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 text-cyan-200 border border-cyan-400/40 hover:bg-cyan-500/20 cursor-pointer"
        >
          <Radar className="w-3.5 h-3.5" />
          <span>Wave Reveal</span>
        </button>
      </div>

      {/* Top Right Quick Actions */}
      <div className="fixed top-3 right-3 md:top-4 md:right-4 z-20 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
          aria-label={panelOpen ? 'Hide feature switches' : 'Show feature switches'}
          className="hud-btn px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 text-slate-100 border border-white/15 hover:text-amber-300 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <span>Switches ({activeCount}/{FEATURE_LIST.length})</span>
          {panelOpen && <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close highway showcase and return to lobby"
          className="hud-btn px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1 text-slate-100 border border-white/15 hover:bg-rose-600/40 hover:border-rose-400/60 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Lobby</span>
        </button>
      </div>

      {/* Collapsible Right Feature Switch Rail */}
      {panelOpen && (
        <aside
          aria-label="Procedural PBR Feature Toggles"
          className="fixed top-14 right-3 md:right-4 bottom-4 z-20 w-[248px] hud-panel rounded-lg border border-white/15 p-2.5 flex flex-col gap-2 pointer-events-auto overflow-hidden"
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-preset="all"
              onClick={() => setFlags(ALL_ON_FLAGS)}
              className="flex-1 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>All On</span>
            </button>
            <button
              type="button"
              data-preset="base"
              onClick={() => setFlags(BASE_ONLY_FLAGS)}
              className="flex-1 py-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Layers className="w-3 h-3" />
              <span>Base Only</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
            {FEATURE_LIST.map((item) => {
              const on = flags[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  data-toggle={item.key}
                  aria-pressed={on}
                  onClick={() => toggleFlag(item.key)}
                  className={`w-full text-left px-2 py-1.5 rounded border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    on
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                      : 'bg-black/35 border-white/10 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                  }`}
                >
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold truncate">
                      <span className={`font-mono-hud text-[10px] ${on ? 'text-amber-400' : 'text-slate-500'}`}>
                        {item.num}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate mt-0.5">{item.hint}</div>
                  </div>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono-hud font-bold uppercase ${
                      on ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {on ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[9.5px] font-mono-hud text-slate-400 border-t border-white/10 pt-1.5 flex items-center justify-between">
            <span>Chase cam 5.5m · 2.5m</span>
            <span>ESC to close</span>
          </div>
        </aside>
      )}

      {/* Subtle Bottom Left Legend */}
      <div className="fixed bottom-3 left-3 md:bottom-4 md:left-4 z-20 pointer-events-none hud-panel px-2.5 py-1 rounded text-[10px] font-mono-hud text-slate-200 border border-white/10">
        Nepali Tempo · 4x4 Jeep · Procedural WebGL2 (Zero External Images)
      </div>
    </div>
  );
}
