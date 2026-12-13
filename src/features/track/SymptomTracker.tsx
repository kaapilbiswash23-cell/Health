import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import { BarTrendChart, ChartPoint } from "../../core/design/Charts";
import {
  formatDateTime,
  localTimeZone,
  newUuid,
  nowIso,
  toLocalDateKey,
} from "../../core/domain/rules";
import {
  SYMPTOM_CATEGORIES,
  findSymptomOption,
  requiresEmergencyCarePrompt,
} from "../../core/domain/symptomsCatalog";
import { SymptomEntry } from "../../core/domain/types";

interface DraftSymptomItem {
  key: string;
  symptom: string;
  category: string;
  severity: number;
  askBodyLocation: boolean;
  suggestedLocations: string[];
  bodyLocation: string;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function SymptomTracker() {
  const { db, updateDb, pushToast } = useVault();

  const [catalogSearch, setCatalogSearch] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [draftItems, setDraftItems] = useState<DraftSymptomItem[]>([]);
  const [startedAtInput, setStartedAtInput] = useState(() =>
    toLocalDateTimeInputValue(new Date())
  );
  const [triggersInput, setTriggersInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [chartDays, setChartDays] = useState<14 | 30>(14);
  const [historyFilter, setHistoryFilter] = useState("");

  const activeSymptoms = useMemo(
    () =>
      (db?.symptom_entries ?? [])
        .filter((s) => !s.deleted_at)
        .sort((a, b) => (b.started_at > a.started_at ? 1 : -1)),
    [db?.symptom_entries]
  );

  // Derive up to 6 most recently logged distinct symptoms for quick re-selection
  const recentlyUsed = useMemo(() => {
    const seen = new Set<string>();
    const list: { symptom: string; category: string }[] = [];
    for (const entry of activeSymptoms) {
      const norm = entry.symptom.trim().toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      const opt = findSymptomOption(entry.symptom);
      list.push({
        symptom: entry.symptom,
        category: entry.category || opt?.categoryLabel || "Other",
      });
      if (list.length >= 6) break;
    }
    return list;
  }, [activeSymptoms]);

  const filteredCategories = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return SYMPTOM_CATEGORIES;
    return SYMPTOM_CATEGORIES.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          group.label.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [catalogSearch]);

  const chartPoints: ChartPoint[] = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of activeSymptoms) {
      const key = toLocalDateKey(s.started_at);
      byDate.set(key, Math.max(byDate.get(key) ?? 0, s.severity));
    }
    const pts: ChartPoint[] = [];
    const now = new Date();
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = toLocalDateKey(d.toISOString());
      pts.push({
        dateKey: key,
        label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        value: byDate.has(key) ? byDate.get(key)! : null,
      });
    }
    return pts;
  }, [activeSymptoms, chartDays]);

  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return activeSymptoms;
    return activeSymptoms.filter((s) =>
      [s.symptom, s.category, s.body_location, s.triggers, s.notes]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q))
    );
  }, [activeSymptoms, historyFilter]);

  if (!db) return null;

  const emergencyCheck = requiresEmergencyCarePrompt(
    draftItems.map((d) => ({ symptom: d.symptom, severity: d.severity }))
  );

  const toggleSymptomSelection = (symptomLabel: string, categoryLabel?: string) => {
    const norm = symptomLabel.trim().toLowerCase();
    if (!norm) return;

    // In edit mode, replace the single edited symptom name
    if (editingId) {
      const opt = findSymptomOption(symptomLabel);
      setDraftItems([
        {
          key: norm,
          symptom: symptomLabel,
          category: categoryLabel || opt?.categoryLabel || "Other",
          severity: draftItems[0]?.severity ?? 4,
          askBodyLocation: opt?.askBodyLocation ?? true,
          suggestedLocations: opt?.suggestedLocations ?? [],
          bodyLocation: draftItems[0]?.bodyLocation ?? "",
        },
      ]);
      return;
    }

    setDraftItems((prev) => {
      const exists = prev.some((p) => p.key === norm);
      if (exists) {
        return prev.filter((p) => p.key !== norm);
      }
      const opt = findSymptomOption(symptomLabel);
      return [
        ...prev,
        {
          key: norm,
          symptom: opt?.label ?? symptomLabel.trim(),
          category: categoryLabel || opt?.categoryLabel || "Other",
          severity: 4,
          askBodyLocation: opt ? opt.askBodyLocation : true,
          suggestedLocations: opt?.suggestedLocations ?? [],
          bodyLocation: "",
        },
      ];
    });
  };

  const handleAddCustomSymptom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = customInput.trim();
    if (!cleaned) return;
    const norm = cleaned.toLowerCase();
    const opt = findSymptomOption(cleaned);

    if (editingId) {
      setDraftItems([
        {
          key: norm,
          symptom: opt?.label ?? cleaned,
          category: opt?.categoryLabel ?? "Other",
          severity: draftItems[0]?.severity ?? 4,
          askBodyLocation: opt ? opt.askBodyLocation : true,
          suggestedLocations: opt?.suggestedLocations ?? [],
          bodyLocation: draftItems[0]?.bodyLocation ?? "",
        },
      ]);
      setCustomInput("");
      return;
    }

    setDraftItems((prev) => {
      if (prev.some((p) => p.key === norm)) return prev;
      return [
        ...prev,
        {
          key: norm,
          symptom: opt?.label ?? cleaned,
          category: opt?.categoryLabel ?? "Other",
          severity: 4,
          askBodyLocation: opt ? opt.askBodyLocation : true,
          suggestedLocations: opt?.suggestedLocations ?? [],
          bodyLocation: "",
        },
      ];
    });
    setCustomInput("");
  };

  const updateDraftItem = (
    key: string,
    patch: Partial<Pick<DraftSymptomItem, "severity" | "bodyLocation">>
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setDraftItems([]);
    setStartedAtInput(toLocalDateTimeInputValue(new Date()));
    setTriggersInput("");
    setNotesInput("");
    setCustomInput("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) return;

    const ts = nowIso();
    const tz = localTimeZone();
    const parsedStart = new Date(startedAtInput);
    const startedIso = Number.isNaN(parsedStart.getTime())
      ? ts
      : parsedStart.toISOString();

    if (editingId) {
      const edited = draftItems[0];
      await updateDb((draft) => {
        const s = draft.symptom_entries.find((x) => x.id === editingId);
        if (s) {
          s.symptom = edited.symptom;
          s.category = edited.category;
          s.body_location = edited.bodyLocation.trim() || undefined;
          s.severity = edited.severity;
          s.started_at = startedIso;
          s.triggers = triggersInput.trim();
          s.notes = notesInput.trim();
          s.updated_at = ts;
        }
        return draft;
      });
      resetForm();
      pushToast(`Updated "${edited.symptom}"`);
      return;
    }

    const createdIds: string[] = [];
    await updateDb((draft) => {
      for (const item of draftItems) {
        const id = newUuid();
        createdIds.push(id);
        draft.symptom_entries.push({
          id,
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          symptom: item.symptom,
          category: item.category,
          body_location: item.bodyLocation.trim() || undefined,
          severity: item.severity,
          started_at: startedIso,
          ended_at: null,
          triggers: triggersInput.trim(),
          notes: notesInput.trim(),
        });
      }
      return draft;
    });

    const count = draftItems.length;
    resetForm();
    pushToast(
      count === 1 ? "Symptom saved" : `Saved ${count} symptoms`,
      () => {
        void updateDb((draft) => {
          const delTs = nowIso();
          for (const id of createdIds) {
            const target = draft.symptom_entries.find((x) => x.id === id);
            if (target) target.deleted_at = delTs;
          }
          return draft;
        });
      }
    );
  };

  const startEditingEntry = (s: SymptomEntry) => {
    const opt = findSymptomOption(s.symptom);
    setEditingId(s.id);
    setDraftItems([
      {
        key: s.symptom.trim().toLowerCase(),
        symptom: s.symptom,
        category: s.category || opt?.categoryLabel || "Other",
        severity: s.severity,
        askBodyLocation: opt ? opt.askBodyLocation : true,
        suggestedLocations: opt?.suggestedLocations ?? [],
        bodyLocation: s.body_location ?? "",
      },
    ]);
    setStartedAtInput(toLocalDateTimeInputValue(new Date(s.started_at)));
    setTriggersInput(s.triggers);
    setNotesInput(s.notes);
  };

  const softDeleteSymptom = async (id: string, name: string) => {
    await updateDb((draft) => {
      const s = draft.symptom_entries.find((x) => x.id === id);
      if (s) s.deleted_at = nowIso();
      return draft;
    });
    pushToast(`Deleted symptom "${name}"`, () => {
      void updateDb((draft) => {
        const s = draft.symptom_entries.find((x) => x.id === id);
        if (s) s.deleted_at = null;
        return draft;
      });
    });
  };

  return (
    <div className="space-y-6">
      {/* Immediate Emergency Banner when chest pain, breathing difficulty, or severe pain (8-10/10) is selected */}
      {emergencyCheck.triggered && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 max-w-2xl">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-red-900 dark:text-red-100">
                Get emergency medical care now
              </h2>
              <p className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                You selected {emergencyCheck.reasons.join(" and ")}. Please call emergency services or go to the nearest emergency department immediately. MediCare is a personal logbook only and cannot diagnose conditions or suggest medicines.
              </p>
            </div>
          </div>
          <a
            href="tel:911"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 transition-colors"
          >
            <Phone className="w-4 h-4" />
            Call Emergency (911)
          </a>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Symptom Selector & Logger (6 cols) */}
        <section className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? "Edit Logged Symptom" : "What symptoms are you having?"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {editingId
                  ? "Update details below or cancel to log new symptoms."
                  : "Select one or several symptoms at once, or type your own."}
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Cancel edit
              </button>
            )}
          </div>

          {/* Search catalog */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Search symptoms (e.g. headache, acidity, cough)..."
              aria-label="Search symptom list"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          {/* Recently Used */}
          {recentlyUsed.length > 0 && !catalogSearch.trim() && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Recently used
              </p>
              <div className="flex flex-wrap gap-2">
                {recentlyUsed.map((item) => {
                  const selected = draftItems.some(
                    (d) => d.key === item.symptom.toLowerCase()
                  );
                  return (
                    <button
                      key={item.symptom}
                      type="button"
                      onClick={() =>
                        toggleSymptomSelection(item.symptom, item.category)
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                        selected
                          ? "bg-teal-600 border-teal-600 text-white"
                          : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      {item.symptom}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Categorized Choices */}
          <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
            {filteredCategories.map((group) => (
              <div key={group.id} className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {group.label}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {group.items.map((opt) => {
                    const selected = draftItems.some(
                      (d) => d.key === opt.label.toLowerCase()
                    );
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          toggleSymptomSelection(opt.label, group.label)
                        }
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                          selected
                            ? opt.isUrgentSymptom
                              ? "bg-red-600 border-red-600 text-white"
                              : "bg-teal-600 border-teal-600 text-white"
                            : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Other: type my own symptom */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Other
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomSymptom();
                    }
                  }}
                  placeholder="Type your own symptom..."
                  aria-label="Type your own symptom"
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => handleAddCustomSymptom()}
                  disabled={!customInput.trim()}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Details form once at least 1 symptom is chosen */}
          {draftItems.length > 0 && (
            <form
              onSubmit={handleSave}
              className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Selected ({draftItems.length})
                </h3>
                {!editingId && draftItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDraftItems([])}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {draftItems.map((item) => (
                  <div
                    key={item.key}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.symptom}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                          · {item.category}
                        </span>
                      </div>
                      {!editingId && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((x) => x.key !== item.key)
                            )
                          }
                          aria-label={`Remove ${item.symptom}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Severity (0–10)
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.severity >= 8
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {item.severity}/10
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        value={item.severity}
                        onChange={(e) =>
                          updateDraftItem(item.key, {
                            severity: Number(e.target.value),
                          })
                        }
                        className="w-full accent-teal-600"
                      />
                    </label>

                    {item.askBodyLocation && (
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Body location (optional)
                        </label>
                        {item.suggestedLocations.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.suggestedLocations.map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                onClick={() =>
                                  updateDraftItem(item.key, {
                                    bodyLocation:
                                      item.bodyLocation === loc ? "" : loc,
                                  })
                                }
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                                  item.bodyLocation === loc
                                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {loc}
                              </button>
                            ))}
                          </div>
                        )}
                        <input
                          type="text"
                          value={item.bodyLocation}
                          onChange={(e) =>
                            updateDraftItem(item.key, {
                              bodyLocation: e.target.value,
                            })
                          }
                          placeholder="Or specify exact area..."
                          className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Start time
                  </span>
                  <input
                    type="datetime-local"
                    required
                    value={startedAtInput}
                    onChange={(e) => setStartedAtInput(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </label>

                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Possible trigger (optional)
                  </span>
                  <input
                    type="text"
                    value={triggersInput}
                    onChange={(e) => setTriggersInput(e.target.value)}
                    placeholder="e.g. Spicy meal, poor sleep"
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Notes (optional)
                </span>
                <textarea
                  rows={2}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Any helpful context for your personal log or doctor visit..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
              >
                {editingId
                  ? "Update Symptom Entry"
                  : draftItems.length === 1
                    ? "Save Symptom"
                    : `Save ${draftItems.length} Symptoms`}
              </button>
            </form>
          )}
        </section>

        {/* Right: Symptom Severity Chart & Timeline History (6 cols) */}
        <div className="lg:col-span-6 min-w-0 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Informational pattern only — missing days appear as gaps
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
                {([14, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setChartDays(days)}
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-mono ${
                      chartDays === days
                        ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm"
                        : "text-slate-500"
                    }`}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>
            <BarTrendChart
              title="Daily Peak Symptom Severity"
              unit="0–10"
              points={chartPoints}
            />
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Symptom History ({activeSymptoms.length})
              </h2>
              <input
                type="search"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder="Filter history..."
                className="w-full sm:w-48 min-w-0 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>

            {filteredHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                {activeSymptoms.length === 0
                  ? "No symptoms logged yet. Choose from the categories on the left."
                  : "No symptoms match your filter."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.map((s) => (
                  <div
                    key={s.id}
                    className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {s.symptom}
                        </h3>
                        <span
                          className={`text-xs font-mono tabular-nums font-medium ${
                            s.severity >= 8
                              ? "text-red-600 dark:text-red-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          Severity {s.severity}/10
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {formatDateTime(s.started_at)}
                        </span>
                      </div>

                      {(s.category || s.body_location || s.triggers) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {[
                            s.category,
                            s.body_location ? `Location: ${s.body_location}` : null,
                            s.triggers ? `Triggers: ${s.triggers}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}

                      {s.notes && (
                        <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5">
                          {s.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditingEntry(s)}
                        aria-label={`Edit ${s.symptom}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => softDeleteSymptom(s.id, s.symptom)}
                        aria-label={`Delete ${s.symptom}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
