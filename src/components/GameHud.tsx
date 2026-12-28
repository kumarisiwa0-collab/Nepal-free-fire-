import { useEffect, useRef, useState } from 'react';
import { Crosshair, Heart, Pause, Shield, Volume2, VolumeX } from 'lucide-react';
import { HEROES, WEAPONS } from '../game/data';
import { normalizeVirtualStick } from '../game/rules';
import { HudControlId, HudControlLayout, HudSnapshot, TouchControlsMode, WeaponId } from '../game/types';
import { MinimapCanvas } from './MinimapCanvas';

interface GameHudProps {
  snap: HudSnapshot;
  layout: HudControlLayout[];
  hudScale?: number;
  touchControls?: TouchControlsMode;
  selectedHeroId: string;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenHudEditor: () => void;
  onFireHeld: (held: boolean) => void;
  onVirtualMove?: (x: number, y: number) => void;
  onLookDelta?: (dx: number, dy: number) => void;
  onAction: (
    action:
      | 'jump'
      | 'crouch'
      | 'prone'
      | 'reload'
      | 'wall'
      | 'grenade'
      | 'medkit'
      | 'inhaler'
      | 'skill'
      | 'ads'
      | 'sprint'
      | 'interact'
      | 'slot0'
      | 'slot1'
      | 'slot2'
      | 'flick180'
  ) => void;
  onBuyClash: (weaponId: WeaponId) => void;
  onBuyClashSupply?: (item: 'wall' | 'grenade' | 'armor') => void;
}

