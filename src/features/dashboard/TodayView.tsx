import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Droplets,
  Moon,
  Plus,
  Calendar,
  HeartPulse,
  SkipForward,
  X,
  AlertTriangle,
  Phone,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import {
  calculateSleepMinutes,
  formatDateTime,
  formatDurationMinutes,
  formatTime,
  formatVitalValue,
  getScheduledDosesForDate,
  localTimeZone,
  newUuid,
  nowIso,
  toLocalDateKey,
  validateVitalInput,
} from "../../core/domain/rules";
import { requiresEmergencyCarePrompt } from "../../core/domain/symptomsCatalog";
import { DoseStatus, MainTab, TrackSubTab, VitalType } from "../../core/domain/types";

interface TodayViewProps {
  onNavigateTab: (tab: MainTab, subTab?: TrackSubTab) => void;
  onOpenEmergency: () => void;
}

export function TodayView({ onNavigateTab, onOpenEmergency }: TodayViewProps) {
  const { db, updateDb, pushToast } = useVault();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickKind, setQuickKind] = useState<"vital" | "water" | "symptom" | "sleep">(
    "vital"
  );

  // Quick add states
  const [vitalType, setVitalType] = useState<VitalType>("blood_pressure");
  const [v1, setV1] = useState("");
  const [v2, setV2] = useState("");
  const [vitalContext, setVitalContext] = useState("Seated rest");
  const [waterMl, setWaterMl] = useState("250");
  const [symptomName, setSymptomName] = useState("");
  const [symptomSev, setSymptomSev] = useState(3);
  const [symptomNotes, setSymptomNotes] = useState("");
  const [sleepStart, setSleepStart] = useState("23:00");
  const [sleepEnd, setSleepEnd] = useState("07:00");
  const [formError, setFormError] = useState<string | null>(null);

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today.toISOString()), [today]);

  if (!db) return null;

  const todaysDoses = getScheduledDosesForDate(
    today,
    db.medications,
    db.med_schedules,
    db.dose_logs
  );

  const todayWaterMl = db.water_logs
    .filter((w) => !w.deleted_at && toLocalDateKey(w.logged_at) === todayKey)
    .reduce((sum, w) => sum + w.amount_ml, 0);

  const waterPct = Math.min(
    100,
    Math.round((todayWaterMl / Math.max(1, db.settings.water_goal_ml)) * 100)
  );

  const latestSleep = db.sleep_logs
    .filter((s) => !s.deleted_at)
    .sort((a, b) => (b.end > a.end ? 1 : -1))[0];

  const latestBp = db.vital_readings
    .filter((v) => !v.deleted_at && v.type === "blood_pressure")
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))[0];

  const latestHr = db.vital_readings
    .filter((v) => !v.deleted_at && v.type === "heart_rate")
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))[0];

  const latestWeight = db.vital_readings
    .filter((v) => !v.deleted_at && v.type === "weight")
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))[0];

  const nextAppointment = db.appointments
    .filter(
      (a) =>
        !a.deleted_at &&
        a.status === "upcoming" &&
        new Date(a.starts_at).getTime() >= Date.now() - 3600000
    )
    .sort((a, b) => (a.starts_at > b.starts_at ? 1 : -1))[0];

  const nextDoctor = nextAppointment
    ? db.doctors.find((d) => d.id === nextAppointment.doctor_id && !d.deleted_at)
    : undefined;

  const logDoseAction = async (
    scheduleId: string,
    medicationId: string,
    medName: string,
    dueAt: string,
    status: DoseStatus
  ) => {
    const ts = nowIso();
    const tz = localTimeZone();
    await updateDb((draft) => {
      const existingIdx = draft.dose_logs.findIndex(
        (l) =>
          !l.deleted_at &&
          l.schedule_id === scheduleId &&
          Math.abs(new Date(l.due_at).getTime() - new Date(dueAt).getTime()) < 60000
      );
      if (existingIdx >= 0) {
        draft.dose_logs[existingIdx].status = status;
        draft.dose_logs[existingIdx].acted_at = ts;
        draft.dose_logs[existingIdx].updated_at = ts;
      } else {
        draft.dose_logs.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          schedule_id: scheduleId,
          medication_id: medicationId,
          due_at: dueAt,
          status,
          acted_at: ts,
          note: "",
        });
      }
      if (status === "taken") {
        const med = draft.medications.find((m) => m.id === medicationId);
        if (med && med.stock !== null && med.stock > 0) {
          med.stock -= 1;
          med.updated_at = ts;
        }
      }
      return draft;
    });
    pushToast(
      status === "taken"
        ? `Marked ${medName} as taken`
        : status === "skipped"
          ? `Recorded ${medName} as skipped`
          : `Snoozed ${medName}`
    );
  };

  const quickAddWater = async (amount: number) => {
    const ts = nowIso();
    const id = newUuid();
    await updateDb((draft) => {
      draft.water_logs.push({
        id,
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        amount_ml: amount,
        logged_at: ts,
      });
      return draft;
    });
    pushToast(`Logged +${amount} ml water`, () => {
      void updateDb((draft) => {
        const target = draft.water_logs.find((w) => w.id === id);
        if (target) target.deleted_at = nowIso();
        return draft;
      });
    });
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const ts = nowIso();
    const tz = localTimeZone();

    if (quickKind === "water") {
      const amt = Number(waterMl);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 5000) {
        setFormError("Enter water amount between 1 and 5000 ml.");
        return;
      }
      await quickAddWater(Math.round(amt));
      setQuickAddOpen(false);
      return;
    }

    if (quickKind === "vital") {
      const n1 = Number(v1);
      const n2 = vitalType === "blood_pressure" ? Number(v2) : null;
      const unit =
        vitalType === "blood_pressure"
          ? "mmHg"
          : vitalType === "heart_rate"
            ? "bpm"
            : vitalType === "weight"
              ? db.settings.unit_prefs.weight
              : vitalType === "temperature"
                ? db.settings.unit_prefs.temperature
                : vitalType === "blood_glucose"
                  ? db.settings.unit_prefs.glucose
                  : "%";
      const err = validateVitalInput(vitalType, n1, n2, unit);
      if (err) {
        setFormError(err);
        return;
      }
      await updateDb((draft) => {
        draft.vital_readings.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          type: vitalType,
          value_1: n1,
          value_2: n2,
          unit,
          measured_at: ts,
          context: vitalContext.trim(),
          source: "manual",
        });
        return draft;
      });
      setV1("");
      setV2("");
      setQuickAddOpen(false);
      pushToast("Vital reading saved");
      return;
    }

    if (quickKind === "symptom") {
      if (!symptomName.trim()) {
        setFormError("Enter a symptom name.");
        return;
      }
      await updateDb((draft) => {
        draft.symptom_entries.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          symptom: symptomName.trim(),
          severity: symptomSev,
          started_at: ts,
          ended_at: null,
          triggers: "",
          notes: symptomNotes.trim(),
        });
        return draft;
      });
      setSymptomName("");
      setSymptomNotes("");
      setQuickAddOpen(false);
      pushToast("Symptom logged");
      return;
    }

    if (quickKind === "sleep") {
      const [sh, sm] = sleepStart.split(":").map(Number);
      const [eh, em] = sleepEnd.split(":").map(Number);
      const endDt = new Date();
      endDt.setHours(eh, em, 0, 0);
      const startDt = new Date(endDt);
      startDt.setHours(sh, sm, 0, 0);
      if (startDt >= endDt) {
        startDt.setDate(startDt.getDate() - 1);
      }
      await updateDb((draft) => {
        draft.sleep_logs.push({
          id: newUuid(),
          profile_id: draft.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          start: startDt.toISOString(),
          end: endDt.toISOString(),
          quality: 4,
          notes: "",
        });
        return draft;
      });
      setQuickAddOpen(false);
      pushToast("Sleep session logged");
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Intro + Quick Add */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {today.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            {db.profile.name ? `Today for ${db.profile.name}` : "Today"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenEmergency}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/60 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <HeartPulse className="w-4 h-4" />
            Emergency Card
          </button>
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Quick Log
          </button>
        </div>
      </div>

      {/* Primary Focus: Scheduled Doses + Daily Snapshot */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Scheduled Doses (7 cols) */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Medicines
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Missed doses are only recorded. Follow your label or ask a pharmacist before taking late doses.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("track", "medicines")}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Manage schedules
            </button>
          </div>

          {todaysDoses.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No scheduled medicines due today.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab("track", "medicines")}
                className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Add a medication
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {todaysDoses.map((item) => {
                const status = item.log?.status ?? null;
                return (
                  <div
                    key={`${item.schedule.id}-${item.due_at}`}
                    className="py-4 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {item.timeLabel}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.medication.name}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {item.medication.strength}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.schedule.dose_amount} · {item.medication.instructions || item.medication.form}
                        {status && (
                          <>
                            {" · "}
                            <span
                              className={
                                status === "taken"
                                  ? "text-teal-700 dark:text-teal-400 font-medium"
                                  : "text-amber-700 dark:text-amber-400 font-medium"
                              }
                            >
                              {status === "taken"
                                ? `Taken${item.log?.acted_at ? ` at ${formatTime(item.log.acted_at)}` : ""}`
                                : status === "skipped"
                                  ? "Skipped"
                                  : status === "snoozed"
                                    ? "Snoozed"
                                    : "Missed"}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          logDoseAction(
                            item.schedule.id,
                            item.medication.id,
                            item.medication.name,
                            item.due_at,
                            "taken"
                          )
                        }
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          status === "taken"
                            ? "bg-teal-600 text-white"
                            : "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/60"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {status === "taken" ? "Taken" : "Take"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          logDoseAction(
                            item.schedule.id,
                            item.medication.id,
                            item.medication.name,
                            item.due_at,
                            "snoozed"
                          )
                        }
                        aria-label={`Snooze ${item.medication.name}`}
                        className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                      >
                        <Clock className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          logDoseAction(
                            item.schedule.id,
                            item.medication.id,
                            item.medication.name,
                            item.due_at,
                            "skipped"
                          )
                        }
                        aria-label={`Skip ${item.medication.name}`}
                        className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Water, Sleep, Upcoming Visit (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Water 1-tap logging */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Water Today
                </h2>
              </div>
              <span className="text-sm font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {todayWaterMl} / {db.settings.water_goal_ml} ml
              </span>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400 transition-all"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {[250, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => quickAddWater(amt)}
                  className="min-h-[44px] flex-1 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium font-mono tabular-nums text-slate-800 dark:text-slate-200 transition-colors"
                >
                  +{amt} ml
                </button>
              ))}
              <button
                type="button"
                onClick={() => onNavigateTab("track", "wellness")}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                History
              </button>
            </div>
          </section>

          {/* Latest Sleep */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Latest Sleep
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("track", "wellness")}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Log sleep
              </button>
            </div>
            {latestSleep ? (
              <div className="mt-3 flex items-baseline justify-between gap-4">
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatDurationMinutes(
                    calculateSleepMinutes(latestSleep.start, latestSleep.end)
                  )}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 text-right">
                  {formatTime(latestSleep.start)} – {formatTime(latestSleep.end)} · Quality{" "}
                  {latestSleep.quality}/5
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                No sleep logged yet.
              </p>
            )}
          </section>

          {/* Upcoming Appointment */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Upcoming Visit
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("care")}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Visit prep
              </button>
            </div>
            {nextAppointment ? (
              <div className="mt-3 space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {nextAppointment.reason}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {formatDateTime(nextAppointment.starts_at)}
                  {nextDoctor ? ` · ${nextDoctor.name}` : ""}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                No upcoming appointments scheduled.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Latest Vitals Strip (honest gaps: shows "Not logged" instead of 0) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Latest Vitals
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab("track", "vitals")}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
          >
            All vitals & charts
          </button>
        </div>
        <div className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="py-3 sm:py-0 sm:pr-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Blood Pressure</p>
            {latestBp ? (
              <>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {formatVitalValue(latestBp, db.settings.unit_prefs).display}{" "}
                  <span className="text-xs font-normal text-slate-500">mmHg</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDateTime(latestBp.measured_at)}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400 mt-2">No reading logged</p>
            )}
          </div>

          <div className="py-3 sm:py-0 sm:px-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Heart Rate</p>
            {latestHr ? (
              <>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {formatVitalValue(latestHr, db.settings.unit_prefs).display}{" "}
                  <span className="text-xs font-normal text-slate-500">bpm</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDateTime(latestHr.measured_at)}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400 mt-2">No reading logged</p>
            )}
          </div>

          <div className="py-3 sm:py-0 sm:pl-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Weight</p>
            {latestWeight ? (
              <>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {formatVitalValue(latestWeight, db.settings.unit_prefs).display}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    {db.settings.unit_prefs.weight}
                  </span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDateTime(latestWeight.measured_at)}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400 mt-2">No reading logged</p>
            )}
          </div>
        </div>
      </section>

      {/* Quick Log Modal */}
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Quick Log
              </h2>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                aria-label="Close quick log"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(["vital", "water", "symptom", "sleep"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setQuickKind(k);
                    setFormError(null);
                  }}
                  className={`min-h-[40px] min-w-0 px-1 truncate rounded-lg text-xs font-medium capitalize transition-colors ${
                    quickKind === k
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>

            <form onSubmit={handleQuickSubmit} className="space-y-4">
              {quickKind === "vital" && (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Vital Type
                    </span>
                    <select
                      value={vitalType}
                      onChange={(e) => setVitalType(e.target.value as VitalType)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    >
                      <option value="blood_pressure">Blood Pressure (mmHg)</option>
                      <option value="heart_rate">Heart Rate (bpm)</option>
                      <option value="weight">
                        Weight ({db.settings.unit_prefs.weight})
                      </option>
                      <option value="temperature">
                        Temperature (°{db.settings.unit_prefs.temperature})
                      </option>
                      <option value="blood_glucose">
                        Blood Glucose ({db.settings.unit_prefs.glucose})
                      </option>
                      <option value="spo2">SpO2 (%)</option>
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {vitalType === "blood_pressure" ? "Systolic" : "Value"}
                      </span>
                      <input
                        type="number"
                        step="any"
                        required
                        value={v1}
                        onChange={(e) => setV1(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                      />
                    </label>
                    {vitalType === "blood_pressure" && (
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Diastolic
                        </span>
                        <input
                          type="number"
                          step="any"
                          required
                          value={v2}
                          onChange={(e) => setV2(e.target.value)}
                          className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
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
                      value={vitalContext}
                      onChange={(e) => setVitalContext(e.target.value)}
                      placeholder="e.g. Seated rest, fasting"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                </>
              )}

              {quickKind === "water" && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Amount (ml)
                  </span>
                  <input
                    type="number"
                    required
                    value={waterMl}
                    onChange={(e) => setWaterMl(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
              )}

              {quickKind === "symptom" && (
                <>
                  {requiresEmergencyCarePrompt([
                    { symptom: symptomName, severity: symptomSev },
                  ]).triggered && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-3.5 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                        <p className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                          Seek emergency care now for chest pain, breathing difficulty, or severe pain. This app does not diagnose or suggest medicines.
                        </p>
                      </div>
                      <a
                        href="tel:911"
                        className="min-h-[40px] w-full inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call Emergency (911)
                      </a>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Quick single symptom</span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        onNavigateTab("track", "symptoms");
                      }}
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      Open full symptom picker
                    </button>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Symptom
                    </span>
                    <input
                      type="text"
                      required
                      value={symptomName}
                      onChange={(e) => setSymptomName(e.target.value)}
                      placeholder="e.g. Headache, nausea, stomach pain"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Severity: <span className="font-mono">{symptomSev}/10</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      value={symptomSev}
                      onChange={(e) => setSymptomSev(Number(e.target.value))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Notes
                    </span>
                    <input
                      type="text"
                      value={symptomNotes}
                      onChange={(e) => setSymptomNotes(e.target.value)}
                      placeholder="Optional context"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                </>
              )}

              {quickKind === "sleep" && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1 min-w-0">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Bedtime
                    </span>
                    <input
                      type="time"
                      value={sleepStart}
                      onChange={(e) => setSleepStart(e.target.value)}
                      className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </label>
                  <label className="block space-y-1 min-w-0">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Wake time
                    </span>
                    <input
                      type="time"
                      value={sleepEnd}
                      onChange={(e) => setSleepEnd(e.target.value)}
                      className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </label>
                </div>
              )}

              {formError && (
                <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
              >
                Save Entry
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
