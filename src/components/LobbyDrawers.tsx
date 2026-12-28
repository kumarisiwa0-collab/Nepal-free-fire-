import { Lock, Unlock, Upload, X } from 'lucide-react';
import {
  ARCHITECTURE_BLUEPRINT,
  CHEST_PATCHES,
  GLOO_WALL_SKINS,
  HEROES,
  MISSIONS,
  OUTFITS,
  WEAPON_SKINS,
} from '../game/data';
import {
  AimAssistMode,
  BodyType,
  ChestPatchId,
  GameSettings,
  GlooWallSkinId,
  GraphicsPreset,
  PlayerProgress,
  TimeOfDay,
  TouchControlsMode,
  UpscalerMode,
  WeaponSkinId,
  WeatherType,
} from '../game/types';

export type DrawerTab = 'heroes' | 'missions' | 'settings' | 'architecture';

interface LobbyDrawersProps {
  tab: DrawerTab;
  onChangeTab: (t: DrawerTab) => void;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  progress: PlayerProgress;
  onClaimMission: (missionId: string) => void;
}

export function LobbyDrawers({
  tab,
  onChangeTab,
  onClose,
  settings,
  onUpdateSettings,
  progress,
  onClaimMission,
}: LobbyDrawersProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="hud-panel rounded-xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden text-slate-100">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-1 p-1 rounded-md bg-black/40 border border-white/10">
            {(
              [
                { id: 'heroes', label: 'Heroes & Skills' },
                { id: 'missions', label: 'Outfits, Evo & Missions' },
                { id: 'settings', label: 'Graphics & Weather' },
                { id: 'architecture', label: 'Architecture' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === item.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Close Drawer"
            onClick={onClose}
            className="w-8 h-8 rounded flex items-center justify-center hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto drawer-scroll flex-1">
          {tab === 'heroes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {HEROES.map((hero) => {
                const active = settings.selectedHeroId === hero.id;
                return (
                  <div
                    key={hero.id}
                    className={`rounded-lg p-4 border transition-colors ${
                      active ? 'bg-amber-500/12 border-amber-400' : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-display text-2xl font-bold text-white leading-tight">{hero.name}</h3>
                        <p className="text-xs text-slate-400">
                          {hero.origin} · {hero.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, selectedHeroId: hero.id })}
                        className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                          active ? 'bg-amber-500 text-slate-950' : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        {active ? 'Equipped' : 'Select'}
                      </button>
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/10 text-xs space-y-2">
                      <div>
                        <span className="text-amber-400 font-semibold">Active · {hero.activeSkill.name} ({hero.activeSkill.cooldown}s): </span>
                        <span className="text-slate-200">{hero.activeSkill.description}</span>
                      </div>
                      {hero.passiveSkills.map((p) => (
                        <div key={p.id} className="text-slate-300">
                          <span className="text-sky-300 font-semibold">{p.name}: </span>
                          {p.description}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'missions' && (
            <div className="space-y-6">
              {/* V Badge Profile Toggle */}
              <div className="rounded-lg p-3.5 border border-amber-400/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-gradient-to-br from-amber-300 via-amber-500 to-red-600 text-sm font-black text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.75)] border border-amber-100/80">
                    V
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">Verified V-Badge Status</div>
                    <div className="text-[11px] text-amber-200/85">
                      Displays the golden V-Badge beside your name in the Lobby and BOOYAH! victory salute.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(['male', 'female'] as BodyType[]).map((bt) => (
                    <button
                      key={bt}
                      type="button"
                      data-body={bt}
                      onClick={() => onUpdateSettings({ ...settings, bodyType: bt })}
                      className={`px-3 py-1.5 rounded text-xs font-bold uppercase cursor-pointer transition-colors ${
                        settings.bodyType === bt
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {bt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, vBadge: !settings.vBadge })}
                    className={`px-4 py-1.5 rounded text-xs font-bold cursor-pointer transition-colors ${
                      settings.vBadge
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {settings.vBadge ? 'V-Badge ON' : 'V-Badge OFF'}
                  </button>
                </div>
              </div>

              {/* Nepal Army Uniform Lock / Unlock + Gloo Wall Skins + Chest Patch */}
              <div className="rounded-lg p-3.5 border border-emerald-500/35 bg-emerald-950/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded bg-emerald-600/30 border border-emerald-400/60 flex items-center justify-center text-emerald-300">
                    {settings.armyUniformUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Gorkha Ranger (Nepal Army Uniform)</div>
                    <div className="text-[11px] text-emerald-200/80">
                      Camo plate carrier with lockable access and custom chest emblem slot.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-army-toggle="true"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      armyUniformUnlocked: !settings.armyUniformUnlocked,
                    })
                  }
                  className={`px-3.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                    settings.armyUniformUnlocked
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {settings.armyUniformUnlocked ? 'Unlocked' : 'Locked · Toggle'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">Gloo Wall Skins</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {GLOO_WALL_SKINS.map((gw) => {
                      const active = settings.selectedGlooSkinId === gw.id;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          data-gloo-skin={gw.id}
                          onClick={() =>
                            onUpdateSettings({ ...settings, selectedGlooSkinId: gw.id as GlooWallSkinId })
                          }
                          className={`rounded-lg p-2.5 border text-left cursor-pointer transition-colors ${
                            active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                          }`}
                        >
                          <div
                            className="h-7 rounded mb-1.5 border border-white/15 relative"
                            style={{ background: gw.previewCss }}
                          >
                            <span className="absolute top-0.5 right-1 text-[8px] font-bold uppercase text-white/95 drop-shadow">
                              {gw.tag}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-white truncate">{gw.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">Chest Emblem / Patch</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {CHEST_PATCHES.map((cp) => {
                      const active = settings.chestPatch === cp.id;
                      return (
                        <button
                          key={cp.id}
                          type="button"
                          data-chest-patch={cp.id}
                          onClick={() => onUpdateSettings({ ...settings, chestPatch: cp.id as ChestPatchId })}
                          className={`rounded-lg px-3 py-2.5 border flex items-center gap-2.5 cursor-pointer transition-colors ${
                            active ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-sm border border-white/40 shrink-0"
                            style={{ backgroundColor: `#${cp.colorHex.toString(16).padStart(6, '0')}` }}
                          />
                          <span className="text-xs font-semibold truncate">{cp.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 16 Character Outfits / Dresses */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-xl font-bold text-white">
                    Character Outfits &amp; Dresses ({OUTFITS.length})
                  </h3>
                  <span className="text-[11px] font-mono-hud text-amber-300">
                    Live 3D Preview in Lobby
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {OUTFITS.map((outfit) => {
                    const selected = settings.selectedOutfitId === outfit.id;
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        data-outfit={outfit.id}
                        onClick={() => onUpdateSettings({ ...settings, selectedOutfitId: outfit.id })}
                        className={`rounded-lg p-2.5 border text-left cursor-pointer transition-colors ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                        }`}
                      >
                        <div
                          className="h-9 rounded mb-2 relative overflow-hidden border border-white/10"
                          style={{ background: outfit.previewCss }}
                        >
                          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                            {outfit.tag}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-white truncate">{outfit.name}</div>
                        <div className="text-[10px] text-slate-400">{selected ? 'Equipped' : 'Equip Dress'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Evo Max Lv.7 & Nepal Armory Weapon Skins */}
              <div>
                <h3 className="font-display text-xl font-bold text-white mb-3">
                  EVO Max Lv.7 &amp; Weapon Skins
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {WEAPON_SKINS.map((skin) => {
                    const selected = settings.selectedSkinId === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        data-skin={skin.id}
                        onClick={() => onUpdateSettings({ ...settings, selectedSkinId: skin.id as WeaponSkinId })}
                        className={`rounded-lg p-3 border text-left cursor-pointer transition-colors ${
                          selected
                            ? skin.isEvoMax
                              ? 'border-red-400 bg-red-500/15 shadow-[0_0_16px_rgba(239,68,68,0.28)]'
                              : 'border-amber-400 bg-amber-500/10'
                            : skin.isEvoMax
                            ? 'border-amber-500/35 bg-gradient-to-br from-red-950/40 to-black/40 hover:border-amber-400/70'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                        }`}
                      >
                        <div
                          className="h-10 rounded mb-2 relative overflow-hidden"
                          style={{ background: skin.previewCss }}
                        >
                          <span
                            className={`absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wide ${
                              skin.isEvoMax
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-black/65 text-slate-100'
                            }`}
                          >
                            {skin.costLabel}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-white leading-tight">{skin.name}</div>
                        <div className={`text-[11px] mt-0.5 ${skin.isEvoMax ? 'text-amber-300' : 'text-slate-400'}`}>
                          {selected ? 'Equipped' : skin.isEvoMax ? 'Glow Veins · Tracer' : 'Select'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-display text-xl font-bold text-white mb-3">Missions & Progression</h3>
                <div className="space-y-2.5">
                  {MISSIONS.map((m) => {
                    const cur = Math.min(m.target, progress.missions.progress[m.metric] || 0);
                    const done = cur >= m.target;
                    const claimed = progress.missions.claimed.includes(m.id);
                    return (
                      <div key={m.id} className="rounded-lg p-3.5 bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex-1 min-w-[220px]">
                          <div className="text-xs text-slate-400 mb-0.5">
                            {m.cadence} · {m.rewardGold} Gold · {m.rewardDiamonds} Diamonds
                          </div>
                          <div className="text-sm font-semibold text-white">{m.title}</div>
                          <div className="mt-1.5 h-1.5 rounded-full bg-black/50 overflow-hidden max-w-xs">
                            <div
                              className={`h-full ${done ? 'bg-emerald-400' : 'bg-amber-400'}`}
                              style={{ width: `${(cur / m.target) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono-hud text-xs">
                          <span className="text-slate-300">
                            {cur}/{m.target}
                          </span>
                          <button
                            type="button"
                            disabled={!done || claimed}
                            onClick={() => onClaimMission(m.id)}
                            className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                              claimed
                                ? 'bg-white/10 text-slate-400 cursor-default'
                                : done
                                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                : 'bg-white/5 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {claimed ? 'Claimed' : 'Claim'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-6 text-sm">
              {/* Profile & 3D Face-Wrap Photo Upload */}
              <div className="rounded-lg p-4 border border-amber-400/35 bg-amber-500/5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-white mb-1">Profile &amp; 3D Face-Wrap Photo</h3>
                  <p className="text-[11px] text-slate-300 mb-3">
                    Upload a portrait to display in your Lobby avatar and project onto your hero&apos;s 3D face texture.
                  </p>
                  <div className="flex items-center gap-3">
                    {settings.profilePhotoDataUrl ? (
                      <img
                        src={settings.profilePhotoDataUrl}
                        alt="Uploaded profile"
                        className="w-12 h-12 rounded-md object-cover border border-amber-400/70"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-white/10 border border-white/20 flex items-center justify-center text-slate-400">
                        <Upload className="w-5 h-5" />
                      </div>
                    )}
                    <label className="px-3 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer">
                      Upload Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        data-photo-upload="true"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              onUpdateSettings({ ...settings, profilePhotoDataUrl: reader.result });
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {settings.profilePhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, profilePhotoDataUrl: null })}
                        className="px-2.5 py-2 rounded bg-white/10 hover:bg-white/20 text-xs text-slate-200 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold">Display Name</span>
                    <input
                      type="text"
                      maxLength={18}
                      value={settings.displayName}
                      onChange={(e) => onUpdateSettings({ ...settings, displayName: e.target.value })}
                      className="px-2.5 py-1.5 rounded bg-black/50 border border-white/20 focus:border-amber-400 outline-none text-white text-xs font-semibold w-44"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold">Starter Account ID</span>
                    <span className="font-mono-hud text-amber-300 font-bold">{progress.starterId}</span>
                  </div>
                </div>
              </div>

              {/* Custom Room Rules */}
              <div className="rounded-lg p-4 border border-sky-400/30 bg-sky-950/20">
                <h3 className="font-display text-lg font-bold text-white mb-2.5">Custom Room Rules</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="flex flex-col gap-1">
                    <span className="text-slate-400">Room Code</span>
                    <input
                      type="text"
                      maxLength={10}
                      value={settings.customRoom.roomCode}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          customRoom: { ...settings.customRoom, roomCode: e.target.value.toUpperCase() },
                        })
                      }
                      className="px-2.5 py-1.5 rounded bg-black/50 border border-white/20 font-mono-hud text-amber-300 outline-none"
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="text-slate-400">Starting HP</span>
                    <div className="flex gap-1.5">
                      {([200, 500] as const).map((hp) => (
                        <button
                          key={hp}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              customRoom: { ...settings.customRoom, startingHp: hp },
                            })
                          }
                          className={`flex-1 py-1.5 rounded font-bold cursor-pointer ${
                            settings.customRoom.startingHp === hp
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {hp} HP
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-slate-400">AI Bot Count</span>
                    <div className="flex gap-1.5">
                      {([4, 8, 12] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              customRoom: { ...settings.customRoom, botCount: n },
                            })
                          }
                          className={`flex-1 py-1.5 rounded font-bold cursor-pointer ${
                            settings.customRoom.botCount === n
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        customRoom: { ...settings.customRoom, unlimitedAmmo: !settings.customRoom.unlimitedAmmo },
                      })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                      settings.customRoom.unlimitedAmmo ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    Unlimited Ammo: {settings.customRoom.unlimitedAmmo ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        customRoom: { ...settings.customRoom, unlimitedWalls: !settings.customRoom.unlimitedWalls },
                      })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                      settings.customRoom.unlimitedWalls ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    Unlimited Gloo Walls: {settings.customRoom.unlimitedWalls ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        customRoom: {
                          ...settings.customRoom,
                          zoneSpeed: settings.customRoom.zoneSpeed === 'fast' ? 'normal' : 'fast',
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                      settings.customRoom.zoneSpeed === 'fast' ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    Zone Speed: {settings.customRoom.zoneSpeed === 'fast' ? 'FAST' : 'NORMAL'}
                  </button>
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white mb-2">Graphics Preset</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'smooth', label: 'Smooth', note: '60 FPS Mobile' },
                      { id: 'standard', label: 'Standard', note: 'Balanced PBR' },
                      { id: 'ultra', label: 'Ultra', note: 'Crisp Shadows' },
                      { id: 'max_hdr', label: 'Max HDR', note: 'PC Cinematic' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, graphics: g.id as GraphicsPreset })}
                      className={`p-3 rounded-lg border text-left cursor-pointer ${
                        settings.graphics === g.id ? 'bg-amber-500/15 border-amber-400 text-white' : 'bg-white/[0.03] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="font-bold text-sm">{g.label}</div>
                      <div className="text-[11px] text-slate-400">{g.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white mb-2">Time of Day</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { id: 'morning', label: 'Himalayan Morning' },
                      { id: 'noon', label: 'High-Noon Clear' },
                      { id: 'golden', label: 'Golden-Hour Sunset' },
                      { id: 'monsoon', label: 'Monsoon Overcast' },
                      { id: 'night', label: 'Night (Moonlit Temple)' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, timeOfDay: t.id as TimeOfDay })}
                      className={`px-3 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        settings.timeOfDay === t.id ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-white/[0.03] border-white/10 text-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white mb-2">Dynamic Weather</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'clear', label: 'Clear Sky' },
                      { id: 'fog', label: 'Mountain Fog' },
                      { id: 'snow', label: 'Light Snowfall' },
                      { id: 'rain', label: 'Light Rain' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, weather: w.id as WeatherType })}
                      className={`px-3 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        settings.weather === w.id ? 'bg-sky-500 text-slate-950 border-sky-300' : 'bg-white/[0.03] border-white/10 text-slate-200'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">Aim Assist</h3>
                  <div className="flex gap-2">
                    {(
                      [
                        { id: 'default', label: 'Default' },
                        { id: 'precision', label: 'Precision' },
                        { id: 'full', label: 'Full Control' },
                      ] as const
                    ).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, aimAssist: a.id as AimAssistMode })}
                        className={`px-3 py-2 rounded text-xs font-semibold cursor-pointer border ${
                          settings.aimAssist === a.id ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-white/[0.03] border-white/10'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="flex items-center justify-between text-xs">
                    <span>Field of View ({settings.fov}°)</span>
                    <input
                      type="range"
                      min="52"
                      max="82"
                      value={settings.fov}
                      onChange={(e) => onUpdateSettings({ ...settings, fov: Number(e.target.value) })}
                      className="tactical-slider w-40"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs">
                    <span>HUD Scale ({Math.round((settings.hudScale || 1) * 100)}%)</span>
                    <input
                      type="range"
                      min="75"
                      max="130"
                      value={Math.round((settings.hudScale || 1) * 100)}
                      onChange={(e) => onUpdateSettings({ ...settings, hudScale: Number(e.target.value) / 100 })}
                      className="tactical-slider w-40"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs">
                    <span>Master Volume ({settings.volume}%)</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={settings.volume}
                      onChange={(e) => onUpdateSettings({ ...settings, volume: Number(e.target.value) })}
                      className="tactical-slider w-40"
                    />
                  </label>
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white mb-2">Upscaler &amp; Render Scale</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'native', label: 'Native', note: '100% Pixel Scale' },
                      { id: 'dlss', label: 'DLSS Mode', note: 'Crisp Perf Scale' },
                      { id: 'fsr', label: 'FSR Mode', note: 'Balanced Scale' },
                      { id: 'xess', label: 'XeSS Mode', note: 'Quality Scale' },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, upscaler: u.id as UpscalerMode })}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                        settings.upscaler === u.id
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="font-bold text-xs">{u.label}</div>
                      <div className="text-[10px] text-slate-400">{u.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white mb-2">Cross-Platform &amp; Mobile Controls</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10">
                    <div className="text-xs font-bold text-white mb-2">Touch Dual-Stick HUD</div>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'always', label: 'Always' },
                          { id: 'off', label: 'Off' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, touchControls: m.id as TouchControlsMode })}
                          className={`flex-1 py-1.5 rounded text-[11px] font-bold cursor-pointer ${
                            settings.touchControls === m.id
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10">
                    <div className="text-xs font-bold text-white mb-2">Adaptive Resolution</div>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, dynamicScaling: !settings.dynamicScaling })}
                      className={`w-full py-1.5 rounded text-[11px] font-bold cursor-pointer ${
                        settings.dynamicScaling
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {settings.dynamicScaling ? 'Dynamic Scaling ON' : 'Dynamic Scaling OFF'}
                    </button>
                  </div>
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10">
                    <div className="text-xs font-bold text-white mb-2">Frame Pacing Target</div>
                    <div className="flex gap-1.5">
                      {([60, 120] as const).map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, targetFps: fps })}
                          className={`flex-1 py-1.5 rounded text-[11px] font-bold cursor-pointer ${
                            settings.targetFps === fps
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {fps === 60 ? '60 FPS Mobile' : '120 FPS PC'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  HTML5 Gamepad fallback active automatically (LS Move · RS Look · RT Fire · LT ADS · A Jump · B Crouch · X Reload · Y Switch · LB Wall · RB Skill).
                </p>
              </div>
            </div>
          )}

          {tab === 'architecture' && (
            <div className="space-y-6 text-xs text-slate-200">
              <div className="rounded-lg overflow-hidden border border-amber-500/35 bg-black/50">
                <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between">
                  <span className="font-display text-base font-bold text-amber-400 tracking-wide">
                    NEPALI CYBERPUNK REALM // ENGINE BLUEPRINT V4.1
                  </span>
                  <span className="text-[10px] font-mono-hud text-sky-300">
                    Cyber-Newari Schematic Reference
                  </span>
                </div>
                <img
                  src="/assets/aistudio/9e5ea947-bb95-4a9f-99be-d53784db6633_16b63dd5.jpg"
                  alt="Nepali Cyberpunk Realm Engine Blueprint V4.1 schematic"
                  className="w-full h-auto block object-cover"
                />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-amber-400 mb-2">1. Production Folder Hierarchy (Unity / Unreal Target)</h3>
                <pre className="p-4 rounded-lg bg-black/55 border border-white/10 font-mono-hud text-[11px] leading-relaxed overflow-x-auto">
                  {ARCHITECTURE_BLUEPRINT.folderTree.join('\n')}
                </pre>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-amber-400 mb-2">2. 3D PBR Asset & Nepal Terrain Pipeline</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ARCHITECTURE_BLUEPRINT.assetPipeline.map((s) => (
                    <div key={s.stage} className="p-3.5 rounded-lg bg-white/[0.03] border border-white/10">
                      <div className="font-bold text-white mb-1">{s.stage}</div>
                      <p className="text-slate-300 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-amber-400 mb-2">3. Multiplayer Networking Spec</h3>
                <div className="space-y-1.5">
                  {ARCHITECTURE_BLUEPRINT.networkSpec.map((n) => (
                    <div key={n.label} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 p-2.5 rounded bg-white/[0.03] border border-white/10">
                      <span className="font-bold text-sky-300 min-w-[150px]">{n.label}</span>
                      <span className="text-slate-200">{n.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-amber-400 mb-2">4. PC & Android 60–90 FPS Optimization Checklist</h3>
                <ul className="space-y-1.5 list-disc pl-5 text-slate-300">
                  {ARCHITECTURE_BLUEPRINT.optimizationChecklist.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
