import {
  DoseLog,
  HealthDatabase,
  MedSchedule,
  Medication,
  VitalReading,
  VitalType,
} from "./types";

export function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Sleep duration across midnight is calculated directly from UTC timestamps
export function calculateSleepMinutes(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.round((end - start) / 60000);
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// Unit conversions (strictly deterministic)
export function convertWeight(val: number, from: "kg" | "lb", to: "kg" | "lb"): number {
  if (from === to) return Number(val.toFixed(1));
  if (from === "kg" && to === "lb") return Number((val * 2.20462).toFixed(1));
  return Number((val / 2.20462).toFixed(1));
}

export function convertTemperature(val: number, from: "C" | "F", to: "C" | "F"): number {
  if (from === to) return Number(val.toFixed(1));
  if (from === "C" && to === "F") return Number(((val * 9) / 5 + 32).toFixed(1));
  return Number((((val - 32) * 5) / 9).toFixed(1));
}

export function convertGlucose(
  val: number,
  from: "mg/dL" | "mmol/L",
  to: "mg/dL" | "mmol/L"
): number {
  if (from === to) return from === "mmol/L" ? Number(val.toFixed(1)) : Math.round(val);
  if (from === "mg/dL" && to === "mmol/L") return Number((val / 18.0182).toFixed(1));
  return Math.round(val * 18.0182);
}

export function validateVitalInput(
  type: VitalType,
  v1: number,
  v2: number | null,
  unit: string
): string | null {
  if (!Number.isFinite(v1)) return "Enter a valid primary numeric value.";
  switch (type) {
    case "blood_pressure":
      if (v1 < 50 || v1 > 260) return "Systolic pressure should be between 50 and 260 mmHg.";
      if (v2 === null || !Number.isFinite(v2) || v2 < 30 || v2 > 180) {
        return "Diastolic pressure should be between 30 and 180 mmHg.";
      }
      if (v2 >= v1) return "Systolic pressure must be higher than diastolic pressure.";
      return null;
    case "heart_rate":
      if (v1 < 25 || v1 > 240) return "Heart rate should be between 25 and 240 bpm.";
      return null;
    case "weight":
      if (v1 <= 1 || v1 > 700) return `Enter a plausible weight in ${unit}.`;
      return null;
    case "temperature":
      if (unit === "C" && (v1 < 30 || v1 > 44)) return "Temperature should be between 30°C and 44°C.";
      if (unit === "F" && (v1 < 86 || v1 > 111)) return "Temperature should be between 86°F and 111°F.";
      return null;
    case "blood_glucose":
      if (v1 <= 0 || v1 > 1000) return `Enter a plausible blood glucose in ${unit}.`;
      return null;
    case "spo2":
      if (v1 < 50 || v1 > 100) return "Oxygen saturation must be between 50% and 100%.";
      return null;
  }
}

export function formatVitalValue(
  r: VitalReading,
  prefs: { weight: "kg" | "lb"; temperature: "C" | "F"; glucose: "mg/dL" | "mmol/L" }
): { display: string; unit: string; numeric1: number; numeric2: number | null } {
  if (r.type === "blood_pressure") {
    return {
      display: `${Math.round(r.value_1)}/${Math.round(r.value_2 ?? 0)}`,
      unit: "mmHg",
      numeric1: r.value_1,
      numeric2: r.value_2,
    };
  }
  if (r.type === "weight") {
    const from = r.unit === "lb" ? "lb" : "kg";
    const val = convertWeight(r.value_1, from, prefs.weight);
    return { display: `${val}`, unit: prefs.weight, numeric1: val, numeric2: null };
  }
  if (r.type === "temperature") {
    const from = r.unit.includes("F") ? "F" : "C";
    const val = convertTemperature(r.value_1, from, prefs.temperature);
    return { display: `${val}`, unit: `°${prefs.temperature}`, numeric1: val, numeric2: null };
  }
  if (r.type === "blood_glucose") {
    const from = r.unit === "mmol/L" ? "mmol/L" : "mg/dL";
    const val = convertGlucose(r.value_1, from, prefs.glucose);
    return { display: `${val}`, unit: prefs.glucose, numeric1: val, numeric2: null };
  }
  return {
    display: `${r.value_1}`,
    unit: r.unit,
    numeric1: r.value_1,
    numeric2: null,
  };
}

export interface ScheduledDoseInstance {
  schedule: MedSchedule;
  medication: Medication;
  due_at: string; // ISO UTC
  timeLabel: string;
  log: DoseLog | null;
}

// Computes today's scheduled doses without rewriting past logs
export function getScheduledDosesForDate(
  date: Date,
  medications: Medication[],
  schedules: MedSchedule[],
  doseLogs: DoseLog[]
): ScheduledDoseInstance[] {
  const activeMeds = new Map<string, Medication>();
  for (const m of medications) {
    if (!m.deleted_at) activeMeds.set(m.id, m);
  }

  const dayOfWeek = date.getDay(); // 0 = Sun ... 6 = Sat
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const dateKey = toLocalDateKey(date.toISOString());

  const instances: ScheduledDoseInstance[] = [];

  for (const sched of schedules) {
    if (sched.deleted_at) continue;
    const med = activeMeds.get(sched.medication_id);
    if (!med) continue;
    if (sched.rule === "as_needed") continue;
    if (sched.rule === "weekdays" && !isWeekday) continue;
    if (med.start_date && dateKey < med.start_date) continue;
    if (med.end_date && dateKey > med.end_date) continue;

    for (const hhmm of sched.times) {
      const [hStr, mStr] = hhmm.split(":");
      const h = Number(hStr);
      const m = Number(mStr);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;

      let dueDate: Date;
      if (sched.time_zone_policy === "keep_fixed_interval" && sched.anchor_utc) {
        const anchor = new Date(sched.anchor_utc);
        dueDate = new Date(date);
        dueDate.setUTCHours(anchor.getUTCHours(), anchor.getUTCMinutes(), 0, 0);
      } else {
        dueDate = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          h,
          m,
          0,
          0
        );
      }

      const due_at = dueDate.toISOString();
      const matchingLog =
        doseLogs.find(
          (l) =>
            !l.deleted_at &&
            l.schedule_id === sched.id &&
            Math.abs(new Date(l.due_at).getTime() - dueDate.getTime()) < 60000
        ) ?? null;

      instances.push({
        schedule: sched,
        medication: med,
        due_at,
        timeLabel: dueDate.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        }),
        log: matchingLog,
      });
    }
  }

  return instances.sort(
    (a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime()
  );
}

