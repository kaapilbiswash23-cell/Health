import React, { useMemo, useState } from "react";
import {
  Bell,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import { BarTrendChart, ChartPoint, LineTrendChart } from "../../core/design/Charts";
import {
  calculateSleepMinutes,
  formatDateTime,
  formatDurationMinutes,
  formatShortDate,
  formatVitalValue,
  localTimeZone,
  newUuid,
  nowIso,
  toLocalDateKey,
  validateVitalInput,
} from "../../core/domain/rules";
import {
  ActivityLog,
  Medication,
  TimeZonePolicy,
  TrackSubTab,
  VitalType,
} from "../../core/domain/types";
import { SymptomTracker } from "./SymptomTracker";

interface TrackViewProps {
  subTab: TrackSubTab;
  onChangeSubTab: (t: TrackSubTab) => void;
}

export function TrackView({ subTab, onChangeSubTab }: TrackViewProps) {
  const { db, updateDb, pushToast } = useVault();

  // Medicine modal
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState("");
  const [medForm, setMedForm] = useState<Medication["form"]>("tablet");
  const [medStrength, setMedStrength] = useState("");
  const [medInstructions, setMedInstructions] = useState("");
  const [medStock, setMedStock] = useState("");
  const [schedRule, setSchedRule] = useState<"daily" | "weekdays" | "as_needed">("daily");
  const [schedTime, setSchedTime] = useState("08:00");
  const [schedDoseAmt, setSchedDoseAmt] = useState("1 tablet");
  const [tzPolicy, setTzPolicy] = useState<TimeZonePolicy>("keep_local_clock");
  const [testNotifStatus, setTestNotifStatus] = useState<string | null>(null);

  // Vitals state
  const [activeVitalType, setActiveVitalType] = useState<VitalType>("blood_pressure");
  const [vitalV1, setVitalV1] = useState("");
  const [vitalV2, setVitalV2] = useState("");
  const [vitalCtx, setVitalCtx] = useState("Resting");
  const [vitalErr, setVitalErr] = useState<string | null>(null);
  const [targetEditOpen, setTargetEditOpen] = useState(false);
  const [targetLow, setTargetLow] = useState("");
  const [targetHigh, setTargetHigh] = useState("");
  const [targetSetBy, setTargetSetBy] = useState("");

  // Wellness state
  const [sleepStartDt, setSleepStartDt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    d.setHours(23, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [sleepEndDt, setSleepEndDt] = useState(() => {
    const d = new Date();
    d.setHours(7, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [sleepQuality, setSleepQuality] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [waterCustom, setWaterCustom] = useState("300");
  const [actKind, setActKind] = useState<ActivityLog["kind"]>("walk");
  const [actDuration, setActDuration] = useState("30");
  const [actSteps, setActSteps] = useState("");
  const [actDist, setActDist] = useState("");
  const [actEffort, setActEffort] = useState<ActivityLog["effort"]>("moderate");

  // Trends state
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 365>(30);

  const dateKeysWindow = useMemo(() => {
    const keys: { dateKey: string; label: string }[] = [];
    const now = new Date();
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      keys.push({
        dateKey: toLocalDateKey(d.toISOString()),
        label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      });
    }
    return keys;
  }, [rangeDays]);

  if (!db) return null;

  const activeMeds = db.medications.filter((m) => !m.deleted_at);
  const activeVitals = db.vital_readings
    .filter((v) => !v.deleted_at && v.type === activeVitalType)
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1));
  const activeTarget = db.vital_targets.find(
    (t) => !t.deleted_at && t.type === activeVitalType
  );

  // Open add/edit med
  const openMedEditor = (med?: Medication) => {
    if (med) {
      const sched = db.med_schedules.find(
        (s) => !s.deleted_at && s.medication_id === med.id
      );
      setEditingMedId(med.id);
      setMedName(med.name);
      setMedForm(med.form);
      setMedStrength(med.strength);
      setMedInstructions(med.instructions);
      setMedStock(med.stock !== null ? String(med.stock) : "");
      setSchedRule(sched?.rule ?? "daily");
      setSchedTime(sched?.times[0] ?? "08:00");
      setSchedDoseAmt(sched?.dose_amount ?? "1 dose");
      setTzPolicy(sched?.time_zone_policy ?? "keep_local_clock");
    } else {
      setEditingMedId(null);
      setMedName("");
      setMedForm("tablet");
      setMedStrength("");
      setMedInstructions("");
      setMedStock("");
      setSchedRule("daily");
      setSchedTime("08:00");
      setSchedDoseAmt("1 tablet");
      setTzPolicy("keep_local_clock");
    }
    setMedModalOpen(true);
  };

  const handleSaveMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const ts = nowIso();
    const tz = localTimeZone();
    await updateDb((draft) => {
      if (editingMedId) {
        const med = draft.medications.find((m) => m.id === editingMedId);
        if (med) {
          med.name = medName.trim();
          med.form = medForm;
          med.strength = medStrength.trim();
          med.instructions = medInstructions.trim();
          med.stock = medStock ? Number(medStock) : null;
          med.updated_at = ts;
        }
        // Editing schedule updates future intent without mutating historical dose_logs
        const sched = draft.med_schedules.find(
          (s) => !s.deleted_at && s.medication_id === editingMedId
        );
        if (sched) {
          sched.rule = schedRule;
          sched.times = [schedTime];
          sched.dose_amount = schedDoseAmt.trim() || "1 dose";
          sched.time_zone_policy = tzPolicy;
          sched.updated_at = ts;
        }
      } else {
        const medId = newUuid();
        draft.medications.push({
          id: medId,
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          name: medName.trim(),
          form: medForm,
          strength: medStrength.trim(),
          instructions: medInstructions.trim(),
          prescriber_id: null,
          start_date: ts.slice(0, 10),
          end_date: null,
          stock: medStock ? Number(medStock) : null,
        });
        draft.med_schedules.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          medication_id: medId,
          rule: schedRule,
          times: schedRule === "as_needed" ? [] : [schedTime],
          dose_amount: schedDoseAmt.trim() || "1 dose",
          time_zone_policy: tzPolicy,
          anchor_utc: ts,
        });
      }
      return draft;
    });
    setMedModalOpen(false);
    pushToast(editingMedId ? "Medication updated" : "Medication added");
  };

  const softDeleteMed = async (med: Medication) => {
    const ts = nowIso();
    await updateDb((draft) => {
      const m = draft.medications.find((x) => x.id === med.id);
      if (m) m.deleted_at = ts;
      return draft;
    });
    pushToast(`Removed ${med.name}`, () => {
      void updateDb((draft) => {
        const m = draft.medications.find((x) => x.id === med.id);
        if (m) m.deleted_at = null;
        return draft;
      });
    });
  };

  const triggerTestReminder = async () => {
    const sampleMed = activeMeds[0];
    const bodyText =
      db.settings.show_med_names_in_notifications && sampleMed
        ? `Time for ${sampleMed.name} (${sampleMed.strength})`
        : "Time for your medicine";

    if (typeof Notification !== "undefined") {
      if (Notification.permission === "default") {
        const perm = await Notification.requestPermission();
        if (perm === "granted") {
          new Notification("MediCare Reminder", { body: bodyText });
          setTestNotifStatus(`Browser notification sent: "${bodyText}"`);
          return;
        }
      } else if (Notification.permission === "granted") {
        new Notification("MediCare Reminder", { body: bodyText });
        setTestNotifStatus(`Browser notification sent: "${bodyText}"`);
        return;
      }
    }
    setTestNotifStatus(`Lock-screen preview: "${bodyText}"`);
  };

  // Vitals handlers
  const handleAddVital = async (e: React.FormEvent) => {
    e.preventDefault();
    setVitalErr(null);
    const n1 = Number(vitalV1);
    const n2 = activeVitalType === "blood_pressure" ? Number(vitalV2) : null;
    const unit =
      activeVitalType === "blood_pressure"
        ? "mmHg"
        : activeVitalType === "heart_rate"
          ? "bpm"
          : activeVitalType === "weight"
            ? db.settings.unit_prefs.weight
            : activeVitalType === "temperature"
              ? db.settings.unit_prefs.temperature
              : activeVitalType === "blood_glucose"
                ? db.settings.unit_prefs.glucose
                : "%";
    const err = validateVitalInput(activeVitalType, n1, n2, unit);
    if (err) {
      setVitalErr(err);
      return;
    }
    const ts = nowIso();
    const id = newUuid();
    await updateDb((draft) => {
      draft.vital_readings.push({
        id,
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        type: activeVitalType,
        value_1: n1,
        value_2: n2,
        unit,
        measured_at: ts,
        context: vitalCtx.trim(),
        source: "manual",
      });
      return draft;
    });
    setVitalV1("");
    setVitalV2("");
    pushToast("Vital reading logged", () => {
      void updateDb((draft) => {
        const r = draft.vital_readings.find((x) => x.id === id);
        if (r) r.deleted_at = nowIso();
        return draft;
      });
    });
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const low = Number(targetLow);
    const high = Number(targetHigh);
    if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) return;
    const ts = nowIso();
    await updateDb((draft) => {
      const existing = draft.vital_targets.find(
        (t) => !t.deleted_at && t.type === activeVitalType
      );
      if (existing) {
        existing.low = low;
        existing.high = high;
        existing.set_by = targetSetBy.trim() || "Clinician report";
        existing.updated_at = ts;
      } else {
        draft.vital_targets.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: localTimeZone(),
          type: activeVitalType,
          low,
          high,
          unit: activeVitalType === "blood_pressure" ? "mmHg (systolic)" : "",
          set_by: targetSetBy.trim() || "Clinician report",
        });
      }
      return draft;
    });
    setTargetEditOpen(false);
    pushToast("Clinician target range saved");
  };

  // Charts data builders (honest gaps)
  const vitalChartPoints: ChartPoint[] = useMemo(() => {
    const readings = activeVitals.slice(0, 30).reverse();
    return readings.map((r) => {
      const fmt = formatVitalValue(r, db.settings.unit_prefs);
      return {
        dateKey: toLocalDateKey(r.measured_at),
        label: formatShortDate(r.measured_at).replace(/,\s*\d{4}$/, ""),
        value: fmt.numeric1,
        value2: fmt.numeric2,
      };
    });
  }, [activeVitals, db.settings.unit_prefs]);

  const trendBpPoints: ChartPoint[] = useMemo(() => {
    const byDate = new Map<string, { s: number; d: number | null }>();
    for (const r of db.vital_readings) {
      if (r.deleted_at || r.type !== "blood_pressure") continue;
      byDate.set(toLocalDateKey(r.measured_at), { s: r.value_1, d: r.value_2 });
    }
    return dateKeysWindow.map((k) => {
      const match = byDate.get(k.dateKey);
      return {
        dateKey: k.dateKey,
        label: k.label,
        value: match ? match.s : null,
        value2: match ? match.d : null,
      };
    });
  }, [db.vital_readings, dateKeysWindow]);

  const trendSleepPoints: ChartPoint[] = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of db.sleep_logs) {
      if (s.deleted_at) continue;
      const key = toLocalDateKey(s.end);
      const hrs = Number((calculateSleepMinutes(s.start, s.end) / 60).toFixed(1));
      byDate.set(key, (byDate.get(key) ?? 0) + hrs);
    }
    return dateKeysWindow.map((k) => ({
      dateKey: k.dateKey,
      label: k.label,
      value: byDate.has(k.dateKey) ? byDate.get(k.dateKey)! : null,
    }));
  }, [db.sleep_logs, dateKeysWindow]);

  const trendWaterPoints: ChartPoint[] = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const w of db.water_logs) {
      if (w.deleted_at) continue;
      const key = toLocalDateKey(w.logged_at);
      byDate.set(key, (byDate.get(key) ?? 0) + w.amount_ml);
    }
    return dateKeysWindow.map((k) => ({
      dateKey: k.dateKey,
      label: k.label,
      value: byDate.has(k.dateKey) ? byDate.get(k.dateKey)! : null,
    }));
  }, [db.water_logs, dateKeysWindow]);

  const trendSymptomPoints: ChartPoint[] = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of db.symptom_entries) {
      if (s.deleted_at) continue;
      const key = toLocalDateKey(s.started_at);
      byDate.set(key, Math.max(byDate.get(key) ?? 0, s.severity));
    }
    return dateKeysWindow.map((k) => ({
      dateKey: k.dateKey,
      label: k.label,
      value: byDate.has(k.dateKey) ? byDate.get(k.dateKey)! : null,
    }));
  }, [db.symptom_entries, dateKeysWindow]);

  const subTabs: { id: TrackSubTab; label: string }[] = [
    { id: "medicines", label: "Medicines" },
    { id: "vitals", label: "Vitals" },
    { id: "symptoms", label: "Symptoms" },
    { id: "wellness", label: "Sleep · Water · Fitness" },
    { id: "trends", label: "Trends" },
  ];

  const loggedDoses = db.dose_logs.filter((l) => !l.deleted_at);
  const takenCount = loggedDoses.filter((l) => l.status === "taken").length;
  const adherencePct =
    loggedDoses.length > 0 ? Math.round((takenCount / loggedDoses.length) * 100) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Track
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Structured logging for medicines, vitals, symptoms, daily habits, and multi-day patterns
          </p>
        </div>

        <div className="w-full lg:w-auto max-w-full overflow-x-auto flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeSubTab(t.id)}
              className={`shrink-0 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* MEDICINES */}
      {subTab === "medicines" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Medication Schedule & Adherence
                </h2>
                {adherencePct !== null && (
                  <span className="text-xs font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {adherencePct}% logged taken ({takenCount}/{loggedDoses.length})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Schedules describe future intent. Editing a schedule never alters past dose logs.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={triggerTestReminder}
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Bell className="w-4 h-4" />
                Test my reminder
              </button>
              <button
                type="button"
                onClick={() => openMedEditor()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
              >
                <Plus className="w-4 h-4" />
                Add Medicine
              </button>
            </div>
          </div>

          {testNotifStatus && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {testNotifStatus}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Privacy mode: Lock-screen reminders use generic wording by default unless you opt in to showing medicine names in Settings. Reminders are an aid and cannot guarantee delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTestNotifStatus(null)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeMeds.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No medications added yet.
              </p>
              <button
                type="button"
                onClick={() => openMedEditor()}
                className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-medium"
              >
                Add first medication
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {activeMeds.map((med) => {
                const sched = db.med_schedules.find(
                  (s) => !s.deleted_at && s.medication_id === med.id
                );
                return (
                  <div
                    key={med.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {med.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {med.strength} · {med.form}
                            {med.stock !== null ? ` · ${med.stock} left in stock` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openMedEditor(med)}
                            aria-label={`Edit ${med.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => softDeleteMed(med)}
                            aria-label={`Delete ${med.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-500 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {med.instructions && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-3">
                          {med.instructions}
                        </p>
                      )}
                    </div>

                    {sched && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono">
                          {sched.rule === "as_needed"
                            ? "As needed"
                            : `${sched.rule} at ${sched.times.join(", ")}`}
                          {" · "}
                          {sched.dose_amount}
                        </span>
                        <span>
                          {sched.time_zone_policy === "keep_fixed_interval"
                            ? "Travel: Fixed interval"
                            : "Travel: Local clock"}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VITALS */}
      {subTab === "vitals" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["blood_pressure", "Blood Pressure"],
                ["heart_rate", "Heart Rate"],
                ["weight", "Weight"],
                ["temperature", "Temperature"],
                ["blood_glucose", "Blood Glucose"],
                ["spo2", "SpO2"],
              ] as [VitalType, string][]
            ).map(([vt, label]) => (
              <button
                key={vt}
                type="button"
                onClick={() => {
                  setActiveVitalType(vt);
                  setVitalErr(null);
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium border transition-colors ${
                  activeVitalType === vt
                    ? "bg-teal-600 border-teal-600 text-white"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleAddVital}
              className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add Reading
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {activeVitalType === "blood_pressure" ? "Systolic (mmHg)" : "Value"}
                  </span>
                  <input
                    type="number"
                    step="any"
                    required
                    value={vitalV1}
                    onChange={(e) => setVitalV1(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
                {activeVitalType === "blood_pressure" && (
                  <label className="block space-y-1 min-w-0">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Diastolic (mmHg)
                    </span>
                    <input
                      type="number"
                      step="any"
                      required
                      value={vitalV2}
                      onChange={(e) => setVitalV2(e.target.value)}
                      className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </label>
                )}
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Context
                </span>
                <input
                  type="text"
                  value={vitalCtx}
                  onChange={(e) => setVitalCtx(e.target.value)}
                  placeholder="Seated rest, fasting, post-walk..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              {vitalErr && (
                <p className="text-xs text-red-600 dark:text-red-400">{vitalErr}</p>
              )}
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Save Vital
              </button>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Clinician target range
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetLow(activeTarget ? String(activeTarget.low) : "");
                      setTargetHigh(activeTarget ? String(activeTarget.high) : "");
                      setTargetSetBy(activeTarget?.set_by ?? "");
                      setTargetEditOpen((v) => !v);
                    }}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    {activeTarget ? "Edit target" : "Set from report"}
                  </button>
                </div>
                {activeTarget && (
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                    {activeTarget.low} – {activeTarget.high} ({activeTarget.set_by})
                  </p>
                )}
              </div>
            </form>

            <div className="lg:col-span-8 min-w-0 space-y-4">
              {targetEditOpen && (
                <form
                  onSubmit={handleSaveTarget}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3"
                >
                  <label className="space-y-1">
                    <span className="text-xs text-slate-600 dark:text-slate-400">Low</span>
                    <input
                      type="number"
                      step="any"
                      required
                      value={targetLow}
                      onChange={(e) => setTargetLow(e.target.value)}
                      className="w-24 min-w-0 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-600 dark:text-slate-400">High</span>
                    <input
                      type="number"
                      step="any"
                      required
                      value={targetHigh}
                      onChange={(e) => setTargetHigh(e.target.value)}
                      className="w-24 min-w-0 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </label>
                  <label className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-1">
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Set by (clinician / report)
                    </span>
                    <input
                      type="text"
                      value={targetSetBy}
                      onChange={(e) => setTargetSetBy(e.target.value)}
                      placeholder="e.g. Dr. Alvarez"
                      className="w-full min-w-0 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-lg bg-teal-600 text-white text-xs font-medium"
                  >
                    Save
                  </button>
                </form>
              )}

              <LineTrendChart
                title={`${activeVitalType.replace("_", " ")} History`}
                unit={
                  activeVitalType === "blood_pressure"
                    ? "mmHg"
                    : activeVitalType === "heart_rate"
                      ? "bpm"
                      : activeVitalType === "weight"
                        ? db.settings.unit_prefs.weight
                        : activeVitalType === "temperature"
                          ? `°${db.settings.unit_prefs.temperature}`
                          : activeVitalType === "blood_glucose"
                            ? db.settings.unit_prefs.glucose
                            : "%"
                }
                points={vitalChartPoints}
                series1Label={activeVitalType === "blood_pressure" ? "Systolic" : "Reading"}
                series2Label={activeVitalType === "blood_pressure" ? "Diastolic" : undefined}
                targetLow={activeTarget?.low}
                targetHigh={activeTarget?.high}
                targetLabel={activeTarget ? `${activeTarget.low}–${activeTarget.high}` : undefined}
              />

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-3 sm:px-4 font-medium whitespace-nowrap">Measured</th>
                      <th className="py-3 px-3 sm:px-4 font-medium whitespace-nowrap">Value</th>
                      <th className="py-3 px-3 sm:px-4 font-medium">Context</th>
                      <th className="py-3 px-3 sm:px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeVitals.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                          No readings logged for this vital yet.
                        </td>
                      </tr>
                    ) : (
                      activeVitals.map((r) => {
                        const fmt = formatVitalValue(r, db.settings.unit_prefs);
                        return (
                          <tr key={r.id}>
                            <td className="py-2.5 px-3 sm:px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {formatDateTime(r.measured_at)}
                            </td>
                            <td className="py-2.5 px-3 sm:px-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {fmt.display}{" "}
                              <span className="text-xs font-normal text-slate-500">
                                {fmt.unit}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 sm:px-4 text-xs text-slate-600 dark:text-slate-400">
                              {r.context || "—"}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  void updateDb((d) => {
                                    const target = d.vital_readings.find((x) => x.id === r.id);
                                    if (target) target.deleted_at = nowIso();
                                    return d;
                                  });
                                  pushToast("Deleted reading", () => {
                                    void updateDb((d) => {
                                      const target = d.vital_readings.find((x) => x.id === r.id);
                                      if (target) target.deleted_at = null;
                                      return d;
                                    });
                                  });
                                }}
                                aria-label="Delete reading"
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SYMPTOMS */}
      {subTab === "symptoms" && <SymptomTracker />}

      {/* SLEEP · WATER · FITNESS */}
      {subTab === "wellness" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 items-start">
          {/* Sleep */}
          <section className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Sleep (across midnight)
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const mins = calculateSleepMinutes(
                  new Date(sleepStartDt).toISOString(),
                  new Date(sleepEndDt).toISOString()
                );
                if (mins <= 0) return;
                const ts = nowIso();
                await updateDb((d) => {
                  d.sleep_logs.push({
                    id: newUuid(),
                    profile_id: d.profile.id,
                    created_at: ts,
                    updated_at: ts,
                    deleted_at: null,
                    time_zone: localTimeZone(),
                    start: new Date(sleepStartDt).toISOString(),
                    end: new Date(sleepEndDt).toISOString(),
                    quality: sleepQuality,
                    notes: "",
                  });
                  return d;
                });
                pushToast(`Logged ${formatDurationMinutes(mins)} sleep`);
              }}
              className="space-y-3"
            >
              <label className="block space-y-1 min-w-0">
                <span className="text-xs text-slate-600 dark:text-slate-400">Start</span>
                <input
                  type="datetime-local"
                  value={sleepStartDt}
                  onChange={(e) => setSleepStartDt(e.target.value)}
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
              <label className="block space-y-1 min-w-0">
                <span className="text-xs text-slate-600 dark:text-slate-400">Wake</span>
                <input
                  type="datetime-local"
                  value={sleepEndDt}
                  onChange={(e) => setSleepEndDt(e.target.value)}
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Quality: {sleepQuality}/5
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={sleepQuality}
                  onChange={(e) =>
                    setSleepQuality(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                  }
                  className="w-full accent-teal-600"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
              >
                Log Sleep ({formatDurationMinutes(
                  calculateSleepMinutes(
                    new Date(sleepStartDt).toISOString(),
                    new Date(sleepEndDt).toISOString()
                  )
                )})
              </button>
            </form>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {db.sleep_logs
                .filter((s) => !s.deleted_at)
                .sort((a, b) => (b.end > a.end ? 1 : -1))
                .slice(0, 5)
                .map((s) => (
                  <div key={s.id} className="flex justify-between text-xs">
                    <span className="text-slate-500">{formatShortDate(s.end)}</span>
                    <span className="font-mono font-medium">
                      {formatDurationMinutes(calculateSleepMinutes(s.start, s.end))} · Q{s.quality}
                    </span>
                  </div>
                ))}
            </div>
          </section>

          {/* Water */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hydration
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(waterCustom);
                if (!Number.isFinite(amt) || amt <= 0) return;
                const ts = nowIso();
                await updateDb((d) => {
                  d.water_logs.push({
                    id: newUuid(),
                    profile_id: d.profile.id,
                    created_at: ts,
                    updated_at: ts,
                    deleted_at: null,
                    time_zone: localTimeZone(),
                    amount_ml: Math.round(amt),
                    logged_at: ts,
                  });
                  return d;
                });
                pushToast(`Logged +${amt} ml`);
              }}
              className="space-y-3"
            >
              <label className="block space-y-1">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Amount (ml)
                </span>
                <input
                  type="number"
                  value={waterCustom}
                  onChange={(e) => setWaterCustom(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
              >
                Add Water Log
              </button>
            </form>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {db.water_logs
                .filter((w) => !w.deleted_at)
                .sort((a, b) => (b.logged_at > a.logged_at ? 1 : -1))
                .slice(0, 6)
                .map((w) => (
                  <div key={w.id} className="flex justify-between text-xs">
                    <span className="text-slate-500">{formatDateTime(w.logged_at)}</span>
                    <span className="font-mono font-medium">{w.amount_ml} ml</span>
                  </div>
                ))}
            </div>
          </section>

          {/* Fitness */}
          <section className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Activity & Fitness
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const dur = Number(actDuration);
                if (!Number.isFinite(dur) || dur <= 0) return;
                const ts = nowIso();
                await updateDb((d) => {
                  d.activity_logs.push({
                    id: newUuid(),
                    profile_id: d.profile.id,
                    created_at: ts,
                    updated_at: ts,
                    deleted_at: null,
                    time_zone: localTimeZone(),
                    kind: actKind,
                    duration_min: Math.round(dur),
                    steps: actSteps ? Number(actSteps) : null,
                    distance_km: actDist ? Number(actDist) : null,
                    effort: actEffort,
                    logged_at: ts,
                  });
                  return d;
                });
                setActSteps("");
                setActDist("");
                pushToast("Activity logged");
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={actKind}
                  onChange={(e) => setActKind(e.target.value as ActivityLog["kind"])}
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs capitalize"
                >
                  {["walk", "run", "cycle", "strength", "yoga", "swim", "other"].map(
                    (k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    )
                  )}
                </select>
                <select
                  value={actEffort}
                  onChange={(e) =>
                    setActEffort(e.target.value as ActivityLog["effort"])
                  }
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs capitalize"
                >
                  <option value="light">Light</option>
                  <option value="moderate">Moderate</option>
                  <option value="vigorous">Vigorous</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  value={actDuration}
                  onChange={(e) => setActDuration(e.target.value)}
                  placeholder="Min"
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
                <input
                  type="number"
                  value={actSteps}
                  onChange={(e) => setActSteps(e.target.value)}
                  placeholder="Steps"
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
                <input
                  type="number"
                  step="0.1"
                  value={actDist}
                  onChange={(e) => setActDist(e.target.value)}
                  placeholder="km"
                  className="w-full min-w-0 min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
              >
                Log Activity
              </button>
            </form>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {db.activity_logs
                .filter((a) => !a.deleted_at)
                .sort((a, b) => (b.logged_at > a.logged_at ? 1 : -1))
                .slice(0, 5)
                .map((a) => (
                  <div key={a.id} className="flex justify-between text-xs">
                    <span className="capitalize text-slate-700 dark:text-slate-300">
                      {a.kind} · {a.effort}
                    </span>
                    <span className="font-mono text-slate-500">
                      {a.duration_min}m{a.distance_km ? ` · ${a.distance_km}km` : ""}
                    </span>
                  </div>
                ))}
            </div>
          </section>
        </div>
      )}

      {/* TRENDS */}
      {subTab === "trends" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Patterns are shown side by side for personal observation only and make no claim of cause. Missing days are shown as gaps, never zero.
            </p>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {([7, 30, 90, 365] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-mono font-medium transition-colors ${
                    rangeDays === days
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {days === 365 ? "1Y" : `${days}D`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <LineTrendChart
              title="Blood Pressure"
              unit="mmHg"
              points={trendBpPoints}
              series1Label="Systolic"
              series2Label="Diastolic"
            />
            <BarTrendChart
              title="Sleep Duration"
              unit="hours"
              points={trendSleepPoints}
              goalValue={Number((db.settings.sleep_goal_min / 60).toFixed(1))}
              goalLabel={`${(db.settings.sleep_goal_min / 60).toFixed(1)}h goal`}
            />
            <BarTrendChart
              title="Daily Water Intake"
              unit="ml"
              points={trendWaterPoints}
              goalValue={db.settings.water_goal_ml}
              goalLabel={`${db.settings.water_goal_ml} ml goal`}
            />
            <BarTrendChart
              title="Symptom Severity (Peak Daily)"
              unit="0–10"
              points={trendSymptomPoints}
            />
          </div>
        </div>
      )}

      {/* Add/Edit Medication Modal */}
      {medModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {editingMedId ? "Edit Medication" : "Add Medication"}
              </h2>
              <button
                type="button"
                onClick={() => setMedModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMed} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Name</span>
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="e.g. Lisinopril"
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Strength</span>
                  <input
                    type="text"
                    value={medStrength}
                    onChange={(e) => setMedStrength(e.target.value)}
                    placeholder="e.g. 10 mg"
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Form</span>
                  <select
                    value={medForm}
                    onChange={(e) => setMedForm(e.target.value as Medication["form"])}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {["tablet", "capsule", "liquid", "inhaler", "injection", "other"].map(
                      (f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Stock count (optional)</span>
                  <input
                    type="number"
                    value={medStock}
                    onChange={(e) => setMedStock(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Instructions</span>
                <input
                  type="text"
                  value={medInstructions}
                  onChange={(e) => setMedInstructions(e.target.value)}
                  placeholder="e.g. Take 1 tablet every morning with water"
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Schedule</span>
                  <select
                    value={schedRule}
                    onChange={(e) =>
                      setSchedRule(e.target.value as "daily" | "weekdays" | "as_needed")
                    }
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="as_needed">As needed</option>
                  </select>
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Time</span>
                  <input
                    type="time"
                    disabled={schedRule === "as_needed"}
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono disabled:opacity-40"
                  />
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Dose amount</span>
                  <input
                    type="text"
                    value={schedDoseAmt}
                    onChange={(e) => setSchedDoseAmt(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Travel & Daylight Saving Policy</span>
                <select
                  value={tzPolicy}
                  onChange={(e) => setTzPolicy(e.target.value as TimeZonePolicy)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="keep_local_clock">Keep local clock time</option>
                  <option value="keep_fixed_interval">Keep fixed UTC interval</option>
                </select>
              </label>

              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                <Check className="w-4 h-4" />
                Save Medication
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
