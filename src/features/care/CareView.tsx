import React, { useState } from "react";
import {
  Plus,
  Calendar,
  UserRound,
  CheckSquare,
  Square,
  Trash2,
  ClipboardList,
  X,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import {
  buildOfflineVisitSummary,
  formatDateTime,
  localTimeZone,
  newUuid,
  nowIso,
} from "../../core/domain/rules";

export function CareView() {
  const { db, updateDb, pushToast } = useVault();

  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [showSummaryPreview, setShowSummaryPreview] = useState(false);

  // Doctor modal
  const [docModal, setDocModal] = useState(false);
  const [docName, setDocName] = useState("");
  const [docSpec, setDocSpec] = useState("");
  const [docClinic, setDocClinic] = useState("");
  const [docPhone, setDocPhone] = useState("");
  const [docAddr, setDocAddr] = useState("");

  // Appointment modal
  const [apptModal, setApptModal] = useState(false);
  const [apptReason, setApptReason] = useState("");
  const [apptDateTime, setApptDateTime] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    d.setHours(10, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [apptDocId, setApptDocId] = useState("");

  if (!db) return null;

  const activeDoctors = db.doctors.filter((d) => !d.deleted_at);
  const activeAppts = db.appointments
    .filter((a) => !a.deleted_at)
    .sort((a, b) => (a.starts_at > b.starts_at ? 1 : -1));

  const currentAppt =
    activeAppts.find((a) => a.id === selectedApptId) ?? activeAppts[0] ?? null;

  const currentQuestions = currentAppt
    ? db.visit_questions.filter(
        (q) => !q.deleted_at && q.appointment_id === currentAppt.id
      )
    : [];

  const currentDoc = currentAppt
    ? activeDoctors.find((d) => d.id === currentAppt.doctor_id)
    : undefined;

  const offlineSummary = buildOfflineVisitSummary(db);

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) return;
    const ts = nowIso();
    await updateDb((draft) => {
      draft.doctors.push({
        id: newUuid(),
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        name: docName.trim(),
        specialty: docSpec.trim(),
        clinic: docClinic.trim(),
        phone: docPhone.trim(),
        address: docAddr.trim(),
      });
      return draft;
    });
    setDocName("");
    setDocSpec("");
    setDocClinic("");
    setDocPhone("");
    setDocAddr("");
    setDocModal(false);
    pushToast("Doctor saved to directory");
  };

  const handleSaveAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptReason.trim()) return;
    const ts = nowIso();
    const id = newUuid();
    await updateDb((draft) => {
      draft.appointments.push({
        id,
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        doctor_id: apptDocId || null,
        starts_at: new Date(apptDateTime).toISOString(),
        reason: apptReason.trim(),
        status: "upcoming",
        outcome: "",
      });
      return draft;
    });
    setSelectedApptId(id);
    setApptReason("");
    setApptModal(false);
    pushToast("Appointment scheduled");
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAppt || !newQuestionText.trim()) return;
    const ts = nowIso();
    await updateDb((draft) => {
      draft.visit_questions.push({
        id: newUuid(),
        profile_id: draft.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: localTimeZone(),
        appointment_id: currentAppt.id,
        text: newQuestionText.trim(),
        answered: false,
      });
      return draft;
    });
    setNewQuestionText("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Care & Visit Prep
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Clinician directory, appointments, visit questions, and offline visit summary sheets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDocModal(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <Plus className="w-4 h-4" />
            Add Doctor
          </button>
          <button
            type="button"
            onClick={() => setApptModal(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" />
            Schedule Visit
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Appointments & Doctors List (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Appointments
            </h2>
            {activeAppts.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No appointments scheduled yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeAppts.map((a) => {
                  const doc = activeDoctors.find((d) => d.id === a.doctor_id);
                  const active = currentAppt?.id === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedApptId(a.id)}
                      className={`w-full text-left py-3 px-3 rounded-xl transition-colors ${
                        active
                          ? "bg-teal-50/70 dark:bg-teal-950/30"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {a.reason}
                        </p>
                        <span className="text-xs font-mono text-slate-500 capitalize">
                          {a.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {formatDateTime(a.starts_at)}
                        {doc ? ` · ${doc.name}` : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Doctors Directory
            </h2>
            {activeDoctors.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">No clinicians saved yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeDoctors.map((d) => (
                  <div
                    key={d.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <UserRound className="w-3.5 h-3.5 text-slate-400" />
                        {d.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {d.specialty} · {d.clinic}
                      </p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        {d.phone} {d.address ? `· ${d.address}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void updateDb((draft) => {
                          const target = draft.doctors.find((x) => x.id === d.id);
                          if (target) target.deleted_at = nowIso();
                          return draft;
                        });
                        pushToast(`Removed ${d.name}`, () => {
                          void updateDb((draft) => {
                            const target = draft.doctors.find((x) => x.id === d.id);
                            if (target) target.deleted_at = null;
                            return draft;
                          });
                        });
                      }}
                      aria-label={`Delete ${d.name}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Visit Prep Workspace (7 cols) */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          {currentAppt ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{formatDateTime(currentAppt.starts_at)}</span>
                    {currentDoc && <span>· {currentDoc.name}</span>}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {currentAppt.reason}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={currentAppt.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as
                        | "upcoming"
                        | "completed"
                        | "cancelled";
                      void updateDb((d) => {
                        const a = d.appointments.find((x) => x.id === currentAppt.id);
                        if (a) {
                          a.status = nextStatus;
                          a.updated_at = nowIso();
                        }
                        return d;
                      });
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowSummaryPreview((v) => !v)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    {showSummaryPreview ? "Hide summary" : "Visit sheet"}
                  </button>
                </div>
              </div>

              {showSummaryPreview && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    Offline Template Visit Sheet (No AI required)
                  </p>
                  <pre className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                    {offlineSummary}
                  </pre>
                </div>
              )}

              {/* Visit Questions Checklist */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Questions for this visit
                </h3>
                <form onSubmit={handleAddQuestion} className="flex gap-2">
                  <input
                    type="text"
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    placeholder="Add a question to ask during your visit..."
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium shrink-0"
                  >
                    Add
                  </button>
                </form>

                {currentQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No visit questions added yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {currentQuestions.map((q) => (
                      <li
                        key={q.id}
                        className="py-2.5 flex items-start justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            void updateDb((d) => {
                              const target = d.visit_questions.find(
                                (x) => x.id === q.id
                              );
                              if (target) target.answered = !target.answered;
                              return d;
                            });
                          }}
                          className="flex items-start gap-2.5 text-left flex-1 min-h-[36px]"
                        >
                          {q.answered ? (
                            <CheckSquare className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`text-sm ${
                              q.answered
                                ? "line-through text-slate-400"
                                : "text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {q.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void updateDb((d) => {
                              const target = d.visit_questions.find(
                                (x) => x.id === q.id
                              );
                              if (target) target.deleted_at = nowIso();
                              return d;
                            });
                          }}
                          aria-label="Delete question"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Outcome notes */}
              <label className="block space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Visit outcome / follow-up notes
                </span>
                <textarea
                  rows={3}
                  value={currentAppt.outcome}
                  onChange={(e) => {
                    const val = e.target.value;
                    void updateDb((d) => {
                      const a = d.appointments.find((x) => x.id === currentAppt.id);
                      if (a) {
                        a.outcome = val;
                        a.updated_at = nowIso();
                      }
                      return d;
                    });
                  }}
                  placeholder="Record what you and your clinician agreed on..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
            </>
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500">
                Schedule an appointment to prepare questions and generate an offline visit sheet.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Add Doctor Modal */}
      {docModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add Clinician</h2>
              <button
                type="button"
                onClick={() => setDocModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDoctor} className="space-y-3">
              <input
                type="text"
                required
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Doctor name"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="text"
                value={docSpec}
                onChange={(e) => setDocSpec(e.target.value)}
                placeholder="Specialty (e.g. Primary Care)"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="text"
                value={docClinic}
                onChange={(e) => setDocClinic(e.target.value)}
                placeholder="Clinic / Hospital"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="tel"
                value={docPhone}
                onChange={(e) => setDocPhone(e.target.value)}
                placeholder="Phone"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <input
                type="text"
                value={docAddr}
                onChange={(e) => setDocAddr(e.target.value)}
                placeholder="Address"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Save Clinician
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Appointment Modal */}
      {apptModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Schedule Appointment</h2>
              <button
                type="button"
                onClick={() => setApptModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAppt} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium">Reason for visit</span>
                <input
                  type="text"
                  required
                  value={apptReason}
                  onChange={(e) => setApptReason(e.target.value)}
                  placeholder="e.g. Annual physical & lab review"
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Date & time</span>
                <input
                  type="datetime-local"
                  required
                  value={apptDateTime}
                  onChange={(e) => setApptDateTime(e.target.value)}
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium">Clinician (optional)</span>
                <select
                  value={apptDocId}
                  onChange={(e) => setApptDocId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="">Unassigned</option>
                  {activeDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.specialty})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Save Appointment
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
