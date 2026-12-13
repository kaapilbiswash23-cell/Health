import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  FileLock2,
  Eye,
  Trash2,
  FileDown,
  X,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import { generateHealthPdfReport } from "../../core/export/pdfReport";
import {
  formatDateTime,
  localTimeZone,
  newUuid,
  nowIso,
  searchHealthDatabase,
  toLocalDateKey,
} from "../../core/domain/rules";
import { Attachment, MedicalRecord } from "../../core/domain/types";

export function RecordsView() {
  const { db, updateDb, saveAttachment, openDecryptedAttachmentUrl, pushToast } =
    useVault();

  const [query, setQuery] = useState("");
  const [entityFilter, setEntityFilter] = useState("all");
  const [activeSub, setActiveSub] = useState<"documents" | "labs" | "export">(
    "documents"
  );

  // Add record modal
  const [recOpen, setRecOpen] = useState(false);
  const [recTitle, setRecTitle] = useState("");
  const [recType, setRecType] = useState<MedicalRecord["type"]>("lab_report");
  const [recDate, setRecDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recNotes, setRecNotes] = useState("");
  const [recFile, setRecFile] = useState<File | null>(null);

  // Add lab modal
  const [labOpen, setLabOpen] = useState(false);
  const [labTest, setLabTest] = useState("");
  const [labVal, setLabVal] = useState("");
  const [labUnit, setLabUnit] = useState("");
  const [labRef, setLabRef] = useState("");
  const [labDate, setLabDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Encrypted attachment viewer
  const [viewerModal, setViewerModal] = useState<{
    name: string;
    mime: string;
    url: string;
  } | null>(null);

  // PDF Export options
  const [pdfStart, setPdfStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [pdfEnd, setPdfEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [incProfile, setIncProfile] = useState(true);
  const [incMeds, setIncMeds] = useState(true);
  const [incVitals, setIncVitals] = useState(true);
  const [incSymptoms, setIncSymptoms] = useState(true);
  const [incLabs, setIncLabs] = useState(true);
  const [incWellness, setIncWellness] = useState(true);

  const searchResults = useMemo(() => {
    if (!db) return [];
    if (!query.trim() && entityFilter === "all") return [];
    return searchHealthDatabase(db, query, entityFilter);
  }, [db, query, entityFilter]);

  if (!db) return null;

  const activeRecords = db.medical_records
    .filter((r) => !r.deleted_at)
    .sort((a, b) => (b.date > a.date ? 1 : -1));
  const activeLabs = db.lab_results
    .filter((l) => !l.deleted_at)
    .sort((a, b) => (b.measured_date > a.measured_date ? 1 : -1));

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return;
    const ts = nowIso();
    const tz = localTimeZone();
    const recordId = newUuid();
    let newAttachment: Attachment | null = null;

    if (recFile) {
      const attId = newUuid();
      const { iv_b64, checksum } = await saveAttachment(recFile, attId);
      newAttachment = {
        id: attId,
        profile_id: db.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: tz,
        record_id: recordId,
        name: recFile.name,
        mime: recFile.type || "application/octet-stream",
        size: recFile.size,
        checksum,
        iv_b64,
      };
    }

    await updateDb((draft) => {
      draft.medical_records.push({
        id: recordId,
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: tz,
        type: recType,
        title: recTitle.trim(),
        date: recDate,
        doctor_id: null,
        notes: recNotes.trim(),
      });
      if (newAttachment) {
        draft.attachments.push(newAttachment);
      }
      return draft;
    });

    setRecTitle("");
    setRecNotes("");
    setRecFile(null);
    setRecOpen(false);
    pushToast(
      newAttachment
        ? "Record & AES-GCM encrypted file saved"
        : "Medical record saved"
    );
  };

  const handleOpenAttachment = async (att: Attachment) => {
    const url = await openDecryptedAttachmentUrl(att.id, att.iv_b64, att.mime);
    if (!url) {
      pushToast("Could not decrypt attachment from local vault");
      return;
    }
    setViewerModal({ name: att.name, mime: att.mime, url });
  };

  const closeViewer = () => {
    if (viewerModal) {
      URL.revokeObjectURL(viewerModal.url);
    }
    setViewerModal(null);
  };

  const handleSaveLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labTest.trim() || !labVal.trim()) return;
    const ts = nowIso();
    await updateDb((draft) => {
      draft.lab_results.push({
        id: newUuid(),
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        record_id: activeRecords[0]?.id ?? "",
        test: labTest.trim(),
        value: labVal.trim(),
        unit: labUnit.trim(),
        reference_range: labRef.trim(),
        measured_date: labDate,
      });
      return draft;
    });
    setLabTest("");
    setLabVal("");
    setLabUnit("");
    setLabRef("");
    setLabOpen(false);
    pushToast("Lab result saved");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Records & Search
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Encrypted local document vault, lab results, full-text search, and self-reported PDF export
          </p>
        </div>

        <div className="w-full sm:w-auto max-w-full overflow-x-auto flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ["documents", "Documents"],
              ["labs", "Lab Results"],
              ["export", "Export PDF"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSub(id)}
              className={`shrink-0 whitespace-nowrap min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeSub === id
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Full-Text Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search records, labs, medicines, symptoms, doctors..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["all", "Record", "Lab", "Medication", "Symptom", "Doctor", "Appointment"].map(
            (f) => (
              <button
                key={f}
                type="button"
                onClick={() => setEntityFilter(f)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors ${
                  entityFilter === f
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                }`}
              >
                {f === "all" ? "All types" : f}
              </button>
            )
          )}
        </div>

        {(query.trim() || entityFilter !== "all") && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 mb-2">
              {searchResults.length} matching entries (deleted items excluded)
            </p>
            {searchResults.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">No matching records found.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {searchResults.map((item) => (
                  <div
                    key={`${item.entity}-${item.id}`}
                    className="py-2.5 flex items-baseline justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.entity} · {item.subtitle}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-400 shrink-0">
                      {item.date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* DOCUMENTS & ENCRYPTED ATTACHMENTS */}
      {activeSub === "documents" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Medical Records & Encrypted Files
            </h2>
            <button
              type="button"
              onClick={() => setRecOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Document / Scan
            </button>
          </div>

          {activeRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center">
              <p className="text-sm text-slate-500">
                No medical documents stored yet. Scans are encrypted locally with AES-GCM.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {activeRecords.map((rec) => {
                const attachments = db.attachments.filter(
                  (a) => !a.deleted_at && a.record_id === rec.id
                );
                return (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                          {rec.type.replace("_", " ")} ·{" "}
                          <span className="font-mono">{rec.date}</span>
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {rec.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void updateDb((d) => {
                            const target = d.medical_records.find((x) => x.id === rec.id);
                            if (target) target.deleted_at = nowIso();
                            return d;
                          });
                          pushToast(`Removed "${rec.title}"`, () => {
                            void updateDb((d) => {
                              const target = d.medical_records.find((x) => x.id === rec.id);
                              if (target) target.deleted_at = null;
                              return d;
                            });
                          });
                        }}
                        aria-label={`Delete ${rec.title}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {rec.notes && (
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {rec.notes}
                      </p>
                    )}

                    {attachments.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        {attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 truncate">
                              <FileLock2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{att.name}</span>
                              <span className="font-mono text-slate-400">
                                ({Math.round(att.size / 1024)} KB)
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenAttachment(att)}
                              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Decrypt & View
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LAB RESULTS */}
      {activeSub === "labs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Lab Results
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reference ranges are copied strictly from your lab report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLabOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Lab Result
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Test</th>
                  <th className="py-3 px-4 font-medium">Value</th>
                  <th className="py-3 px-4 font-medium">Report Reference</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeLabs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      No lab results added yet.
                    </td>
                  </tr>
                ) : (
                  activeLabs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">
                        {l.measured_date}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {l.test}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {l.value}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          {l.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {l.reference_range || "—"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            void updateDb((d) => {
                              const target = d.lab_results.find((x) => x.id === l.id);
                              if (target) target.deleted_at = nowIso();
                              return d;
                            });
                            pushToast(`Deleted ${l.test}`, () => {
                              void updateDb((d) => {
                                const target = d.lab_results.find((x) => x.id === l.id);
                                if (target) target.deleted_at = null;
                                return d;
                              });
                            });
                          }}
                          aria-label={`Delete ${l.test}`}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXPORT PDF */}
      {activeSub === "export" && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Export PDF Summary
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Generates a clean printable PDF stamped as self-reported personal data. Note: downloaded PDFs are unencrypted so any clinician can open them.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 min-w-0">
                <span className="text-xs font-medium">From</span>
                <input
                  type="date"
                  value={pdfStart}
                  onChange={(e) => setPdfStart(e.target.value)}
                  className="w-full min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
              <label className="block space-y-1 min-w-0">
                <span className="text-xs font-medium">To</span>
                <input
                  type="date"
                  value={pdfEnd}
                  onChange={(e) => setPdfEnd(e.target.value)}
                  className="w-full min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Sections to include
              </p>
              {(
                [
                  [incProfile, setIncProfile, "Profile, Conditions & Allergies"],
                  [incMeds, setIncMeds, "Medications & Adherence"],
                  [incVitals, setIncVitals, "Vital Readings"],
                  [incSymptoms, setIncSymptoms, "Symptoms Log"],
                  [incLabs, setIncLabs, "Lab Results"],
                  [incWellness, setIncWellness, "Sleep, Hydration & Activity"],
                ] as const
              ).map(([checked, setter, label]) => (
                <label
                  key={label}
                  className="min-h-[36px] flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setter(e.target.checked)}
                    className="w-4 h-4 accent-teal-600 rounded"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                generateHealthPdfReport(db, {
                  startDate: pdfStart,
                  endDate: pdfEnd,
                  includeProfile: incProfile,
                  includeMedications: incMeds,
                  includeVitals: incVitals,
                  includeSymptoms: incSymptoms,
                  includeLabs: incLabs,
                  includeWellness: incWellness,
                })
              }
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
            >
              <FileDown className="w-4 h-4" />
              Download PDF Report
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                Report Preview
              </p>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                MediCare — Personal Health Summary
              </h3>
              <p className="text-xs text-slate-500">
                Self-reported personal data · Informational only · {pdfStart} to {pdfEnd}
              </p>
            </div>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {incProfile && (
                <p>
                  Profile: {db.profile.name || "Not specified"} · Blood Group:{" "}
                  {db.profile.blood_group || "—"} ·{" "}
                  {db.allergies.filter((a) => !a.deleted_at).length} allergies ·{" "}
                  {db.conditions.filter((c) => !c.deleted_at).length} conditions
                </p>
              )}
              {incMeds && (
                <p>
                  Medications: {db.medications.filter((m) => !m.deleted_at).length} active
                  medications included
                </p>
              )}
              {incVitals && (
                <p>
                  Vitals: {db.vital_readings.filter((v) => !v.deleted_at).length} total
                  logged readings in vault
                </p>
              )}
              {incSymptoms && (
                <div className="space-y-1">
                  <p>
                    Symptoms:{" "}
                    {
                      db.symptom_entries.filter(
                        (s) =>
                          !s.deleted_at &&
                          toLocalDateKey(s.started_at) >= pdfStart &&
                          toLocalDateKey(s.started_at) <= pdfEnd
                      ).length
                    }{" "}
                    entries in selected range
                  </p>
                  <ul className="pl-3 space-y-0.5 text-slate-500 dark:text-slate-400">
                    {db.symptom_entries
                      .filter(
                        (s) =>
                          !s.deleted_at &&
                          toLocalDateKey(s.started_at) >= pdfStart &&
                          toLocalDateKey(s.started_at) <= pdfEnd
                      )
                      .sort((a, b) => (b.started_at > a.started_at ? 1 : -1))
                      .slice(0, 5)
                      .map((s) => (
                        <li key={s.id}>
                          • {formatDateTime(s.started_at)} — {s.symptom} ({s.severity}/10)
                          {s.body_location ? ` · ${s.body_location}` : ""}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              {incLabs && (
                <p>
                  Lab Results: {db.lab_results.filter((l) => !l.deleted_at).length}{" "}
                  entries in vault
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Document Modal */}
      {recOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add Medical Record</h2>
              <button
                type="button"
                onClick={() => setRecOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRecord} className="space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium">Title</span>
                <input
                  type="text"
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="e.g. Annual Blood Panel"
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Type</span>
                  <select
                    value={recType}
                    onChange={(e) =>
                      setRecType(e.target.value as MedicalRecord["type"])
                    }
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="lab_report">Lab Report</option>
                    <option value="imaging">Imaging / Scan</option>
                    <option value="prescription">Prescription</option>
                    <option value="discharge">Discharge Summary</option>
                    <option value="note">Clinical Note</option>
                  </select>
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Date</span>
                  <input
                    type="date"
                    value={recDate}
                    onChange={(e) => setRecDate(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={2}
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium">
                  Attach scan or PDF (encrypted with AES-GCM)
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf,.txt"
                  onChange={(e) => setRecFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-600 dark:text-slate-400"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Encrypt & Save Record
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Lab Result Modal */}
      {labOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add Lab Result</h2>
              <button
                type="button"
                onClick={() => setLabOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveLab} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium">Test Name</span>
                <input
                  type="text"
                  required
                  value={labTest}
                  onChange={(e) => setLabTest(e.target.value)}
                  placeholder="e.g. HbA1c"
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Value</span>
                  <input
                    type="text"
                    required
                    value={labVal}
                    onChange={(e) => setLabVal(e.target.value)}
                    placeholder="5.4"
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1 min-w-0">
                  <span className="text-xs font-medium">Unit</span>
                  <input
                    type="text"
                    value={labUnit}
                    onChange={(e) => setLabUnit(e.target.value)}
                    placeholder="%"
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Reference Range (from report)</span>
                <input
                  type="text"
                  value={labRef}
                  onChange={(e) => setLabRef(e.target.value)}
                  placeholder="4.0 - 5.6 %"
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Date</span>
                <input
                  type="date"
                  value={labDate}
                  onChange={(e) => setLabDate(e.target.value)}
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Save Lab Result
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Temporary Decrypted Attachment Viewer */}
      {viewerModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-3xl w-full max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {viewerModal.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Temporary decrypted copy — cleared from memory when closed
                </p>
              </div>
              <button
                type="button"
                onClick={closeViewer}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
              {viewerModal.mime.startsWith("image/") ? (
                <img
                  src={viewerModal.url}
                  alt={viewerModal.name}
                  className="max-w-full max-h-[70vh] rounded-lg object-contain"
                />
              ) : (
                <iframe
                  src={viewerModal.url}
                  title={viewerModal.name}
                  className="w-full h-[70vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
