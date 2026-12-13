import React, { useState } from "react";
import { ShieldCheck, Lock, FileUp, ArrowRight, Check } from "lucide-react";
import { useVault } from "../../app/VaultContext";

export function OnboardingView() {
  const { completeOnboarding, restoreFromEncryptedBackupFile } = useVault();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState("");
  const [pendingBackupText, setPendingBackupText] = useState<string | null>(null);

  const handleFinish = async (mode: "blank" | "sample") => {
    setBusy(true);
    try {
      await completeOnboarding({
        mode,
        name,
        birthDate,
        bloodGroup,
        pin: pin.trim().length >= 4 ? pin.trim() : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError(null);
    const text = await file.text();
    setPendingBackupText(text);
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBackupText || !restorePassphrase) return;
    setBusy(true);
    setRestoreError(null);
    try {
      await restoreFromEncryptedBackupFile(pendingBackupText, restorePassphrase);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : "Incorrect passphrase or invalid backup file."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center px-4 py-12">
      <div className="max-w-3xl w-full mx-auto">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              MediCare · Personal Health OS
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1 text-balance">
              Your private health logbook, encrypted on this device
            </h1>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Step {step} of 3
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Offline by default. No account required.
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  All medicines, vitals, symptoms, lab results, and attachments are encrypted with a 256-bit AES-GCM key stored locally on this device. Nothing leaves your browser unless you explicitly turn on the optional AI Assistant or export a file yourself.
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Informational only
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    No diagnosis, no dose changes, and no app-invented health scores.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Honest gaps
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Unlogged days appear as empty gaps, never filled in as zero.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Full ownership
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Export PDF reports, passphrase-encrypted backups, or erase everything anytime.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
                  >
                    Continue setup
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleFinish("sample")}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors"
                  >
                    Explore with sample health data
                  </button>
                </div>
                <label className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <FileUp className="w-4 h-4" />
                  Restore encrypted backup
                  <input
                    type="file"
                    accept=".json,.enc"
                    className="hidden"
                    onChange={handleBackupFilePick}
                  />
                </label>
              </div>

              {pendingBackupText && (
                <form
                  onSubmit={handleRestore}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Enter backup passphrase to decrypt and restore
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={restorePassphrase}
                      onChange={(e) => setRestorePassphrase(e.target.value)}
                      placeholder="Backup passphrase"
                      className="w-full sm:w-auto sm:flex-1 min-w-0 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy || !restorePassphrase}
                      className="min-h-[44px] px-4 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50"
                    >
                      {busy ? "Decrypting..." : "Restore Vault"}
                    </button>
                  </div>
                  {restoreError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{restoreError}</p>
                  )}
                </form>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Personal profile
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Stored locally for your Emergency Card and self-reported PDF exports. All fields are optional.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full name
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maya Lin"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Date of birth
                  </span>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Blood group
                  </span>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Not specified</option>
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
                >
                  Next: App lock
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 mb-4">
                  <Lock className="w-5 h-5" />
                </div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Optional app lock & permissions
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Set an optional 4+ digit passcode to lock MediCare after inactivity. Notifications and camera/file permissions are requested only when you use those features.
                </p>
              </div>

              <label className="block max-w-xs space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  App Lock PIN (leave blank to skip)
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="4–8 digits"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tracking-widest"
                />
              </label>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reminder: On mobile devices, lock-screen medical info also belongs in Apple Medical ID or Android Emergency Information so first responders can view it if your phone is locked.
              </p>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Back
                </button>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleFinish("blank")}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Create blank vault
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleFinish("sample")}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
                  >
                    <Check className="w-4 h-4" />
                    Start with sample data
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
