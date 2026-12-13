import { jsPDF } from "jspdf";
import { HealthDatabase } from "../domain/types";
import {
  calculateSleepMinutes,
  formatDurationMinutes,
  formatShortDate,
  formatVitalValue,
  toLocalDateKey,
} from "../domain/rules";

export interface ReportExportOptions {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  includeProfile: boolean;
  includeMedications: boolean;
  includeVitals: boolean;
  includeSymptoms: boolean;
  includeLabs: boolean;
  includeWellness: boolean;
}

export function generateHealthPdfReport(
  db: HealthDatabase,
  opts: ReportExportOptions
): void {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 40) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 56) {
      doc.addPage();
      y = 52;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(36);
    y += 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(text, margin, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const addLine = (text: string, muted = false) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(muted ? 100 : 30, muted ? 116 : 41, muted ? 139 : 59);
    const wrapped = doc.splitTextToSize(text, maxWidth);
    ensureSpace(wrapped.length * 14 + 4);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 14 + 3;
  };

  // Header Banner
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(13, 148, 136);
  doc.text("MediCare — Personal Health Summary", margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `SELF-REPORTED PERSONAL DATA · INFORMATIONAL ONLY · NOT A CLINICAL RECORD`,
    margin,
    y
  );
  y += 14;
  doc.text(
    `Report Range: ${opts.startDate} to ${opts.endDate} · Generated ${new Date().toLocaleDateString()}`,
    margin,
    y
  );
  y += 16;

  if (opts.includeProfile) {
    addHeading("Profile, Conditions & Allergies");
    addLine(
      `Name: ${db.profile.name || "Not specified"} · DOB: ${db.profile.birth_date || "—"} · Blood Group: ${db.profile.blood_group || "—"} · Height: ${db.profile.height_cm ? `${db.profile.height_cm} cm` : "—"}`
    );
    const allergies = db.allergies.filter((a) => !a.deleted_at);
    addLine(
      `Allergies: ${
        allergies.length
          ? allergies.map((a) => `${a.substance} (${a.severity}: ${a.reaction})`).join("; ")
          : "None recorded"
      }`
    );
    const conditions = db.conditions.filter((c) => !c.deleted_at);
    addLine(
      `Conditions: ${
        conditions.length
          ? conditions.map((c) => `${c.name} [${c.status}]`).join("; ")
          : "None recorded"
      }`
    );
  }

  if (opts.includeMedications) {
    addHeading("Medications & Adherence");
    const meds = db.medications.filter((m) => !m.deleted_at);
    if (meds.length === 0) {
      addLine("No active medications recorded.", true);
    } else {
      for (const m of meds) {
        addLine(`• ${m.name} ${m.strength} (${m.form}) — ${m.instructions || "No instructions"}`);
      }
    }
    const logsInRange = db.dose_logs.filter(
      (l) =>
        !l.deleted_at &&
        toLocalDateKey(l.due_at) >= opts.startDate &&
        toLocalDateKey(l.due_at) <= opts.endDate
    );
    if (logsInRange.length > 0) {
      const taken = logsInRange.filter((l) => l.status === "taken").length;
      const pct = Math.round((taken / logsInRange.length) * 100);
      addLine(
        `Logged doses in period: ${taken} taken of ${logsInRange.length} recorded (${pct}%).`,
        true
      );
    }
  }

  if (opts.includeVitals) {
    addHeading("Vital Readings");
    const vitals = db.vital_readings
      .filter(
        (v) =>
          !v.deleted_at &&
          toLocalDateKey(v.measured_at) >= opts.startDate &&
          toLocalDateKey(v.measured_at) <= opts.endDate
      )
      .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1));
    if (vitals.length === 0) {
      addLine("No vital readings in selected date range.", true);
    } else {
      for (const v of vitals.slice(0, 40)) {
        const fmt = formatVitalValue(v, db.settings.unit_prefs);
        addLine(
          `${formatShortDate(v.measured_at)} — ${v.type.replace("_", " ")}: ${fmt.display} ${fmt.unit}${v.context ? ` (${v.context})` : ""}`
        );
      }
    }
  }

  if (opts.includeSymptoms) {
    addHeading("Symptoms Log");
    const symptoms = db.symptom_entries
      .filter(
        (s) =>
          !s.deleted_at &&
          toLocalDateKey(s.started_at) >= opts.startDate &&
          toLocalDateKey(s.started_at) <= opts.endDate
      )
      .sort((a, b) => (b.started_at > a.started_at ? 1 : -1));
    if (symptoms.length === 0) {
      addLine("No symptom entries in selected date range.", true);
    } else {
      for (const s of symptoms) {
        const dt = new Date(s.started_at).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
        const details = [
          s.category,
          s.body_location ? `Location: ${s.body_location}` : null,
          s.triggers ? `Triggers: ${s.triggers}` : null,
          s.notes || null,
        ].filter(Boolean);
        addLine(
          `${dt} — ${s.symptom} (Severity ${s.severity}/10)${details.length ? ` · ${details.join(" · ")}` : ""}`
        );
      }
    }
  }

  if (opts.includeLabs) {
    addHeading("Lab Results (User-Entered)");
    const labs = db.lab_results.filter(
      (l) =>
        !l.deleted_at &&
        l.measured_date >= opts.startDate &&
        l.measured_date <= opts.endDate
    );
    if (labs.length === 0) {
      addLine("No lab results in selected date range.", true);
    } else {
      for (const l of labs) {
        addLine(
          `${l.measured_date} — ${l.test}: ${l.value} ${l.unit} (Reference: ${l.reference_range || "—"})`
        );
      }
    }
  }

  if (opts.includeWellness) {
    addHeading("Sleep, Hydration & Activity");
    const sleeps = db.sleep_logs.filter(
      (s) =>
        !s.deleted_at &&
        toLocalDateKey(s.end) >= opts.startDate &&
        toLocalDateKey(s.end) <= opts.endDate
    );
    const activities = db.activity_logs.filter(
      (a) =>
        !a.deleted_at &&
        toLocalDateKey(a.logged_at) >= opts.startDate &&
        toLocalDateKey(a.logged_at) <= opts.endDate
    );
    addLine(
      `Sleep sessions logged: ${sleeps.length}${
        sleeps.length
          ? ` (Avg ${formatDurationMinutes(
              Math.round(
                sleeps.reduce((acc, s) => acc + calculateSleepMinutes(s.start, s.end), 0) /
                  sleeps.length
              )
            )})`
          : ""
      }`
    );
    addLine(`Activities logged: ${activities.length}`);
  }

  doc.save(`medicare-health-summary-${opts.endDate}.pdf`);
}
