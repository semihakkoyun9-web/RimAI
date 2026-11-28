import {
  Gamepad2,
  Globe,
  Image,
  LayoutGrid,
  MessageCircle,
  PanelLeft,
  PanelRight,
  PlayCircle,
} from 'lucide-react';
import {
  APP_CONTEXT_PROFILES,
  getAppContextProfile,
  type AppContextId,
} from '../core/appContext';
import type { EdgeSide } from '../core/drawerGesture';

interface DemoBackdropProps {
  side: EdgeSide;
  activeAppId: AppContextId;
  onSelectApp: (appId: AppContextId) => void;
  onChangeSide: (side: EdgeSide) => void;
}

function renderAppIcon(id: AppContextId) {
  switch (id) {
    case 'general':
      return <LayoutGrid className="h-3.5 w-3.5" />;
    case 'messaging':
      return <MessageCircle className="h-3.5 w-3.5" />;
    case 'gallery':
      return <Image className="h-3.5 w-3.5" />;
    case 'browser':
      return <Globe className="h-3.5 w-3.5" />;
    case 'video':
      return <PlayCircle className="h-3.5 w-3.5" />;
    case 'gaming':
      return <Gamepad2 className="h-3.5 w-3.5" />;
  }
}

/**
 * Refined Obsidian ambient canvas for desktop edge-drawer preview.
 * On mobile (<640px), RimAI opens directly as a full-screen native-feel app.
 */
export function DemoBackdrop({
  side,
  activeAppId,
  onSelectApp,
  onChangeSide,
}: DemoBackdropProps) {
  const activeProfile = getAppContextProfile(activeAppId);
  const edgeX = side === 'left' ? '12%' : '88%';

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#04060c] select-none">
      {/* Subtle obsidian ambient light illuminating the active glass edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          background: [
            `radial-gradient(ellipse 46% 42% at ${edgeX} 24%, ${activeProfile.backdropTint}, transparent 72%)`,
            `radial-gradient(ellipse 42% 44% at ${edgeX} 76%, rgba(129, 140, 248, 0.22), transparent 74%)`,
            'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(15, 23, 42, 0.45), transparent 70%)',
          ].join(', '),
        }}
      />

      {/* Minimal ambient brand center (desktop only) */}
      <div
        aria-hidden="true"
        className="hidden sm:flex pointer-events-none absolute inset-0 flex-col items-center justify-center px-6 text-center"
      >
        <h1 className="text-5xl font-semibold tracking-[-0.03em] bg-gradient-to-b from-white/75 via-white/35 to-white/10 bg-clip-text text-transparent">
          Rim<span className="text-sky-300/75">AI</span>
        </h1>
        <p className="mt-2.5 text-[11px] tracking-[0.22em] uppercase text-white/25 font-medium">
          {activeProfile.name}
        </p>
      </div>

      {/* Subtle desktop-only simulator pill for testing app-context switching */}
      <div className="hidden sm:block fixed bottom-5 left-1/2 z-20 -translate-x-1/2 max-w-[92vw]">
        <div className="flex items-center gap-1 rounded-full border border-white/12 bg-black/50 px-2 py-1.5 backdrop-blur-2xl shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {APP_CONTEXT_PROFILES.map((profile) => {
              const active = profile.id === activeAppId;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectApp(profile.id)}
                  title={`${profile.name} (${profile.examples})`}
                  className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'border-white/25 bg-white/15 text-white'
                      : 'border-transparent text-white/50 hover:bg-white/8 hover:text-white/85'
                  }`}
                >
                  {renderAppIcon(profile.id)}
                  <span>{profile.shortName}</span>
                </button>
              );
            })}
          </div>

          <div className="mx-1 h-4 w-px shrink-0 bg-white/12" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onChangeSide(side === 'right' ? 'left' : 'right')}
            title={side === 'right' ? 'Sol kenara taşı' : 'Sağ kenara taşı'}
            aria-label={side === 'right' ? 'Çekmeceyi sol kenara taşı' : 'Çekmeceyi sağ kenara taşı'}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/8 px-2.5 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap"
          >
            {side === 'right' ? <PanelLeft className="h-3.5 w-3.5" /> : <PanelRight className="h-3.5 w-3.5" />}
            <span>{side === 'right' ? 'Sol' : 'Sağ'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
