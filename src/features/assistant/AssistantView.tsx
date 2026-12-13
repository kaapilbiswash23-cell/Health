import React, { useMemo, useRef, useState } from "react";
import {
  ShieldCheck,
  Send,
  AlertTriangle,
  Eye,
  EyeOff,
  FileText,
  Phone,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useVault } from "../../app/VaultContext";
import {
  buildShareableRecords,
  getLocalAssistantReply,
  selectRelevantRecords,
  trimHistoryForApi,
} from "../../core/domain/assistantHelpers";
import {
  buildOfflineVisitSummary,
  detectUrgentSymptomText,
  formatShortDate,
  localTimeZone,
  newUuid,
  nowIso,
} from "../../core/domain/rules";

export function AssistantView() {
  const { db, updateDb, pushToast } = useVault();
  const [manualMode, setManualMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [previewPayload, setPreviewPayload] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState<{
    text: string;
    kind: "limit" | "error";
  } | null>(null);
  const [urgentBanner, setUrgentBanner] = useState(false);
  const [showOfflineTemplate, setShowOfflineTemplate] = useState(false);

  // Synchronous double-tap & duplicate submission guards
  const inFlightRef = useRef(false);
  const lastSubmittedRef = useRef<{ text: string; at: number } | null>(null);

  const shareableItems = useMemo(() => {
    if (!db) return [];
    return buildShareableRecords(db);
  }, [db]);

  if (!db) return null;

  const manualRecords = shareableItems.filter((item) =>
    selectedIds.includes(item.id)
  );
  const previewRelevant = useMemo(
    () =>
      manualMode
        ? manualRecords.slice(0, 8)
        : selectRelevantRecords(input || "general health", shareableItems),
    [manualMode, manualRecords, input, shareableItems]
  );

  const messages = db.ai_messages.filter((m) => !m.deleted_at);

  const toggleSelect = (id: string) => {
    setManualMode(true);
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
    pushToast(granted ? "AI Companion enabled" : "AI Companion turned off");
  };

  const handleSend = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed) return;

    // Block double taps while a request is in flight
    if (inFlightRef.current || sending) return;

    // Block accidental duplicate consecutive requests within 4 seconds
    const nowMs = Date.now();
    if (
      lastSubmittedRef.current &&
      lastSubmittedRef.current.text.toLowerCase() === trimmed.toLowerCase() &&
      nowMs - lastSubmittedRef.current.at < 4000
    ) {
      return;
    }

    inFlightRef.current = true;
    lastSubmittedRef.current = { text: trimmed, at: nowMs };
    setNoticeMsg(null);

    // Offline on-device emergency warning check (always runs first, even without internet/quota)
    const isUrgent = detectUrgentSymptomText(trimmed);
    if (isUrgent) {
      setUrgentBanner(true);
    }

    const recordsToShare = (
      manualMode
        ? manualRecords.slice(0, 8)
        : selectRelevantRecords(trimmed, shareableItems)
    ).map(({ id, category, date, title, summary }) => ({
      id,
      category,
      date,
      title,
      summary,
    }));

    const userMsgId = newUuid();
    const ts = nowIso();
    const tz = localTimeZone();
    const threadId = db.ai_threads[0]?.id ?? newUuid();

    setInput("");
    setSending(true);

    try {
      await updateDb((d) => {
        if (d.ai_threads.length === 0) {
          d.ai_threads.push({
            id: threadId,
            profile_id: d.profile.id,
            created_at: ts,
            updated_at: ts,
            deleted_at: null,
            time_zone: tz,
            title: "Health Companion",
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
          shared_record_ids: recordsToShare.map((r) => r.id),
        });
        return d;
      });

      // Zero-token local response for greetings & MediCare how-to questions
      const localReply = getLocalAssistantReply(trimmed);
      if (localReply) {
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
            text: localReply,
            shared_record_ids: [],
            provider: "MediCare Offline Companion",
          });
          return d;
        });
        return;
      }

      // If offline right now, still give immediate emergency guidance when needed
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        if (isUrgent) {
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
              text: "Please get emergency medical help immediately—call local emergency services (911 / 112 / 999) or go to the nearest emergency room. You are offline right now, so please don't wait to seek care.",
              shared_record_ids: [],
              provider: "MediCare Offline Safety",
            });
            return d;
          });
        } else {
          setNoticeMsg({
            kind: "limit",
            text: "You appear to be offline. Emergency warnings, symptom tracking, and visit summaries still work without internet.",
          });
        }
        return;
      }

      // Send only the last 6 messages and only the relevant health records
      const historyForApi = trimHistoryForApi(messages);

      const resp = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentGranted: true,
          message: trimmed,
          selectedRecords: recordsToShare,
          history: historyForApi,
        }),
      });
      const data = await resp.json().catch(() => ({}));

      if (!resp.ok) {
        const isLimit = resp.status === 429 || data?.code === "RATE_LIMIT";
        if (isUrgent) {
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
              text: "Please get emergency medical help immediately—call 911 (or your local emergency number) or go to the nearest emergency room right away. Even though the online assistant couldn't respond just now, please don't wait to get urgent care.",
              shared_record_ids: [],
              provider: "MediCare Offline Safety",
            });
            return d;
          });
        }
        setNoticeMsg({
          kind: isLimit ? "limit" : "error",
          text:
            data?.error ||
            (isLimit
              ? "AI usage limit reached for now. Please try again in a little while—all offline tracking and emergency warnings still work."
              : "Couldn't reach the AI companion right now. All offline tracking and emergency warnings still work."),
        });
        return;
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
    } catch {
      if (isUrgent) {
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
            text: "Please get emergency medical help immediately—call 911 (or your local emergency number) or go to the nearest emergency room right away.",
            shared_record_ids: [],
            provider: "MediCare Offline Safety",
          });
          return d;
        });
      }
      setNoticeMsg({
        kind: "error",
        text: "Connection issue reaching the AI companion. Emergency warnings and all offline tracking still work.",
      });
    } finally {
      inFlightRef.current = false;
      setSending(false);
    }
  };

  if (!db.settings.ai_consent_granted) {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
                Optional Health Companion
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                MediCare works completely offline without this feature. Turn it on anytime for short, friendly answers tailored to your relevant health notes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Minimal data shared
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Only relevant entries and your last 6 messages are sent. Your name, contacts, and files stay on your phone.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Informational & safe
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Never diagnoses or suggests medicines. Emergency warnings work offline even without connection.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => setConsent(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors text-center"
            >
              Enable Health Companion
            </button>
            <button
              type="button"
              onClick={() => setShowOfflineTemplate((v) => !v)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
            >
              <FileText className="w-4 h-4" />
              {showOfflineTemplate ? "Hide offline template" : "Use offline visit summary"}
            </button>
          </div>

          {showOfflineTemplate && (
            <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans overflow-x-auto">
              {buildOfflineVisitSummary(db)}
            </pre>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Health Companion
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Short, friendly replies · Only shares relevant notes · Zero server storage
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConsent(false)}
          className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0"
        >
          Turn off AI
        </button>
      </div>

      {urgentBanner && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-red-900 dark:text-red-100">
                Get emergency medical help immediately
              </h2>
              <p className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                You mentioned symptoms that need urgent care. Call your local emergency number (911 / 112 / 999) or go to the nearest emergency room right away.
              </p>
            </div>
          </div>
          <a
            href="tel:911"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 transition-colors"
          >
            <Phone className="w-4 h-4" />
            Call Emergency (911)
          </a>
        </div>
      )}

      {/* Mobile-first order: Chat comes FIRST on Android phones, Context selector below/collapsible */}
      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-5 items-start">
        {/* Chat Workspace (Top on mobile, 7 cols right on desktop) */}
        <section className="w-full order-1 lg:order-2 lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[440px] max-h-[68vh] sm:max-h-[640px] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
              {[
                "I have a headache",
                "Stomach pain since morning",
                "How do I log symptoms?",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(undefined, prompt)}
                  className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setRecordsOpen((v) => !v)}
              className="lg:hidden shrink-0 min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Notes ({previewRelevant.length})</span>
              {recordsOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center py-8 px-4">
                <p className="text-sm text-slate-500 max-w-xs leading-relaxed">
                  Say hi or ask about how you&apos;re feeling. Relevant conditions and notes from your vault are matched automatically.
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
                    className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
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
                      ? ` · ${m.shared_record_ids.length} relevant notes`
                      : ""}
                  </span>
                </div>
              ))
            )}
            {sending && (
              <div className="text-xs text-slate-500 animate-pulse px-1">
                Writing a short reply...
              </div>
            )}
            {noticeMsg && (
              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  noticeMsg.kind === "limit"
                    ? "border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
                    : "border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
                }`}
              >
                {noticeMsg.text}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSend(e)}
            className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="min-h-[44px] min-w-[44px] px-3.5 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Relevant Health Notes Picker (Collapsible on mobile, 5 cols left on desktop) */}
        <section
          className={`w-full order-2 lg:order-1 lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5 ${
            recordsOpen ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {manualMode
                  ? `Manually selected (${manualRecords.length})`
                  : `Auto-matched notes (${previewRelevant.length})`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {manualMode
                  ? "Using only the entries you checked."
                  : "Automatically sends only relevant conditions and entries to save API usage."}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {manualMode && (
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(false);
                    setSelectedIds([]);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-teal-400"
                >
                  Auto
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewPayload((v) => !v)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {previewPayload ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                {previewPayload ? "Hide" : "Preview"}
              </button>
            </div>
          </div>

          {previewPayload && (
            <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-44 text-slate-700 dark:text-slate-300">
              {previewRelevant.length > 0
                ? JSON.stringify(
                    previewRelevant.map(({ category, date, title, summary }) => ({
                      category,
                      date,
                      title,
                      summary,
                    })),
                    null,
                    2
                  )
                : "// No personal notes needed for this message"}
            </pre>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 lg:max-h-96 overflow-y-auto">
            {shareableItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No records in vault yet.</p>
            ) : (
              shareableItems.map((item) => {
                const checked = manualMode
                  ? selectedIds.includes(item.id)
                  : previewRelevant.some((p) => p.id === item.id);
                return (
                  <label
                    key={item.id}
                    className="py-2.5 flex items-start gap-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(item.id)}
                      className="mt-1 w-4 h-4 accent-teal-600 rounded shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 break-words">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                        {item.category} · {item.date}
                        {item.summary ? ` · ${item.summary}` : ""}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