export function GameHud({
  snap,
  layout,
  hudScale = 1.0,
  touchControls = 'auto',
  selectedHeroId,
  muted,
  onToggleMute,
  onPause,
  onOpenHudEditor,
  onFireHeld,
  onVirtualMove,
  onLookDelta,
  onAction,
  onBuyClash,
  onBuyClashSupply,
}: GameHudProps) {
  const hero = HEROES.find((h) => h.id === selectedHeroId) || HEROES[0];
  const activeSlotObj = snap.slots[snap.activeSlot] || snap.slots[0];
  const activeWeapon = activeSlotObj ? WEAPONS[activeSlotObj.weaponId] : WEAPONS.m4_mustang;

  const [isTouchViewport, setIsTouchViewport] = useState(false);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const check = () => {
      const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
      setIsTouchViewport(Boolean(coarse || window.innerWidth <= 900));
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const showTouch =
    touchControls === 'always' || (touchControls === 'auto' && isTouchViewport);

  const stickMaxRadius = 42;

  const resetStick = () => {
    stickPointerId.current = null;
    setStickKnob({ x: 0, y: 0 });
    onVirtualMove?.(0, 0);
  };

  const getStyle = (id: HudControlId) => {
    const cfg = layout.find((c) => c.id === id);
    if (!cfg) return { display: 'none' };
    let x = cfg.x;
    let y = cfg.y;
    // Keep left-side utility buttons clear of the virtual movement thumbstick when touch mode is active
    if (showTouch) {
      if (id === 'medkit') {
        x = Math.max(x, 19);
        y = Math.min(y, 74);
      } else if (id === 'inhaler') {
        x = Math.max(x, 19);
        y = Math.min(y, 88);
      } else if (id === 'wall') {
        x = Math.max(x, 26);
        y = Math.min(y, 74);
      } else if (id === 'grenade') {
        x = Math.max(x, 26);
        y = Math.min(y, 88);
      } else if (id === 'skill') {
        x = Math.max(x, 33);
        y = Math.min(y, 81);
      } else if (id === 'sprint') {
        x = Math.max(x, 8);
        y = Math.min(y, 58);
      } else if (isTouchViewport && id === 'minimap') {
        x = Math.max(x, 11);
        y = Math.max(y, 20);
      } else if (isTouchViewport && id === 'weapons') {
        x = Math.min(x, 76);
        y = Math.max(y, 20);
      } else if (isTouchViewport && id === 'match_stats') {
        x = Math.min(x, 80);
        y = Math.max(y, 8);
      }
    }
    const mobileScale = isTouchViewport && (id === 'minimap' || id === 'weapons') ? 0.82 : 1;
    return {
      position: 'fixed' as const,
      left: `${x}%`,
      top: `${y}%`,
      opacity: cfg.opacity,
      transform: `translate(-50%, -50%) scale(${cfg.scale * hudScale * mobileScale})`,
      transformOrigin: 'center center',
      zIndex: 10,
    };
  };

  const lowHp = snap.hp < 65;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Peripheral vignette when outside Himalayan Blizzard or low HP */}
      {(!snap.inZone || lowHp) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: !snap.inZone
              ? 'inset 0 0 110px rgba(6, 182, 212, 0.55)'
              : 'inset 0 0 95px rgba(220, 38, 38, 0.5)',
          }}
        />
      )}

      {/* ADS Sniper / Tactical Scope Overlay */}
      {snap.isAds && activeWeapon.category === 'SNIPER' && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-[380px] h-[380px] rounded-full border-2 border-slate-950/90"
            style={{
              boxShadow: '0 0 0 1200px rgba(4, 7, 12, 0.86), inset 0 0 24px rgba(0,0,0,0.65)',
            }}
          >
            <div className="relative w-full h-full">
              <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-amber-300/80" />
              <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-amber-300/80" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500" />
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-[10px] font-mono-hud text-amber-300">
                THERMAL 4X
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Exact (0,0) Center Crosshair + Tactile Hit-Marker */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        {!(snap.isAds && activeWeapon.category === 'SNIPER') && (
          <div className="relative w-7 h-7 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
            <div className="absolute top-0 w-[2px] h-2 bg-white/90" />
            <div className="absolute bottom-0 w-[2px] h-2 bg-white/90" />
            <div className="absolute left-0 h-[2px] w-2 bg-white/90" />
            <div className="absolute right-0 h-[2px] w-2 bg-white/90" />
          </div>
        )}
        {snap.hitMarker !== 'none' && (
          <svg
            viewBox="0 0 36 36"
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 ${
              snap.hitMarker === 'head' || snap.hitMarker === 'kill' ? 'text-red-500' : 'text-white'
            }`}
            aria-hidden="true"
          >
            <path d="M8 8 L14 14 M28 8 L22 14 M8 28 L14 22 M28 28 L22 22" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        )}
      </div>

      {/* Floating Free Fire Damage Popups (White body / Enlarged Red-Gold headshot / Yellow armor break) */}
      {snap.damagePopups.map((p) => (
        <div
          key={p.id}
          className="damage-popup fixed pointer-events-none font-display font-extrabold tracking-tight hud-text-shadow"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            fontSize: p.kind === 'headshot' ? '32px' : p.kind === 'armor' ? '22px' : '20px',
            color:
              p.kind === 'headshot'
                ? '#ef4444'
                : p.kind === 'armor'
                ? '#facc15'
                : p.kind === 'heal'
                ? '#4ade80'
                : '#ffffff',
          }}
        >
          {p.kind === 'heal' ? `+${p.amount}` : p.amount}
        </div>
      ))}

      {/* Localized Nepali Hit-Reaction Dialogue Arbiter Subtitles (Romanized + Devanagari) */}
      {snap.dialogueBarks.length > 0 && (
        <div className="fixed left-1/2 bottom-24 -translate-x-1/2 pointer-events-none flex flex-col items-center gap-1">
          {snap.dialogueBarks.map((b) => (
            <div
              key={b.id}
              className="px-3 py-1 rounded bg-black/75 border border-amber-400/50 text-xs font-semibold text-amber-200 shadow-lg"
            >
              <span className="text-slate-400 mr-1.5 font-mono-hud">{b.speaker}:</span>
              <span className="text-white">{b.romanized}</span>
              <span className="ml-1.5 text-amber-400">({b.devanagari})</span>
            </div>
          ))}
        </div>
      )}

      {/* Kill Feed (quiet compact stack top-left below minimap) */}
      {snap.killFeed.length > 0 && (
        <div className="fixed left-4 top-[198px] flex flex-col gap-1 pointer-events-none">
          {snap.killFeed.map((kf) => (
            <div key={kf.id} className="px-2.5 py-1 rounded text-[11px] font-mono-hud bg-black/60 text-slate-100 border border-white/10">
              <span className="text-amber-400 font-semibold">{kf.killer}</span>
              <span className="mx-1.5 text-slate-400">{kf.weapon}</span>
              <span className={kf.headshot ? 'text-red-400 font-bold' : 'text-slate-200'}>
                {kf.victim}
                {kf.headshot ? ' · HS' : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* MINI-MAP */}
      <div style={getStyle('minimap')} className="pointer-events-none flex flex-col items-center gap-1">
        <MinimapCanvas snap={snap} size={136} />
        <div className="px-2 py-0.5 rounded bg-black/55 text-[10px] font-mono-hud text-slate-100 whitespace-nowrap">
          {snap.currentBiome} · {Math.round(snap.playerY)}m
        </div>
      </div>

      {/* MATCH INFO + COMPACT UTILITY BUTTONS */}
      <div style={getStyle('match_stats')} className="pointer-events-auto flex items-center gap-2">
        <div className="hud-panel rounded px-3 py-1.5 flex items-center gap-4 text-xs font-mono-hud whitespace-nowrap">
          {snap.mode === 'clash' || snap.mode === 'lonewolf' ? (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-sky-400 font-bold">YOU {snap.clashPlayerWins}</span>
              <span className="text-slate-400">-</span>
              <span className="text-red-400 font-bold">
                {snap.clashEnemyWins} {snap.mode === 'lonewolf' ? 'RIVAL' : 'FOE'}
              </span>
              <span className="text-amber-300/90 ml-1">R{snap.clashRound}</span>
            </div>
          ) : snap.mode === 'training' ? (
            <div className="flex items-center gap-3">
              <div>
                <span className="text-slate-400 mr-1">DPS</span>
                <span className="text-amber-400 font-bold">{snap.dps}</span>
              </div>
              <div>
                <span className="text-slate-400 mr-1">DMG</span>
                <span className="text-white font-bold">{snap.damageDealt}</span>
              </div>
            </div>
          ) : (
            <>
              <div>
                <span className="text-slate-400 mr-1">ALIVE</span>
                <span className="text-white font-bold">{snap.alive}</span>
              </div>
              <div>
                <span className="text-slate-400 mr-1">KILLS</span>
                <span className="text-amber-400 font-bold">{snap.kills}</span>
              </div>
              <div>
                <span className="text-cyan-300 mr-1">Z{snap.zonePhase}</span>
                <span className="text-white font-bold">{snap.zoneTimer}s</span>
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle Mute"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="hud-btn w-8 h-8 rounded flex items-center justify-center text-slate-200 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Open HUD Editor"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenHudEditor();
          }}
          className="hud-btn px-2 h-8 rounded text-[11px] font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
        >
          HUD
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause Game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="hud-btn w-8 h-8 rounded flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* VITALS: HP, EP, Vest Armor */}
      <div style={getStyle('vitals')} className="pointer-events-none flex flex-col gap-1 w-64">
        <div className="flex items-center justify-between text-[11px] font-mono-hud hud-text-shadow">
          <div className="flex items-center gap-1.5 text-amber-300">
            <Shield className="w-3.5 h-3.5" />
            <span>LV{snap.armorLevel} · {snap.armorHp}</span>
          </div>
          <div className="text-amber-400 font-semibold">EP {snap.ep}/{snap.maxEp}</div>
          <div className={lowHp ? 'text-red-400 font-bold' : 'text-white font-bold'}>
            HP {snap.hp}/{snap.maxHp}
          </div>
        </div>
        {/* EP thin bar */}
        <div className="h-1.5 rounded-full bg-black/65 overflow-hidden border border-white/10">
          <div className="h-full bg-amber-400 transition-transform origin-left" style={{ transform: `scaleX(${Math.max(0, snap.ep / snap.maxEp)})` }} />
        </div>
        {/* HP bar */}
        <div className="h-3 rounded-full bg-black/70 overflow-hidden border border-white/20">
          <div
            className={`h-full transition-transform origin-left ${lowHp ? 'bg-red-500' : 'bg-emerald-500'}`}
            style={{ transform: `scaleX(${Math.max(0, snap.hp / snap.maxHp)})` }}
          />
        </div>
        {snap.stance === 'vehicle' && (
          <div className="text-center text-xs font-mono-hud text-amber-300 hud-text-shadow mt-0.5">
            {snap.vehicleName} · {snap.vehicleSpeed} km/h · FUEL {snap.vehicleFuel}%
          </div>
        )}
        {snap.peekLean !== 0 && snap.stance !== 'vehicle' && (
          <div className="text-center text-[10px] font-mono-hud text-sky-300 hud-text-shadow">
            PEEK {snap.peekLean < 0 ? 'LEFT [K]' : 'RIGHT [L]'}
          </div>
        )}
        {snap.stance === 'parachute' && (
          <div className="text-center text-xs font-mono-hud text-sky-300 hud-text-shadow mt-0.5">
            PARACHUTING · {Math.round(snap.parachuteAlt)}m
          </div>
        )}
        {snap.stance === 'plane' && (
          <div className="text-center text-xs font-mono-hud text-amber-300 hud-text-shadow mt-0.5">
            C-130 NEPAL AIR · {Math.round(snap.playerY)}m
          </div>
        )}
        {snap.inWater && snap.stance !== 'vehicle' && snap.stance !== 'plane' && (
          <div className="text-center text-[10px] font-mono-hud text-cyan-300 hud-text-shadow">
            WADING · {snap.waterDepth.toFixed(1)}m
          </div>
        )}
      </div>

      {/* BATTLE ROYALE PLANE EJECT PROMPT */}
      {snap.stance === 'plane' && (
        <div className="fixed left-1/2 bottom-32 -translate-x-1/2 pointer-events-auto flex flex-col items-center gap-1.5">
          <div className="px-3 py-1 rounded bg-black/60 border border-white/15 text-[11px] font-mono-hud text-slate-200">
            FLYING OVER NEPAL · CHOOSE YOUR DROP ZONE
          </div>
          <button
            type="button"
            data-eject="true"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onAction('jump');
            }}
            className="px-6 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-display text-xl font-extrabold tracking-widest uppercase shadow-xl border border-amber-200/80 cursor-pointer"
          >
            [SPACE / E] Jump From Plane
          </button>
        </div>
      )}

      {/* WEAPON SLOTS */}
      <div style={getStyle('weapons')} className="pointer-events-auto flex items-center gap-1.5">
        {snap.slots.map((s, idx) => {
          const def = WEAPONS[s.weaponId];
          const active = idx === snap.activeSlot;
          return (
            <button
              key={`${s.weaponId}_${idx}`}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onAction(idx === 0 ? 'slot0' : idx === 1 ? 'slot1' : 'slot2');
              }}
              className={`px-2.5 py-1.5 rounded text-left cursor-pointer border transition-colors ${
                active
                  ? 'bg-amber-500/90 text-slate-950 border-amber-300'
                  : 'hud-panel text-slate-100 border-white/15 hover:border-amber-400/50'
              }`}
            >
              <div className="text-[10px] font-bold leading-none whitespace-nowrap">
                [{idx + 1}] {def.name}
              </div>
              <div className={`text-[10px] font-mono-hud mt-0.5 ${active ? 'text-slate-900' : 'text-slate-300'}`}>
                {def.category === 'MELEE' || def.category === 'BROOM' ? def.category : `${s.ammo}/${s.reserve}`}
              </div>
            </button>
          );
        })}
      </div>

      {/* CONTEXTUAL INTERACT PROMPT */}
      {snap.contextPrompt && (
        <div style={getStyle('interact')} className="pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onAction('interact');
            }}
            className="px-4 py-2 rounded-md bg-amber-500 text-slate-950 font-semibold text-xs tracking-wide shadow-lg cursor-pointer whitespace-nowrap"
          >
            {snap.contextPrompt}
          </button>
        </div>
      )}

      {/* TACTICAL ACTION BUTTONS (customizable positions/scales/opacities) */}
      <button
        type="button"
        tabIndex={-1}
        style={getStyle('fire')}
        aria-label="Fire"
        onMouseDown={() => onFireHeld(true)}
        onMouseUp={() => onFireHeld(false)}
        onMouseLeave={() => onFireHeld(false)}
        onTouchStart={() => onFireHeld(true)}
        onTouchEnd={() => onFireHeld(false)}
        className="pointer-events-auto w-16 h-16 rounded-full bg-red-600/80 border-2 border-red-300/80 text-white font-display font-bold text-sm flex flex-col items-center justify-center shadow-lg cursor-pointer active:scale-95"
      >
        <Crosshair className="w-6 h-6" />
        <span className="text-[10px] leading-none mt-0.5">FIRE</span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('ads')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('ads');
        }}
        className={`pointer-events-auto w-12 h-12 rounded-full text-[10px] font-bold flex items-center justify-center cursor-pointer ${
          snap.isAds ? 'bg-amber-500 text-slate-950 border-2 border-amber-200' : 'hud-btn text-white'
        }`}
      >
        ADS
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('jump')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('jump');
        }}
        className="pointer-events-auto hud-btn w-11 h-11 rounded-full text-[10px] font-bold text-white cursor-pointer"
      >
        JUMP
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('crouch')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('crouch');
        }}
        className={`pointer-events-auto w-11 h-11 rounded-full text-[10px] font-bold cursor-pointer ${
          snap.stance === 'crouch' ? 'bg-amber-500 text-slate-950' : 'hud-btn text-white'
        }`}
      >
        [C]
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('prone')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('prone');
        }}
        className={`pointer-events-auto w-10 h-10 rounded-full text-[10px] font-bold cursor-pointer ${
          snap.stance === 'prone' ? 'bg-amber-500 text-slate-950' : 'hud-btn text-white'
        }`}
      >
        [Z]
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('reload')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('reload');
        }}
        className="pointer-events-auto hud-btn w-11 h-11 rounded-full text-[10px] font-bold text-amber-300 cursor-pointer"
      >
        {snap.reloading ? `${Math.round(snap.reloadProgress * 100)}%` : 'R'}
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('wall')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('wall');
        }}
        className="pointer-events-auto w-12 h-12 rounded-lg hud-btn border-cyan-400/60 text-cyan-200 flex flex-col items-center justify-center cursor-pointer"
      >
        <span className="text-[10px] font-bold">[Q]</span>
        <span className="text-[10px] font-mono-hud">{snap.walls}</span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('grenade')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('grenade');
        }}
        className="pointer-events-auto w-11 h-11 rounded-lg hud-btn text-orange-300 flex flex-col items-center justify-center cursor-pointer"
      >
        <span className="text-[10px] font-bold">[G]</span>
        <span className="text-[10px] font-mono-hud">{snap.grenades}</span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('medkit')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('medkit');
        }}
        className="pointer-events-auto w-11 h-11 rounded-lg hud-btn text-emerald-300 flex flex-col items-center justify-center cursor-pointer"
      >
        <Heart className="w-3.5 h-3.5" />
        <span className="text-[10px] font-mono-hud">{snap.medkits}</span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('inhaler')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('inhaler');
        }}
        className="pointer-events-auto w-10 h-10 rounded-lg hud-btn text-amber-200 flex flex-col items-center justify-center cursor-pointer"
      >
        <span className="text-[9px] font-bold">EP</span>
        <span className="text-[10px] font-mono-hud">{snap.inhalers}</span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('skill')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('skill');
        }}
        className={`pointer-events-auto w-12 h-12 rounded-full flex flex-col items-center justify-center text-[9px] font-bold cursor-pointer border ${
          snap.skillCooldown > 0
            ? 'bg-slate-900/80 border-white/20 text-slate-400'
            : snap.skillActive
            ? 'bg-amber-500 border-amber-200 text-slate-950'
            : 'hud-btn border-amber-400/70 text-amber-300'
        }`}
        title={hero.activeSkill.name}
      >
        <span>[F]</span>
        <span className="font-mono-hud">
          {snap.skillCooldown > 0 ? `${Math.ceil(snap.skillCooldown)}s` : 'SKILL'}
        </span>
      </button>

      <button
        type="button"
        tabIndex={-1}
        style={getStyle('sprint')}
        onClick={(e) => {
          e.currentTarget.blur();
          onAction('sprint');
        }}
        className={`pointer-events-auto w-10 h-10 rounded-full text-[9px] font-bold cursor-pointer ${
          snap.isSprinting ? 'bg-amber-500 text-slate-950' : 'hud-btn text-slate-200'
        }`}
      >
        RUN
      </button>

      {/* Clash Squad Buy Phase + 5-Second Spawn Lock Box Notice */}
      {snap.mode === 'clash' && snap.clashBuyPhase > 0 && (
        <div className="fixed top-[62px] left-1/2 md:left-[44%] -translate-x-1/2 pointer-events-auto hud-panel rounded-md px-3 py-2 flex flex-col items-center gap-1.5 max-w-[92vw] md:max-w-[60vw] border border-amber-400/55">
          <div className="text-xs font-mono-hud text-amber-300 font-bold">
            SPAWN LOCKED · {Math.ceil(snap.clashBuyPhase)}s · CREDITS ${snap.clashCredits}
          </div>
          <div className="flex flex-wrap justify-center items-center gap-1.5">
            {(
              ['mp40_patan', 'ump_pokhara', 'gorkha_ak', 'scar_annapurna', 'm1887_terai', 'awm_everest', 'deagle_durbar', 'kucho'] as WeaponId[]
            ).map((wId) => {
              const w = WEAPONS[wId];
              return (
                <button
                  key={wId}
                  type="button"
                  disabled={snap.clashCredits < w.cost}
                  onClick={() => onBuyClash(wId)}
                  className="px-2 py-1 rounded text-[10px] font-semibold bg-white/10 hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {w.name} (${w.cost})
                </button>
              );
            })}
            <button
              type="button"
              disabled={snap.clashCredits < 300}
              onClick={() => onBuyClashSupply?.('wall')}
              className="px-2 py-1 rounded text-[10px] font-bold bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-400 hover:text-slate-950 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Gloo Wall +2 ($300)
            </button>
            <button
              type="button"
              disabled={snap.clashCredits < 250}
              onClick={() => onBuyClashSupply?.('grenade')}
              className="px-2 py-1 rounded text-[10px] font-bold bg-orange-500/25 border border-orange-400/50 text-orange-200 hover:bg-orange-400 hover:text-slate-950 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Grenade ($250)
            </button>
            <button
              type="button"
              disabled={snap.clashCredits < 400}
              onClick={() => onBuyClashSupply?.('armor')}
              className="px-2 py-1 rounded text-[10px] font-bold bg-violet-500/25 border border-violet-400/50 text-violet-200 hover:bg-violet-400 hover:text-slate-950 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Vest Armor ($400)
            </button>
          </div>
        </div>
      )}
      {/* Virtual Dual-Stick Android / Touch Controls */}
      {showTouch && (
        <>
          {/* Right-side drag-to-aim look pad (sits beneath action buttons so taps still fire/jump) */}
          <div
            data-touch-look="true"
            className="fixed right-0 top-[24%] w-[42%] h-[60%] pointer-events-auto touch-none select-none z-0"
            onPointerDown={(e) => {
              if (lookPointerId.current !== null) return;
              lookPointerId.current = e.pointerId;
              lookLastPos.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (lookPointerId.current !== e.pointerId) return;
              const dx = e.clientX - lookLastPos.current.x;
              const dy = e.clientY - lookLastPos.current.y;
              lookLastPos.current = { x: e.clientX, y: e.clientY };
              onLookDelta?.(dx * 1.35, dy * 1.35);
            }}
            onPointerUp={(e) => {
              if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
            }}
            onPointerCancel={(e) => {
              if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
            }}
          />

          {/* Bottom-left responsive virtual movement thumbstick */}
          <div
            data-virtual-stick="true"
            aria-label="Movement Joystick"
            className="fixed left-5 bottom-6 w-[116px] h-[116px] rounded-full pointer-events-auto touch-none select-none z-20 border border-white/25 bg-black/30 flex items-center justify-center shadow-lg"
            onPointerDown={(e) => {
              if (stickPointerId.current !== null) return;
              const rect = e.currentTarget.getBoundingClientRect();
              stickCenter.current = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              };
              stickPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const norm = normalizeVirtualStick(
                e.clientX - stickCenter.current.x,
                e.clientY - stickCenter.current.y,
                stickMaxRadius
              );
              setStickKnob({ x: norm.x * stickMaxRadius, y: norm.y * stickMaxRadius });
              onVirtualMove?.(norm.x, -norm.y);
            }}
            onPointerMove={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              const norm = normalizeVirtualStick(
                e.clientX - stickCenter.current.x,
                e.clientY - stickCenter.current.y,
                stickMaxRadius
              );
              setStickKnob({ x: norm.x * stickMaxRadius, y: norm.y * stickMaxRadius });
              onVirtualMove?.(norm.x, -norm.y);
            }}
            onPointerUp={(e) => {
              if (stickPointerId.current === e.pointerId) resetStick();
            }}
            onPointerCancel={(e) => {
              if (stickPointerId.current === e.pointerId) resetStick();
            }}
          >
            <div className="absolute inset-3 rounded-full border border-white/15 pointer-events-none" />
            <div
              className="w-11 h-11 rounded-full bg-amber-400/80 border-2 border-white/90 shadow-md pointer-events-none"
              style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
            />
          </div>
        </>
      )}
    </div>
  );
}
