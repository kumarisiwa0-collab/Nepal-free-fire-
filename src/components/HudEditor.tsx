import React, { useRef, useState } from 'react';
import { Lock, Unlock, X } from 'lucide-react';
import { DEFAULT_HUD_PRESETS } from '../game/data';
import { clampHudControl, validateHudImportJson } from '../game/rules';
import { GameSettings, HudControlId, HudControlLayout, HudPresetId, SensitivityConfig } from '../game/types';

interface HudEditorProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export function HudEditor({ settings, onUpdateSettings, onClose }: HudEditorProps) {
  const activePreset = settings.activeHudPreset;
  const controls = settings.hudPresets[activePreset];
  const [selectedId, setSelectedId] = useState<HudControlId>('fire');
  const [tab, setTab] = useState<'layout' | 'pc_binds' | 'sensitivity'>('layout');
  const [importError, setImportError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const dragRef = useRef<{ id: HudControlId; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const selected = controls.find((c) => c.id === selectedId) || controls[0];

  const updateControls = (nextList: HudControlLayout[]) => {
    onUpdateSettings({
      ...settings,
      hudPresets: {
        ...settings.hudPresets,
        [activePreset]: nextList,
      },
    });
  };

  const patchSelected = (patch: Partial<HudControlLayout>) => {
    updateControls(controls.map((c) => (c.id === selected.id ? clampHudControl({ ...c, ...patch }) : c)));
  };

  const switchPreset = (preset: HudPresetId) => {
    onUpdateSettings({ ...settings, activeHudPreset: preset });
    setStatusMsg(`Switched to ${preset === 'claw2' ? '2-Finger' : preset === 'claw3' ? '3-Finger Claw' : '4-Finger Claw'}`);
  };

  const handleReset = () => {
    updateControls(DEFAULT_HUD_PRESETS[activePreset].map((c) => ({ ...c })));
    setStatusMsg('Reset preset to defaults');
  };

  const handleExport = () => {
    const json = JSON.stringify(controls, null, 2);
    navigator.clipboard?.writeText(json).catch(() => {});
    setImportText(json);
    setImportOpen(true);
    setImportError('');
    setStatusMsg('Preset JSON ready to copy');
  };

  const handleImport = () => {
    const parsed = validateHudImportJson(importText);
    if (!parsed) {
      setImportError('Invalid HUD JSON layout (requires array of controls with id, label, x, y, scale, opacity).');
      return;
    }
    updateControls(parsed);
    setImportError('');
    setImportOpen(false);
    setStatusMsg('Imported HUD layout');
  };

  const updateSens = (key: keyof SensitivityConfig, val: number) => {
    onUpdateSettings({
      ...settings,
      sensitivity: {
        ...settings.sensitivity,
        [key]: val,
      },
    });
  };

  const onPointerDownCtrl = (e: React.PointerEvent, ctrl: HudControlLayout) => {
    e.stopPropagation();
    setSelectedId(ctrl.id);
    if (ctrl.locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: ctrl.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: ctrl.x,
      origY: ctrl.y,
    };
  };

  const onPointerMoveCtrl = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dxPct = ((e.clientX - dragRef.current.startX) / window.innerWidth) * 100;
    const dyPct = ((e.clientY - dragRef.current.startY) / window.innerHeight) * 100;
    const id = dragRef.current.id;
    updateControls(
      controls.map((c) =>
        c.id === id
          ? clampHudControl({
              ...c,
              x: dragRef.current!.origX + dxPct,
              y: dragRef.current!.origY + dyPct,
            })
          : c
      )
    );
  };

  const onPointerUpCtrl = () => {
    dragRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#080e16]/90 overflow-hidden flex flex-col">
      {/* Draggable Full-Screen Canvas */}
      <div className="relative flex-1 overflow-hidden">
        {/* Subtle alignment grid */}
        <div
          className="absolute inset-0 pointer-events-none opacity-15"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)',
            backgroundSize: '8% 10%',
          }}
        />

        {/* Render draggable HUD blocks */}
        {tab === 'layout' &&
          controls.map((ctrl) => {
            const isSel = ctrl.id === selected.id;
            return (
              <button
                key={ctrl.id}
                type="button"
                onPointerDown={(e) => onPointerDownCtrl(e, ctrl)}
                onPointerMove={onPointerMoveCtrl}
                onPointerUp={onPointerUpCtrl}
                style={{
                  position: 'fixed',
                  left: `${ctrl.x}%`,
                  top: `${ctrl.y}%`,
                  opacity: Math.max(0.28, ctrl.opacity),
                  transform: `translate(-50%, -50%) scale(${ctrl.scale})`,
                }}
                className={`px-3 py-2 rounded-md text-xs font-semibold cursor-grab active:cursor-grabbing whitespace-nowrap select-none border ${
                  isSel
                    ? 'bg-amber-500/90 text-slate-950 border-white shadow-lg'
                    : 'bg-slate-800/85 text-slate-100 border-white/30'
                }`}
              >
                {ctrl.label} {ctrl.locked ? '· Locked' : ''}
              </button>
            );
          })}

        {/* Floating Top-Center Compact Editor Control Bar */}
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(920px,95vw)] hud-panel rounded-lg p-3.5 text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-xl font-bold tracking-wide text-white">HUD & Sensitivity Editor</h2>
              <div className="flex items-center gap-1 p-0.5 rounded bg-black/40 border border-white/10">
                <button
                  type="button"
                  onClick={() => setTab('layout')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    tab === 'layout' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Mobile Claw HUD
                </button>
                <button
                  type="button"
                  onClick={() => setTab('pc_binds')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    tab === 'pc_binds' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  PC Keybinds
                </button>
                <button
                  type="button"
                  onClick={() => setTab('sensitivity')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    tab === 'sensitivity' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Sensitivity
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {statusMsg && <span className="text-[11px] text-amber-300 font-mono-hud">{statusMsg}</span>}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Save & Close
              </button>
            </div>
          </div>

          {tab === 'pc_binds' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-hud py-1">
              {[
                ['WASD', 'Move / Strafe'],
                ['Shift', 'Tactical Sprint'],
                ['Space', 'Jump / Plane Eject'],
                ['C / Z', 'Crouch / Prone'],
                ['LMB / RMB', 'Fire / Scope ADS'],
                ['R', 'Reload'],
                ['Q', 'Gloo Wall'],
                ['G', 'Frag Grenade'],
                ['F', 'Hero Active Skill'],
                ['E', 'Vehicle / Crate / Portal'],
                ['1/2/3', 'Guns / Kucho'],
                ['B', 'Wave Reveal'],
              ].map(([k, v]) => (
                <div key={k} className="px-2.5 py-1.5 rounded bg-black/45 border border-white/15 flex items-center justify-between gap-2">
                  <span className="text-amber-300 font-bold whitespace-nowrap">{k}</span>
                  <span className="text-slate-300 whitespace-nowrap truncate">{v}</span>
                </div>
              ))}
            </div>
          ) : tab === 'layout' ? (
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {/* 3 Claw Presets */}
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'claw2', label: '2-Finger' },
                    { id: 'claw3', label: '3-Finger Claw' },
                    { id: 'claw4', label: '4-Finger Claw' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => switchPreset(p.id)}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer border ${
                      activePreset === p.id
                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                        : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Selected Control Inspector */}
              <div className="flex flex-wrap items-center gap-4 flex-1">
                <span className="font-semibold text-amber-300 whitespace-nowrap">
                  Selected: {selected.label}
                </span>
                <label className="flex items-center gap-2">
                  <span className="text-slate-300">Size</span>
                  <input
                    type="range"
                    min="50"
                    max="200"
                    value={Math.round(selected.scale * 100)}
                    onChange={(e) => patchSelected({ scale: Number(e.target.value) / 100 })}
                    className="tactical-slider w-24"
                  />
                  <span className="font-mono-hud w-9">{Math.round(selected.scale * 100)}%</span>
                </label>
                <label className="flex items-center gap-2">
                  <span className="text-slate-300">Opacity</span>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={Math.round(selected.opacity * 100)}
                    onChange={(e) => patchSelected({ opacity: Number(e.target.value) / 100 })}
                    className="tactical-slider w-24"
                  />
                  <span className="font-mono-hud w-9">{Math.round(selected.opacity * 100)}%</span>
                </label>
                <button
                  type="button"
                  onClick={() => patchSelected({ locked: !selected.locked })}
                  className="px-2 py-1 rounded border border-white/20 bg-white/5 hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                >
                  {selected.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {selected.locked ? 'Locked' : 'Lock'}
                </button>
              </div>

              {/* JSON Save / Load / Reset */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExport}
                  className="px-2.5 py-1 rounded border border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer"
                >
                  JSON
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2.5 py-1 rounded border border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-xs py-1">
              {(
                [
                  { key: 'general', label: 'General' },
                  { key: 'redDot', label: 'Red Dot' },
                  { key: 'scope2x', label: '2x Scope' },
                  { key: 'scope4x', label: '4x Scope' },
                  { key: 'sniper', label: 'Sniper Scope' },
                  { key: 'freeLook', label: 'Free Look' },
                ] as const
              ).map((s) => (
                <label key={s.key} className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="text-slate-200">{s.label}</span>
                    <span className="font-mono-hud text-amber-400 font-semibold">{settings.sensitivity[s.key]}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="200"
                    value={settings.sensitivity[s.key]}
                    onChange={(e) => updateSens(s.key, Number(e.target.value))}
                    className="tactical-slider w-full"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        {/* JSON Export/Import Overlay */}
        {importOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="hud-panel rounded-lg w-full max-w-lg p-5">
              <h3 className="font-display text-xl font-bold mb-2">HUD Layout JSON</h3>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={10}
                className="w-full rounded bg-black/60 border border-white/15 p-2.5 font-mono-hud text-[11px] text-slate-200"
              />
              {importError && <p className="text-xs text-red-400 mt-1.5">{importError}</p>}
              <div className="flex justify-end gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-3 py-1.5 rounded border border-white/20 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  className="px-4 py-1.5 rounded bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Apply JSON
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
