import React, { useState } from "react";
import { Lock, AlertTriangle, HeartPulse, FileUp } from "lucide-react";
import { useVault } from "../../app/VaultContext";
import { EmergencyCardModal } from "../emergency/EmergencyCardModal";

export function LockedScreen() {
  const { unlockWithPin, emergencySnapshot, restoreFromEncryptedBackupFile } =
    useVault();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showEmergency, setShowEmergency] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [backupText, setBackupText] = useState<string | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const ok = await unlockWithPin(pin);
    if (!ok) {
      setError("Incorrect passcode. Try again.");
      setPin("");
    }
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupText || !passphrase) return;
    try {
      await restoreFromEncryptedBackupFile(backupText, passphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not decrypt backup.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              MediCare Locked
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Health records stay hidden until unlocked
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Passcode
            </span>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-mono tracking-widest"
            />
          </label>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
          >
            Unlock Vault
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {emergencySnapshot && (
            <button
              type="button"
              onClick={() => setShowEmergency(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors"
            >
              <HeartPulse className="w-4 h-4" />
              Emergency Card
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRestore((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <FileUp className="w-4 h-4" />
            Restore backup
          </button>
        </div>

        {showRestore && (
          <form onSubmit={handleRestore} className="space-y-3 pt-2">
            <input
              type="file"
              accept=".json,.enc"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setBackupText(await f.text());
              }}
              className="block w-full text-xs text-slate-600 dark:text-slate-400"
            />
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Backup passphrase"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={!backupText || !passphrase}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-50"
            >
              Decrypt & Restore
            </button>
          </form>
        )}
      </div>

      {showEmergency && emergencySnapshot && (
        <EmergencyCardModal
          snapshot={emergencySnapshot}
          onClose={() => setShowEmergency(false)}
        />
      )}
    </div>
  );
}

export function KeyRecoveryScreen() {
  const { restoreFromEncryptedBackupFile, eraseAllData } = useVault();
  const [backupText, setBackupText] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupText || !passphrase) return;
    setError(null);
    try {
      await restoreFromEncryptedBackupFile(backupText, passphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to decrypt backup.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 shrink-0 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Encryption key unavailable
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Encrypted health records exist on this device, but the local encryption key cannot be read. MediCare never erases your data silently. Restore from your encrypted backup file below.
            </p>
          </div>
        </div>

        <form onSubmit={handleRestore} className="space-y-3 pt-2">
          <input
            type="file"
            accept=".json,.enc"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setBackupText(await f.text());
            }}
            className="block w-full text-xs text-slate-600 dark:text-slate-400"
          />
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Backup passphrase"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={!backupText || !passphrase}
            className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-50"
          >
            Restore from Encrypted Backup
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          {!confirmErase ? (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="min-h-[44px] text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
            >
              Start fresh and permanently erase unreadable vault
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-red-600 dark:text-red-400">
                This permanently deletes all local encrypted records and cannot be undone.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => eraseAllData()}
                  className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-xs font-medium"
                >
                  Confirm Permanent Erase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmErase(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
