import React, { useState } from "react";
import { X, Lock, Download, Upload, Trash2, Plus } from "lucide-react";
import { useVault } from "../../app/VaultContext";
import { localTimeZone, newUuid, nowIso } from "../../core/domain/rules";

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const {
    db,
    updateDb,
    setAppLockPin,
    lockNow,
    exportEncryptedBackupFile,
    restoreFromEncryptedBackupFile,
    eraseAllData,
    pushToast,
  } = useVault();

  const [tab, setTab] = useState<
    "profile" | "emergency" | "security" | "backup"
  >("profile");

  const [newPin, setNewPin] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [restorePass, setRestorePass] = useState("");
  const [restoreText, setRestoreText] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  // Quick add allergy / condition / emergency contact
  const [allergySub, setAllergySub] = useState("");
  const [allergyReact, setAllergyReact] = useState("");
  const [allergySev, setAllergySev] = useState<"mild" | "moderate" | "severe">(
    "moderate"
  );
  const [condName, setCondName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactRel, setContactRel] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  if (!db) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="max-w-3xl w-full max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="settings-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Profile & Vault Settings
            </h2>
            <p className="text-xs text-slate-500">
              All settings and health records remain encrypted on this device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 sm:px-6 pt-3 border-b border-slate-100 dark:border-slate-800 flex flex-nowrap overflow-x-auto gap-2">
          {(
            [
              ["profile", "Profile & Medical"],
              ["emergency", "Emergency Card"],
              ["security", "Theme, Units & Lock"],
              ["backup", "Backup & Erase"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 whitespace-nowrap min-h-[40px] px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                tab === id
                  ? "border-teal-600 text-teal-700 dark:text-teal-400"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {tab === "profile" && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium">Name</span>
                  <input
                    type="text"
                    value={db.profile.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      void updateDb((d) => {
                        d.profile.name = val;
                        d.profile.updated_at = nowIso();
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Date of Birth</span>
                  <input
                    type="date"
                    value={db.profile.birth_date}
                    onChange={(e) => {
                      const val = e.target.value;
                      void updateDb((d) => {
                        d.profile.birth_date = val;
                        return d;
                      });
                    }}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium">Blood Group</span>
                  <select
                    value={db.profile.blood_group}
                    onChange={(e) => {
                      const val = e.target.value;
                      void updateDb((d) => {
                        d.profile.blood_group = val;
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="">Not specified</option>
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2.5 pt-6 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={db.profile.organ_donor}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      void updateDb((d) => {
                        d.profile.organ_donor = checked;
                        return d;
                      });
                    }}
                    className="w-4 h-4 accent-teal-600"
                  />
                  <span className="text-sm">Registered organ donor</span>
                </label>
              </div>

              {/* Allergies */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold">Allergies</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={allergySub}
                    onChange={(e) => setAllergySub(e.target.value)}
                    placeholder="Substance"
                    className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="text"
                    value={allergyReact}
                    onChange={(e) => setAllergyReact(e.target.value)}
                    placeholder="Reaction"
                    className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <select
                    value={allergySev}
                    onChange={(e) =>
                      setAllergySev(e.target.value as "mild" | "moderate" | "severe")
                    }
                    className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!allergySub.trim()) return;
                      const ts = nowIso();
                      void updateDb((d) => {
                        d.allergies.push({
                          id: newUuid(),
                          profile_id: d.profile.id,
                          created_at: ts,
                          updated_at: ts,
                          deleted_at: null,
                          time_zone: localTimeZone(),
                          substance: allergySub.trim(),
                          reaction: allergyReact.trim() || "Reported",
                          severity: allergySev,
                        });
                        return d;
                      });
                      setAllergySub("");
                      setAllergyReact("");
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                {db.allergies
                  .filter((a) => !a.deleted_at)
                  .map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span>
                        <strong>{a.substance}</strong> · {a.severity} · {a.reaction}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateDb((d) => {
                            const t = d.allergies.find((x) => x.id === a.id);
                            if (t) t.deleted_at = nowIso();
                            return d;
                          })
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>

              {/* Conditions */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold">Conditions</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={condName}
                    onChange={(e) => setCondName(e.target.value)}
                    placeholder="Condition name"
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!condName.trim()) return;
                      const ts = nowIso();
                      void updateDb((d) => {
                        d.conditions.push({
                          id: newUuid(),
                          profile_id: d.profile.id,
                          created_at: ts,
                          updated_at: ts,
                          deleted_at: null,
                          time_zone: localTimeZone(),
                          name: condName.trim(),
                          status: "active",
                          since: String(new Date().getFullYear()),
                          notes: "",
                        });
                        return d;
                      });
                      setCondName("");
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-teal-600 text-white text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
                {db.conditions
                  .filter((c) => !c.deleted_at)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span>
                        <strong>{c.name}</strong> · {c.status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateDb((d) => {
                            const t = d.conditions.find((x) => x.id === c.id);
                            if (t) t.deleted_at = nowIso();
                            return d;
                          })
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>

              {/* Emergency Contacts */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold">Emergency Contacts</h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Name"
                    className="sm:col-span-4 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="text"
                    value={contactRel}
                    onChange={(e) => setContactRel(e.target.value)}
                    placeholder="Relation"
                    className="sm:col-span-3 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Phone"
                    className="sm:col-span-3 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!contactName.trim() || !contactPhone.trim()) return;
                      const ts = nowIso();
                      void updateDb((d) => {
                        d.emergency_contacts.push({
                          id: newUuid(),
                          profile_id: d.profile.id,
                          created_at: ts,
                          updated_at: ts,
                          deleted_at: null,
                          time_zone: localTimeZone(),
                          name: contactName.trim(),
                          relation: contactRel.trim() || "Contact",
                          phone: contactPhone.trim(),
                          priority: d.emergency_contacts.length + 1,
                        });
                        return d;
                      });
                      setContactName("");
                      setContactRel("");
                      setContactPhone("");
                    }}
                    className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-teal-600 text-white text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
                {db.emergency_contacts
                  .filter((c) => !c.deleted_at)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span>
                        <strong>{c.name}</strong> ({c.relation}) ·{" "}
                        <span className="font-mono">{c.phone}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateDb((d) => {
                            const t = d.emergency_contacts.find((x) => x.id === c.id);
                            if (t) t.deleted_at = nowIso();
                            return d;
                          })
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === "emergency" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Choose which fields appear on your Emergency Card and whether it can be opened from the App Lock screen.
              </p>
              {(
                [
                  ["allow_without_lock", "Allow Emergency Card on Lock Screen"],
                  ["show_blood_group", "Show Blood Group"],
                  ["show_organ_donor", "Show Organ Donor Status"],
                  ["show_allergies", "Show Allergies"],
                  ["show_conditions", "Show Active Conditions"],
                  ["show_medications", "Show Current Medications"],
                  ["show_contacts", "Show Emergency Contacts"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="min-h-[40px] flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 cursor-pointer"
                >
                  <span className="text-sm text-slate-800 dark:text-slate-200">
                    {label}
                  </span>
                  <input
                    type="checkbox"
                    checked={db.settings.emergency_card[key]}
                    onChange={(e) => {
                      const val = e.target.checked;
                      void updateDb((d) => {
                        d.settings.emergency_card[key] = val;
                        return d;
                      });
                    }}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              ))}
            </div>
          )}

          {tab === "security" && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium">Theme</span>
                  <select
                    value={db.settings.theme}
                    onChange={(e) => {
                      const val = e.target.value as "light" | "dark" | "system";
                      void updateDb((d) => {
                        d.settings.theme = val;
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="system">Follow system</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Weight Unit</span>
                  <select
                    value={db.settings.unit_prefs.weight}
                    onChange={(e) => {
                      const val = e.target.value as "kg" | "lb";
                      void updateDb((d) => {
                        d.settings.unit_prefs.weight = val;
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="kg">Kilograms (kg)</option>
                    <option value="lb">Pounds (lb)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Temperature Unit</span>
                  <select
                    value={db.settings.unit_prefs.temperature}
                    onChange={(e) => {
                      const val = e.target.value as "C" | "F";
                      void updateDb((d) => {
                        d.settings.unit_prefs.temperature = val;
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="C">Celsius (°C)</option>
                    <option value="F">Fahrenheit (°F)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Blood Glucose Unit</span>
                  <select
                    value={db.settings.unit_prefs.glucose}
                    onChange={(e) => {
                      const val = e.target.value as "mg/dL" | "mmol/L";
                      void updateDb((d) => {
                        d.settings.unit_prefs.glucose = val;
                        return d;
                      });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="mg/dL">mg/dL</option>
                    <option value="mmol/L">mmol/L</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between py-3 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                <div>
                  <span className="text-sm font-medium">
                    Show medicine names in reminders
                  </span>
                  <p className="text-xs text-slate-500">
                    Off by default for lock-screen privacy (&ldquo;Time for your medicine&rdquo;)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={db.settings.show_med_names_in_notifications}
                  onChange={(e) => {
                    const val = e.target.checked;
                    void updateDb((d) => {
                      d.settings.show_med_names_in_notifications = val;
                      return d;
                    });
                  }}
                  className="w-4 h-4 accent-teal-600"
                />
              </label>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">App Lock Passcode</h3>
                    <p className="text-xs text-slate-500">
                      Status: {db.settings.lock_enabled ? "Enabled" : "Disabled"}
                    </p>
                  </div>
                  {db.settings.lock_enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        lockNow();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Lock now
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="New 4+ digit PIN"
                    className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                  <button
                    type="button"
                    disabled={newPin.trim().length < 4}
                    onClick={async () => {
                      await setAppLockPin(newPin.trim());
                      setNewPin("");
                      pushToast("App Lock PIN updated");
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-teal-600 text-white text-xs font-medium disabled:opacity-50"
                  >
                    Set PIN
                  </button>
                  {db.settings.lock_enabled && (
                    <button
                      type="button"
                      onClick={async () => {
                        await setAppLockPin(null);
                        pushToast("App Lock disabled");
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
                    >
                      Disable Lock
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "backup" && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">
                  Export Passphrase-Encrypted Backup
                </h3>
                <p className="text-xs text-slate-500">
                  Creates a portable `.medicare.enc.json` file encrypted with PBKDF2-SHA256 + AES-256-GCM including all attachments. Keep your passphrase safe — there is no cloud recovery.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={backupPass}
                    onChange={(e) => setBackupPass(e.target.value)}
                    placeholder="Passphrase (min 6 characters)"
                    className="w-full sm:w-auto sm:flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="button"
                    disabled={backupPass.trim().length < 6}
                    onClick={async () => {
                      setBackupErr(null);
                      try {
                        await exportEncryptedBackupFile(backupPass);
                        setBackupPass("");
                        pushToast("Encrypted backup downloaded");
                      } catch (err) {
                        setBackupErr(
                          err instanceof Error ? err.message : "Export failed."
                        );
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-teal-600 text-white text-xs font-medium disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    Export Encrypted Backup
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold">Restore from Encrypted Backup</h3>
                <input
                  type="file"
                  accept=".json,.enc"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setRestoreText(await f.text());
                  }}
                  className="block w-full text-xs text-slate-500"
                />
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={restorePass}
                    onChange={(e) => setRestorePass(e.target.value)}
                    placeholder="Backup passphrase"
                    className="w-full sm:w-auto sm:flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="button"
                    disabled={!restoreText || !restorePass}
                    onClick={async () => {
                      if (!restoreText) return;
                      setBackupErr(null);
                      try {
                        await restoreFromEncryptedBackupFile(restoreText, restorePass);
                        setRestorePass("");
                        setRestoreText(null);
                        pushToast("Vault restored from encrypted backup");
                        onClose();
                      } catch (err) {
                        setBackupErr(
                          err instanceof Error
                            ? err.message
                            : "Incorrect passphrase or invalid file."
                        );
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    Restore Vault
                  </button>
                </div>
                {backupErr && (
                  <p className="text-xs text-red-600 dark:text-red-400">{backupErr}</p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold text-red-600 dark:text-red-400">
                  Permanently Erase All Data
                </h3>
                {!confirmErase ? (
                  <button
                    type="button"
                    onClick={() => setConfirmErase(true)}
                    className="min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    Erase local vault
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await eraseAllData();
                        onClose();
                      }}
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
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
