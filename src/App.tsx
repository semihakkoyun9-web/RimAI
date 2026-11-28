import { useEffect, useState } from 'react';
import { DemoBackdrop } from './components/DemoBackdrop';
import { EdgeGlassDrawer } from './components/EdgeGlassDrawer';
import {
  isAppleMobileDevice,
  loadAdminEmailSession,
  loadEdgePreferences,
  resolveEffectiveDisplayMode,
  saveAdminEmailSession,
  saveEdgePreferences,
  type AppContextId,
  type DisplayMode,
  type EdgePreferences,
} from './core/appContext';
import { clampHandleTopPercent, type EdgeSide } from './core/drawerGesture';

export default function App() {
  const [prefs, setPrefs] = useState<EdgePreferences>(() => loadEdgePreferences());
  const [adminEmail, setAdminEmail] = useState<string | null>(() => loadAdminEmailSession());
  const isAppleMobile = isAppleMobileDevice();

  useEffect(() => {
    saveEdgePreferences(prefs);
  }, [prefs]);

  const handleSideChange = (side: EdgeSide) => {
    setPrefs((prev) => (prev.side === side ? prev : { ...prev, side }));
  };

  const handleTopPercentChange = (percent: number) => {
    const clamped = clampHandleTopPercent(percent);
    setPrefs((prev) =>
      prev.handleTopPercent === clamped ? prev : { ...prev, handleTopPercent: clamped }
    );
  };

  const handleAppContextChange = (activeAppId: AppContextId) => {
    setPrefs((prev) => (prev.activeAppId === activeAppId ? prev : { ...prev, activeAppId }));
  };

  const handleDisplayModeChange = (mode: DisplayMode) => {
    const effective = resolveEffectiveDisplayMode(mode, isAppleMobile);
    setPrefs((prev) => (prev.displayMode === effective ? prev : { ...prev, displayMode: effective }));
  };

  const handleAdminSessionChange = (email: string | null) => {
    saveAdminEmailSession(email);
    setAdminEmail(email);
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden">
      <DemoBackdrop
        side={prefs.side}
        activeAppId={prefs.activeAppId}
        onSelectApp={handleAppContextChange}
        onChangeSide={handleSideChange}
      />
      <EdgeGlassDrawer
        side={prefs.side}
        handleTopPercent={prefs.handleTopPercent}
        activeAppId={prefs.activeAppId}
        displayMode={resolveEffectiveDisplayMode(prefs.displayMode, isAppleMobile)}
        isAppleMobile={isAppleMobile}
        adminEmail={adminEmail}
        onChangeSide={handleSideChange}
        onChangeHandleTopPercent={handleTopPercentChange}
        onChangeActiveApp={handleAppContextChange}
        onChangeDisplayMode={handleDisplayModeChange}
        onAdminSessionChange={handleAdminSessionChange}
      />
    </main>
  );
}
