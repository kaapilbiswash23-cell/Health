import React from "react";
import { X, Phone, HeartPulse, ShieldAlert } from "lucide-react";
import { EmergencyPublicSnapshot } from "../../core/database/vaultDb";
import { HealthDatabase } from "../../core/domain/types";

interface EmergencyCardModalProps {
  db?: HealthDatabase | null;
  snapshot?: EmergencyPublicSnapshot | null;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export function EmergencyCardModal({
  db,
  snapshot,
  onClose,
  onOpenSettings,
}: EmergencyCardModalProps) {
  const data: EmergencyPublicSnapshot | null = db
    ? {
        name: db.profile.name,
        blood_group: db.settings.emergency_card.show_blood_group
          ? db.profile.blood_group
          : "",
        organ_donor: db.settings.emergency_card.show_organ_donor
          ? db.profile.organ_donor
          : false,
        allergies: db.settings.emergency_card.show_allergies
          ? db.allergies
              .filter((a) => !a.deleted_at)
              .map((a) => ({
                substance: a.substance,
                reaction: a.reaction,
                severity: a.severity,
              }))
          : [],
        conditions: db.settings.emergency_card.show_conditions
          ? db.conditions
              .filter((c) => !c.deleted_at && c.status !== "resolved")
              .map((c) => ({ name: c.name, status: c.status }))
          : [],
        medications: db.settings.emergency_card.show_medications
          ? db.medications
              .filter((m) => !m.deleted_at)
              .map((m) => ({ name: m.name, strength: m.strength }))
          : [],
        contacts: db.settings.emergency_card.show_contacts
          ? db.emergency_contacts
              .filter((c) => !c.deleted_at)
              .sort((a, b) => a.priority - b.priority)
              .map((c) => ({ name: c.name, relation: c.relation, phone: c.phone }))
          : [],
        visibility: db.settings.emergency_card,
      }
    : snapshot ?? null;

  if (!data) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-card-title"
    >
      <div className="max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 shadow-xl">
        <div className="sticky top-0 z-10 bg-red-600 text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <HeartPulse className="w-5 h-5 shrink-0" />
            <div>
              <h2 id="emergency-card-title" className="text-base font-semibold">
                Emergency Medical Card
              </h2>
              <p className="text-xs text-red-100">
                {data.name || "Personal Profile"} · Self-reported summary
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emergency card"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-red-700/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {(data.visibility.show_blood_group || data.visibility.show_organ_donor) && (
            <div className="grid grid-cols-2 gap-4">
              {data.visibility.show_blood_group && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Blood Group</p>
                  <p className="text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 mt-1">
                    {data.blood_group || "Not specified"}
                  </p>
                </div>
              )}
              {data.visibility.show_organ_donor && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Organ Donor</p>
                  <p className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {data.organ_donor ? "Yes" : "No / Unspecified"}
                  </p>
                </div>
              )}
            </div>
          )}

          {data.visibility.show_allergies && (
            <section>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                Allergies
              </h3>
              {data.allergies.length === 0 ? (
                <p className="text-sm text-slate-500">No allergies listed.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.allergies.map((a, i) => (
                    <li key={i} className="py-2 flex items-baseline justify-between gap-4">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {a.substance}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400 text-right">
                        {a.severity} · {a.reaction}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {data.visibility.show_conditions && (
            <section>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Active Conditions
              </h3>
              {data.conditions.length === 0 ? (
                <p className="text-sm text-slate-500">No active conditions listed.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.conditions.map((c, i) => (
                    <li
                      key={i}
                      className="text-sm text-slate-800 dark:text-slate-200 flex items-baseline justify-between"
                    >
                      <span>{c.name}</span>
                      <span className="text-xs text-slate-500">{c.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {data.visibility.show_medications && (
            <section>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Current Medications
              </h3>
              {data.medications.length === 0 ? (
                <p className="text-sm text-slate-500">No current medications listed.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.medications.map((m, i) => (
                    <li key={i} className="text-sm text-slate-800 dark:text-slate-200">
                      {m.name} <span className="text-slate-500 font-mono text-xs">{m.strength}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {data.visibility.show_contacts && (
            <section>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Emergency Contacts
              </h3>
              {data.contacts.length === 0 ? (
                <p className="text-sm text-slate-500">No emergency contacts added.</p>
              ) : (
                <div className="space-y-2">
                  {data.contacts.map((c, i) => (
                    <a
                      key={i}
                      href={`tel:${c.phone}`}
                      className="min-h-[44px] flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {c.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {c.relation}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-mono text-teal-700 dark:text-teal-300">
                        <Phone className="w-4 h-4" />
                        {c.phone}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Only fields you choose appear here. On phones, also fill in Apple Medical ID or Android Emergency Info so responders can read it while locked.
            </p>
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Edit visible fields
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
