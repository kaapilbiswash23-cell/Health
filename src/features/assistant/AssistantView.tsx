import React, { useMemo, useState } from "react";
import {
  ShieldCheck,
  Send,
  AlertTriangle,
  Eye,
  EyeOff,
  FileText,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import {
  buildOfflineVisitSummary,
  detectUrgentSymptomText,
  formatShortDate,
  formatVitalValue,
  localTimeZone,
  newUuid,
  nowIso,
} from "../../core/domain/rules";

interface ShareableItem {
  id: string;
  category: string;
  date: string;
  title: string;
  summary: string;
}

export function AssistantView() {
  const { db, updateDb, pushToast } = useVault();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewPayload, setPreviewPayload] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [urgentBanner, setUrgentBanner] = useState(false);
  const [showOfflineTemplate, setShowOfflineTemplate] = useState(false);

  // Build anonymized shareable snippets (never includes name, contacts, or file attachments)
  const shareableItems: ShareableItem[] = useMemo(() => {
    if (!db) return [];
    const items: ShareableItem[] = [];

    for (const m of db.medications) {
      if (m.deleted_at) continue;
      items.push({
        id: m.id,
        category: "Medication",
        date: m.start_date,
        title: `${m.name} ${m.strength}`,
        summary: `${m.form}, instructions: ${m.instructions || "none"}`,
      });
    }

    for (const v of db.vital_readings
      .filter((x) => !x.deleted_at)
      .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))
      .slice(0, 10)) {
      const fmt = formatVitalValue(v, db.settings.unit_prefs);
      items.push({
        id: v.id,
        category: "Vital",
        date: v.measured_at.slice(0, 10),
        title: `${v.type.replace("_", " ")} ${fmt.display} ${fmt.unit}`,
        summary: v.context ? `Context: ${v.context}` : "Home reading",
      });
    }

    for (const s of db.symptom_entries.filter((x) => !x.deleted_at).slice(0, 10)) {
      items.push({
        id: s.id,
        category: "Symptom",
        date: s.started_at.slice(0, 10),
        title: `${s.symptom} (${s.severity}/10)`,
        summary: [
          s.category,
          s.body_location && `Location: ${s.body_location}`,
          s.triggers && `Triggers: ${s.triggers}`,
          s.notes,
        ]
          .filter(Boolean)
          .join("; "),
      });
    }

    for (const l of db.lab_results.filter((x) => !x.deleted_at).slice(0, 10)) {
      items.push({
        id: l.id,
        category: "Lab",
        date: l.measured_date,
        title: `${l.test}: ${l.value} ${l.unit}`,
        summary: `Reference range: ${l.reference_range || "not specified"}`,
      });
    }

    return items;
  }, [db]);

  if (!db) return null;

  const selectedRecords = shareableItems.filter((item) =>
    selectedIds.includes(item.id)
  );
  const messages = db.ai_messages.filter((m) => !m.deleted_at);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const setConsent = async (granted: boolean) => {
    await updateDb((d) => {
      d.settings.ai_consent_granted = granted;
      d.settings.ai_consent_timestamp = granted ? nowIso() : null;
      return d;
    });
    pushToast(granted ? "AI Assistant enabled" : "AI Assistant consent withdrawn");
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);

    // Fixed on-device urgent symptom check before calling network
    if (detectUrgentSymptomText(trimmed)) {
      setUrgentBanner(true);
    }

    const userMsgId = newUuid();
    const ts = nowIso();
    const tz = localTimeZone();
    const threadId = db.ai_threads[0]?.id ?? newUuid();

    await updateDb((d) => {
      if (d.ai_threads.length === 0) {
        d.ai_threads.push({
          id: threadId,
          profile_id: d.profile.id,
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
          time_zone: tz,
          title: "Health Education & Visit Prep",
        });
      }
      d.ai_messages.push({
        id: userMsgId,
        profile_id: d.profile.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        time_zone: tz,
        thread_id: threadId,
        role: "user",
        text: trimmed,
        shared_record_ids: selectedRecords.map((r) => r.id),
      });
      return d;
    });

    setInput("");
    setSending(true);

    try {
      const resp = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentGranted: true,
          message: trimmed,
          selectedRecords,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Assistant request failed.");
      }
      const replyTs = nowIso();
      await updateDb((d) => {
        d.ai_messages.push({
          id: newUuid(),
          profile_id: d.profile.id,
          created_at: replyTs,
          updated_at: replyTs,
          deleted_at: null,
          time_zone: tz,
          thread_id: threadId,
          role: "assistant",
          text: data.reply,
          shared_record_ids: data.citedRecordIds ?? [],
          provider: data.provider,
        });
        return d;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Network or server error contacting AI Assistant."
      );
    } finally {
      setSending(false);
    }
  };

  if (!db.settings.ai_consent_granted) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                Optional AI Assistant (Off by default)
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                MediCare works completely offline without this feature. If you opt in, you can ask general health questions, summarize entries you explicitly pick, and draft questions for your doctor.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Provider & data minimization
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Powered by Google Gemini (gemini-4-hydrogen) via this app&apos;s stateless server route. Your name, contacts, and file attachments are never sent by default, and the server stores or logs zero content.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Strict clinical guardrails
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                The assistant refuses diagnosis and medication or dose changes, cites only the entries you selected, and can be turned off anytime.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setConsent(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
            >
              Enable AI Assistant
            </button>
            <button
              type="button"
              onClick={() => setShowOfflineTemplate((v) => !v)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
            >
              <FileText className="w-4 h-4" />
              {showOfflineTemplate ? "Hide offline template" : "Use offline visit summary"}
            </button>
          </div>

          {showOfflineTemplate && (
            <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans">
              {buildOfflineVisitSummary(db)}
            </pre>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Provider: Google Gemini (gemini-4-hydrogen) · Informational only · Zero server storage
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConsent(false)}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Withdraw consent & turn off
        </button>
      </div>

      {urgentBanner && (
        <div className="rounded-2xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-red-800 dark:text-red-200">
              Seek immediate medical help if this is an emergency
            </h2>
            <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">
              Your message mentioned symptoms that can require urgent care. Please call local emergency services (such as 911 / 112 / 999) or go to the nearest emergency department immediately instead of waiting for an app response. On-device checks cannot detect every emergency.
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Select Records to Share (5 cols) */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Choose records to share ({selectedRecords.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Names, contacts, and attachments are stripped automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewPayload((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              {previewPayload ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {previewPayload ? "Hide" : "Preview"}
            </button>
          </div>

          {previewPayload && (
            <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-48 text-slate-700 dark:text-slate-300">
              {selectedRecords.length > 0
                ? JSON.stringify(selectedRecords, null, 2)
                : "// No personal records selected"}
            </pre>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {shareableItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No records in vault yet.</p>
            ) : (
              shareableItems.map((item) => {
                const checked = selectedIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="py-2.5 flex items-start gap-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(item.id)}
                      className="mt-1 w-4 h-4 accent-teal-600 rounded"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.category} · {item.date} · {item.summary}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </section>

        {/* Chat Workspace (7 cols) */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[520px] max-h-[680px]">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Try asking to summarize selected labs or draft doctor visit questions
            </span>
            <div className="flex gap-1.5">
              {[
                "Summarize my selected records",
                "Draft 3 questions for my doctor",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setInput(prompt)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center py-12">
                <p className="text-sm text-slate-500 max-w-sm">
                  Select any entries on the left (optional) and ask a question below. Answers cite the exact entries you shared.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-teal-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {m.text}
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 px-1">
                    {formatShortDate(m.created_at)}
                    {m.shared_record_ids.length > 0
                      ? ` · ${m.shared_record_ids.length} selected entries`
                      : ""}
                  </span>
                </div>
              ))
            )}
            {sending && (
              <div className="text-xs text-slate-500 animate-pulse">
                Reviewing selected context...
              </div>
            )}
            {errorMsg && (
              <div className="p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a general health question or summarize selected entries..."
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