// On-device urgent symptom detector (runs before any AI network request and offline)
const URGENT_SYMPTOM_PATTERNS = [
  /chest\s*(pain|pressure|tightness|discomfort|ache)/i,
  /(can't|cannot|hard to|difficulty|trouble|struggling to)\s*breath/i,
  /shortness of breath|breathing\s*(trouble|difficulty|problem)/i,
  /slurred speech|face droop|arm weakness|stroke/i,
  /(heavy|severe|uncontrolled|won't stop)\s*bleeding|coughing up blood|vomiting blood/i,
  /anaphylaxis|throat swelling|tongue swelling/i,
  /suicid|kill myself|self[- ]harm|hurt myself|end my life|overdose/i,
  /unconscious|passed out|faint(ing|ed)?|seizure/i,
  /(severe|unbearable|excruciating|extreme|crushing)\s*pain/i,
];

export function detectUrgentSymptomText(input: string): boolean {
  return URGENT_SYMPTOM_PATTERNS.some((rx) => rx.test(input));
}

// Full-text search across active (non-deleted) records
export interface SearchResultItem {
  id: string;
  entity: "Record" | "Lab" | "Medication" | "Symptom" | "Doctor" | "Appointment";
  title: string;
  subtitle: string;
  date: string;
  targetTab: "records" | "track" | "care";
}

export function searchHealthDatabase(
  db: HealthDatabase,
  query: string,
  entityFilter: string
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  const results: SearchResultItem[] = [];

  const matches = (...fields: (string | null | undefined)[]) => {
    if (!q) return true;
    return fields.some((f) => (f ?? "").toLowerCase().includes(q));
  };

  if (entityFilter === "all" || entityFilter === "Record") {
    for (const r of db.medical_records) {
      if (r.deleted_at) continue;
      if (matches(r.title, r.type, r.notes, r.date)) {
        results.push({
          id: r.id,
          entity: "Record",
          title: r.title,
          subtitle: `${r.type.replace("_", " ")} · ${r.notes || "No notes"}`,
          date: r.date,
          targetTab: "records",
        });
      }
    }
  }

  if (entityFilter === "all" || entityFilter === "Lab") {
    for (const l of db.lab_results) {
      if (l.deleted_at) continue;
      if (matches(l.test, l.value, l.unit, l.reference_range)) {
        results.push({
          id: l.id,
          entity: "Lab",
          title: `${l.test}: ${l.value} ${l.unit}`,
          subtitle: `Reference range: ${l.reference_range || "Not provided"}`,
          date: l.measured_date,
          targetTab: "records",
        });
      }
    }
  }

  if (entityFilter === "all" || entityFilter === "Medication") {
    for (const m of db.medications) {
      if (m.deleted_at) continue;
      if (matches(m.name, m.strength, m.instructions, m.form)) {
        results.push({
          id: m.id,
          entity: "Medication",
          title: `${m.name} (${m.strength})`,
          subtitle: `${m.form} · ${m.instructions || "No instructions"}`,
          date: m.start_date,
          targetTab: "track",
        });
      }
    }
  }

  if (entityFilter === "all" || entityFilter === "Symptom") {
    for (const s of db.symptom_entries) {
      if (s.deleted_at) continue;
      if (matches(s.symptom, s.category, s.body_location, s.triggers, s.notes)) {
        const parts = [
          s.category,
          s.body_location ? `Location: ${s.body_location}` : null,
          s.triggers ? `Triggers: ${s.triggers}` : null,
          s.notes || null,
        ].filter(Boolean);
        results.push({
          id: s.id,
          entity: "Symptom",
          title: `${s.symptom} (Severity ${s.severity}/10)`,
          subtitle: parts.join(" · ") || "Logged symptom",
          date: toLocalDateKey(s.started_at),
          targetTab: "track",
        });
      }
    }
  }

  if (entityFilter === "all" || entityFilter === "Doctor") {
    for (const d of db.doctors) {
      if (d.deleted_at) continue;
      if (matches(d.name, d.specialty, d.clinic)) {
        results.push({
          id: d.id,
          entity: "Doctor",
          title: d.name,
          subtitle: `${d.specialty} · ${d.clinic}`,
          date: toLocalDateKey(d.updated_at),
          targetTab: "care",
        });
      }
    }
  }

  if (entityFilter === "all" || entityFilter === "Appointment") {
    for (const a of db.appointments) {
      if (a.deleted_at) continue;
      if (matches(a.reason, a.outcome, a.status)) {
        results.push({
          id: a.id,
          entity: "Appointment",
          title: a.reason,
          subtitle: `${a.status} · ${formatDateTime(a.starts_at)}`,
          date: toLocalDateKey(a.starts_at),
          targetTab: "care",
        });
      }
    }
  }

  return results.sort((a, b) => (b.date > a.date ? 1 : -1));
}

// Offline template summary for visit preparation or when Assistant consent is off
export function buildOfflineVisitSummary(db: HealthDatabase): string {
  const activeMeds = db.medications.filter((m) => !m.deleted_at);
  const activeConds = db.conditions.filter((c) => !c.deleted_at && c.status !== "resolved");
  const activeAllergies = db.allergies.filter((a) => !a.deleted_at);
  const recentVitals = db.vital_readings
    .filter((v) => !v.deleted_at)
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))
    .slice(0, 6);
  const recentSymptoms = db.symptom_entries
    .filter((s) => !s.deleted_at)
    .sort((a, b) => (b.started_at > a.started_at ? 1 : -1))
    .slice(0, 5);

  const lines: string[] = [
    "Self-Reported Visit Summary (Offline Template)",
    `Generated: ${new Date().toLocaleDateString()}`,
    "",
    "Active Conditions:",
    ...(activeConds.length > 0
      ? activeConds.map((c) => `- ${c.name} (${c.status}${c.since ? `, since ${c.since}` : ""})`)
      : ["- None logged"]),
    "",
    "Allergies:",
    ...(activeAllergies.length > 0
      ? activeAllergies.map((a) => `- ${a.substance}: ${a.reaction} (${a.severity})`)
      : ["- None logged"]),
    "",
    "Current Medicines:",
    ...(activeMeds.length > 0
      ? activeMeds.map((m) => `- ${m.name} ${m.strength} (${m.form}) — ${m.instructions}`)
      : ["- None logged"]),
    "",
    "Recent Vitals:",
    ...(recentVitals.length > 0
      ? recentVitals.map((v) => {
          const fmt = formatVitalValue(v, db.settings.unit_prefs);
          return `- ${formatShortDate(v.measured_at)}: ${v.type.replace("_", " ")} ${fmt.display} ${fmt.unit}${v.context ? ` (${v.context})` : ""}`;
        })
      : ["- None logged"]),
    "",
    "Recent Symptoms:",
    ...(recentSymptoms.length > 0
      ? recentSymptoms.map((s) => {
          const extras = [
            s.category,
            s.body_location ? `Location: ${s.body_location}` : null,
            s.triggers ? `Triggers: ${s.triggers}` : null,
            s.notes || null,
          ].filter(Boolean);
          return `- ${formatDateTime(s.started_at)}: ${s.symptom} (Severity ${s.severity}/10)${extras.length ? ` · ${extras.join(" · ")}` : ""}`;
        })
      : ["- None logged"]),
  ];

  return lines.join("\n");
}
