import { useState } from 'react';
import {
  BookOpen,
  Car,
  Crosshair,
  LayoutGrid,
  MessageSquare,
  Settings,
  Shield,
  Smile,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HEROES } from '../game/data';
import { EMOTE_LIST, LobbyEmoteId } from '../game/entities';
import { computeAccountLevelFromXp, getRankTierFromPoints } from '../game/rules';
import { GameMode, PlayerProgress } from '../game/types';

interface TitleOverlayProps {
  mode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  squadSize: 1 | 2 | 4;
  onSelectSquadSize: (size: 1 | 2 | 4) => void;
  activeEmote: LobbyEmoteId;
  onSelectEmote: (emote: LobbyEmoteId) => void;
  onDeploy: () => void;
  onOpenDrawer: (tab: 'heroes' | 'missions' | 'settings' | 'architecture') => void;
  onOpenHudEditor: () => void;
  muted: boolean;
  onToggleMute: () => void;
  selectedHeroId: string;
  vBadge: boolean;
  progress: PlayerProgress;
  displayName: string;
  onChangeDisplayName: (name: string) => void;
  profilePhotoDataUrl: string | null;
  rankedMode: boolean;
  onToggleRanked: () => void;
  onOpenHighwayShowcase?: () => void;
}

export function TitleOverlay({
  mode,
  onSelectMode,
  squadSize,
  onSelectSquadSize,
  activeEmote,
  onSelectEmote,
  onDeploy,
  onOpenDrawer,
  onOpenHudEditor,
  muted,
  onToggleMute,
  selectedHeroId,
  vBadge,
  progress,
  displayName,
  onChangeDisplayName,
  profilePhotoDataUrl,
  rankedMode,
  onToggleRanked,
  onOpenHighwayShowcase,
}: TitleOverlayProps) {
  const hero = HEROES.find((h) => h.id === selectedHeroId) || HEROES[0];
  const accountLevel = computeAccountLevelFromXp(progress.xp);
  const rankPoints = mode === 'clash' ? progress.csRankPoints : progress.rankPoints;
  const rankTier = getRankTierFromPoints(rankPoints);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatChannel, setChatChannel] = useState<'world' | 'nepal'>('nepal');
  const [chatDraft, setChatDraft] = useState('');
  const [chatLog, setChatLog] = useState<{ ch: 'world' | 'nepal'; sender: string; text: string }[]>([
    { ch: 'nepal', sender: 'EverestBoy', text: 'Anyone up for Clash Squad?' },
    { ch: 'nepal', sender: 'PatanSniper', text: 'Durbar Custom Room NPL-409 open!' },
    { ch: 'world', sender: 'GorkhaYT', text: 'GG on the Booyah salute!' },
  ]);
  const [inviteToast, setInviteToast] = useState(false);

  const sendChat = () => {
    const clean = chatDraft.trim();
    if (!clean) return;
    setChatLog((prev) => [...prev.slice(-14), { ch: chatChannel, sender: displayName || 'Player', text: clean }]);
    setChatDraft('');
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between select-none">
      {/* Subtle outer edge vignette scrims — keeps central 3D hero & Everest peaks crisp and unobstructed */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 56% 72% at 50% 52%, rgba(8,14,22,0) 48%, rgba(8,14,22,0.48) 100%)',
        }}
      />

      {/* TOP BAR: Rank / Profile Left · Economy & Quick Tools Right */}
      <div className="relative z-10 flex items-center justify-between px-5 md:px-7 pt-4">
        <div className="flex items-center gap-3 pointer-events-auto">
          <div className="hud-panel px-3 py-2 rounded-md flex items-center gap-3 border border-amber-500/35">
            {profilePhotoDataUrl ? (
              <img
                src={profilePhotoDataUrl}
                alt={displayName}
                className="w-9 h-9 rounded object-cover border border-amber-400/70 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded bg-amber-500/20 border border-amber-400/60 flex items-center justify-center text-amber-400 shrink-0">
                <Shield className="w-4 h-4" />
              </div>
            )}
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 font-display text-lg font-extrabold tracking-wider text-white">
                <svg width="13" height="16" viewBox="0 0 26 32" aria-label="Nepal Flag" className="shrink-0">
                  <polygon points="2,2 22,14 10,14 24,29 2,29" fill="#dc143c" stroke="#003893" strokeWidth="2.2" strokeLinejoin="round" />
                  <circle cx="8" cy="10" r="2.2" fill="#fff" />
                  <circle cx="8.5" cy="22" r="2.6" fill="#fff" />
                </svg>
                <span>
                  FREE FIRE <span className="text-amber-400">NEPAL</span>
                </span>
                {vBadge && (
                  <span
                    data-vbadge="true"
                    title="Verified V-Badge Creator"
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-gradient-to-br from-amber-300 via-amber-500 to-red-600 text-[10px] font-black leading-none text-slate-950 shadow-[0_0_10px_rgba(245,158,11,0.75)] border border-amber-100/80 tracking-tighter"
                  >
                    V
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-hud text-slate-300 mt-0.5">
                <input
                  type="text"
                  value={displayName}
                  maxLength={18}
                  aria-label="Player display name"
                  onChange={(e) => onChangeDisplayName(e.target.value)}
                  className="bg-transparent border-b border-white/20 focus:border-amber-400 outline-none text-white font-semibold w-[96px] truncate"
                />
                <span
                  className="px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-slate-950"
                  style={{ backgroundColor: rankTier.colorHex }}
                  data-rank-tier={rankTier.tier}
                >
                  {rankTier.tier} · {rankPoints} RP
                </span>
                <span className="text-amber-300">Lv {accountLevel}</span>
                <span className="text-slate-400">{progress.starterId}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 pointer-events-auto">
          <div className="hud-panel px-3 py-1.5 rounded-md flex items-center gap-4 text-sm font-mono-hud">
            <div className="flex items-center gap-1.5 text-amber-400 font-semibold" title="Gold">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
              </svg>
              <span>{progress.gold.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-1.5 text-sky-400 font-semibold" title="Diamonds">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="12,2 22,12 12,22 2,12" />
              </svg>
              <span>{progress.diamonds.toLocaleString()}</span>
            </div>
          </div>

          {onOpenHighwayShowcase && (
            <button
              type="button"
              data-highway-demo="true"
              onClick={onOpenHighwayShowcase}
              aria-label="Open PBR Highway Showcase"
              className="hud-btn px-2.5 py-1.5 rounded-md text-xs font-bold text-amber-300 hover:text-amber-200 border border-amber-400/45 flex items-center gap-1.5 cursor-pointer"
            >
              <Car className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Highway Demo</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="hud-btn p-2 rounded-md text-slate-200 hover:text-amber-400 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenDrawer('settings')}
            aria-label="Graphics and weather settings"
            className="hud-btn p-2 rounded-md text-slate-200 hover:text-amber-400 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenDrawer('architecture')}
            aria-label="Architecture blueprint"
            className="hud-btn p-2 rounded-md text-slate-200 hover:text-amber-400 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MIDDLE ROW: Left Slim Lobby Rail · OPEN 3D HERO CENTER · Right Mode & START Stack */}
      <div className="relative z-10 flex items-center justify-between px-5 md:px-7 my-auto">
        {/* LEFT RAIL — Free Fire style Character / Vault / Missions / HUD / Emotes */}
        <div className="flex flex-col gap-2 pointer-events-auto w-[148px]">
          <button
            type="button"
            onClick={() => onOpenDrawer('heroes')}
            className="hud-btn px-3 py-2.5 rounded-md flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:text-amber-400 cursor-pointer"
          >
            <User className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">Character</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenDrawer('missions')}
            className="hud-btn px-3 py-2.5 rounded-md flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:text-amber-400 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="truncate">Outfits &amp; Gloo</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenDrawer('missions')}
            className="hud-btn px-3 py-2.5 rounded-md flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:text-amber-400 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Missions</span>
          </button>
          <button
            type="button"
            onClick={onOpenHudEditor}
            className="hud-btn px-3 py-2.5 rounded-md flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:text-amber-400 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4 text-violet-400 shrink-0" />
            <span className="truncate">HUD Editor</span>
          </button>

          {/* Live 3D Emote Trigger Strip (16 Emotes incl. Namaste & Dance) */}
          <div className="hud-panel p-2 rounded-md mt-2 border border-white/10">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 px-0.5">
              <span className="flex items-center gap-1.5">
                <Smile className="w-3.5 h-3.5 text-amber-400" />
                <span>Emotes</span>
              </span>
              <span className="font-mono-hud text-amber-400/90">{EMOTE_LIST.length}</span>
            </div>
            <div className="grid grid-cols-2 gap-1 max-h-[192px] overflow-y-auto pr-0.5">
              {EMOTE_LIST.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  data-emote={em.id}
                  onClick={() => onSelectEmote(em.id)}
                  className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer truncate ${
                    activeEmote === em.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/5 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  {em.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER LEFT OPEN — Player drags anywhere here to spin 3D Hero 360° */}

        {/* RIGHT FLANK — Mode Picker, Squad Size, Ranked Toggle & Dominant START CTA */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto w-[224px]">
          {/* Squad Size Toggle (updates live flanking 3D characters behind hero!) */}
          <div className="hud-panel p-1 rounded-md flex items-center gap-1 w-full" role="group" aria-label="Squad Size">
            {([1, 2, 4] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                data-squad={sz}
                onClick={() => onSelectSquadSize(sz)}
                className={`flex-1 py-1.5 rounded text-[11px] font-bold tracking-wider uppercase flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  squadSize === sz
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {sz === 1 ? <User className="w-3 h-3" /> : <Users className="w-3 h-3" />}
                {sz === 1 ? 'Solo' : sz === 2 ? 'Duo' : 'Squad'}
              </button>
            ))}
          </div>

          {/* Squad Invite / Party Stance Pill */}
          <button
            type="button"
            onClick={() => {
              setInviteToast(true);
              window.setTimeout(() => setInviteToast(false), 1800);
            }}
            className="w-full px-3 py-1 rounded-md hud-panel border border-sky-400/35 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/20 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3 h-3" />
            <span>{inviteToast ? 'Party Code Copied!' : 'Invite Squad · Party Stance'}</span>
          </button>

          {/* Ranked Match Toggle */}
          <button
            type="button"
            data-ranked-toggle="true"
            onClick={onToggleRanked}
            className={`w-full px-3 py-1.5 rounded-md border text-[11px] font-bold tracking-wider uppercase flex items-center justify-between cursor-pointer transition-colors ${
              rankedMode
                ? 'bg-rose-600/25 border-rose-400/70 text-rose-100'
                : 'hud-panel border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <span>{rankedMode ? 'Ranked Mode ON' : 'Casual Mode'}</span>
            <span className="font-mono-hud text-[10px]" style={{ color: rankTier.colorHex }}>
              {rankedMode ? rankTier.tier : 'Unranked'}
            </span>
          </button>

          {/* Mode Cards */}
          <div className="hud-panel p-1.5 rounded-md flex flex-col gap-1 w-full" role="tablist" aria-label="Game Mode">
            {(
              [
                { id: 'br', label: 'Battle Royale', sub: 'Nepal 2.5km · 12 Players' },
                { id: 'clash', label: 'Clash Squad', sub: '4v4 Durbar Round Buy' },
                { id: 'lonewolf', label: 'Lone Wolf', sub: '1v1 Iron Duel · First to 5' },
                { id: 'custom', label: 'Custom Room', sub: 'Unlimited Ammo · Rules' },
                { id: 'training', label: 'Training Ground', sub: '17 Weapons · Kucho · Range' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                data-mode={m.id}
                aria-selected={mode === m.id}
                onClick={() => onSelectMode(m.id)}
                className={`w-full text-left px-3 py-1.5 rounded transition-colors cursor-pointer flex items-center justify-between ${
                  mode === m.id
                    ? 'bg-amber-500/20 border border-amber-400/70 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <div>
                  <div className="text-xs font-bold tracking-wide uppercase">{m.label}</div>
                  <div className="text-[10px] text-slate-400">{m.sub}</div>
                </div>
                <Crosshair className={`w-3.5 h-3.5 shrink-0 ${mode === m.id ? 'text-amber-400' : 'text-slate-500'}`} />
              </button>
            ))}
          </div>

          {/* Primary Free Fire START CTA */}
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onDeploy();
            }}
            className="w-full py-3 rounded-md bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display text-3xl font-extrabold tracking-widest uppercase transition cursor-pointer shadow-lg shadow-amber-950/50 border border-amber-300/70"
          >
            Start
          </button>
        </div>
      </div>

      {/* BOTTOM SAFE MARGIN + Collapsible World / Nepal Regional Chat */}
      <div className="relative z-10 flex items-end justify-between px-5 md:px-7 pb-3.5 text-[11px] text-slate-300 hud-text-shadow">
        <div className="flex flex-col items-start gap-1.5 pointer-events-auto">
          {chatOpen && (
            <div className="hud-panel rounded-md w-[264px] p-2 border border-white/15 text-[11px]">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setChatChannel('nepal')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${chatChannel === 'nepal' ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-300'}`}
                  >
                    Nepal
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatChannel('world')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${chatChannel === 'world' ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-300'}`}
                  >
                    World
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="text-[10px] text-slate-400 hover:text-white cursor-pointer px-1"
                >
                  Hide
                </button>
              </div>
              <div className="max-h-[82px] overflow-y-auto space-y-1 mb-1.5 pr-1">
                {chatLog
                  .filter((m) => m.ch === chatChannel)
                  .map((m, idx) => (
                    <div key={idx} className="leading-snug text-slate-200">
                      <span className="text-amber-300 font-semibold">{m.sender}: </span>
                      <span>{m.text}</span>
                    </div>
                  ))}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendChat()}
                  placeholder="Say something..."
                  className="flex-1 bg-black/45 border border-white/15 rounded px-2 py-1 text-[10px] text-white outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={sendChat}
                  className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[10px] cursor-pointer"
                >
                  Send
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-chat-toggle="true"
              onClick={() => setChatOpen((o) => !o)}
              className="hud-btn px-2.5 py-1 rounded text-[10px] font-bold flex items-center gap-1.5 text-slate-100 hover:text-amber-300 cursor-pointer"
            >
              <MessageSquare className="w-3 h-3 text-amber-400" />
              <span>{chatOpen ? 'Close Chat' : 'World / Regional Chat'}</span>
            </button>
            <span className="font-mono-hud tracking-wide hidden sm:inline">
              Drag hero 360° · {hero.role}
            </span>
          </div>
        </div>
        <span className="hidden md:inline font-mono-hud text-[10px] tracking-wider text-amber-200/85">
          Nepal Free Fire - Made by Anup Pariyar
        </span>
      </div>
    </div>
  );
}
