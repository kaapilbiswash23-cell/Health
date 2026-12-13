import React, { useState } from "react";
import {
  CalendarCheck,
  Activity,
  FolderLock,
  Stethoscope,
  Sparkles,
  User,
  Lock,
  HeartPulse,
  RotateCcw,
  X,
} from "lucide-react";
import { VaultProvider, useVault } from "./app/VaultContext";
import { MainTab, TrackSubTab } from "./core/domain/types";
import { OnboardingView } from "./features/onboarding/OnboardingView";
import {
  KeyRecoveryScreen,
  LockedScreen,
} from "./features/security/LockAndRecoveryViews";
import { TodayView } from "./features/dashboard/TodayView";
import { TrackView } from "./features/track/TrackView";
import { RecordsView } from "./features/records/RecordsView";
import { CareView } from "./features/care/CareView";
import { AssistantView } from "./features/assistant/AssistantView";
import { EmergencyCardModal } from "./features/emergency/EmergencyCardModal";
import { SettingsModal } from "./features/settings/SettingsModal";

function MediCareShell() {
  const { status, db, toasts, dismissToast, lockNow } = useVault();
  const [activeTab, setActiveTab] = useState<MainTab>("today");
  const [trackSubTab, setTrackSubTab] = useState<TrackSubTab>("medicines");
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="text-sm text-slate-500">Unlocking encrypted vault...</p>
      </div>
    );
  }

  if (status === "key_missing") {
    return <KeyRecoveryScreen />;
  }

  if (status === "locked") {
    return <LockedScreen />;
  }

  if (!db || !db.onboarding_completed) {
    return <OnboardingView />;
  }

  const navItems: {
    id: MainTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "today", label: "Today", icon: CalendarCheck },
    { id: "track", label: "Track", icon: Activity },
    { id: "records", label: "Records", icon: FolderLock },
    { id: "care", label: "Care", icon: Stethoscope },
    { id: "assistant", label: "Assistant", icon: Sparkles },
  ];

  const handleNavigate = (tab: MainTab, sub?: TrackSubTab) => {
    setActiveTab(tab);
    if (sub) setTrackSubTab(sub);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-6 justify-between no-print">
        <div className="space-y-6">
          <div className="px-2">
            <span className="text-lg font-bold tracking-tight font-display text-slate-900 dark:text-slate-100">
              MediCare
            </span>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setEmergencyOpen(true)}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-medium text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors"
          >
            <HeartPulse className="w-4 h-4 shrink-0" />
            <span>Emergency Card</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <User className="w-4 h-4 shrink-0" />
              <span className="truncate">{db.profile.name || "Profile & Settings"}</span>
            </span>
          </button>

          {db.settings.lock_enabled && (
            <button
              type="button"
              onClick={lockNow}
              className="w-full min-h-[40px] flex items-center gap-2 px-3 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Vault</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar (compact <=52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 no-print">
        <span className="text-base font-bold font-display tracking-tight whitespace-nowrap shrink-0">
          MediCare
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEmergencyOpen(true)}
            aria-label="Emergency Card"
            className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <HeartPulse className="w-3.5 h-3.5" />
            <span>Emergency</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Profile and settings"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center"
          >
            <User className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 overflow-x-hidden lg:pl-60 pb-20 lg:pb-12">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8">
          {activeTab === "today" && (
            <TodayView
              onNavigateTab={handleNavigate}
              onOpenEmergency={() => setEmergencyOpen(true)}
            />
          )}
          {activeTab === "track" && (
            <TrackView
              subTab={trackSubTab}
              onChangeSubTab={setTrackSubTab}
            />
          )}
          {activeTab === "records" && <RecordsView />}
          {activeTab === "care" && <CareView />}
          {activeTab === "assistant" && <AssistantView />}
        </div>
      </main>

      {/* Mobile Bottom 5-Tab Bar (compact 60px -> combined top+bottom <=15% mobile height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center no-print"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? "text-teal-700 dark:text-teal-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Undo Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto z-40 space-y-2 sm:max-w-sm sm:w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs"
            >
              <span>{t.message}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    t.onUndo();
                    dismissToast(t.id);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-teal-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {emergencyOpen && (
        <EmergencyCardModal
          db={db}
          onClose={() => setEmergencyOpen(false)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {settingsOpen && (
        <SettingsModal onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <VaultProvider>
      <MediCareShell />
    </VaultProvider>
  );
}
