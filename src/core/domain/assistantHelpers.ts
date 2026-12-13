import { AiMessage, HealthDatabase } from "./types";
import { detectUrgentSymptomText, formatVitalValue } from "./rules";

export interface ShareableItem {
  id: string;
  category: "Condition" | "Allergy" | "Medication" | "Vital" | "Symptom" | "Lab";
  date: string;
  title: string;
  summary: string;
  keywords: string;
}

const MAX_AUTO_RECORDS = 5;
export const MAX_CHAT_HISTORY = 6;

export function buildShareableRecords(db: HealthDatabase): ShareableItem[] {
  const items: ShareableItem[] = [];

  for (const c of db.conditions) {
    if (c.deleted_at || c.status === "resolved") continue;
    items.push({
      id: c.id,
      category: "Condition",
      date: c.since || c.created_at.slice(0, 10),
      title: c.name,
      summary: `${c.status}${c.notes ? `; ${c.notes}` : ""}`,
      keywords: `${c.name} ${c.notes} condition chronic`.toLowerCase(),
    });
  }

  for (const a of db.allergies) {
    if (a.deleted_at) continue;
    items.push({
      id: a.id,
      category: "Allergy",
      date: a.created_at.slice(0, 10),
      title: `${a.substance} allergy`,
      summary: `${a.severity}; ${a.reaction}`,
      keywords: `${a.substance} ${a.reaction} allergy rash itching medicine`.toLowerCase(),
    });
  }

  for (const m of db.medications) {
    if (m.deleted_at) continue;
    items.push({
      id: m.id,
      category: "Medication",
      date: m.start_date,
      title: `${m.name} ${m.strength}`.trim(),
      summary: `${m.form}${m.instructions ? `; ${m.instructions}` : ""}`,
      keywords: `${m.name} ${m.strength} ${m.instructions} medicine medication pill tablet dose`.toLowerCase(),
    });
  }

  // Latest reading per vital type (keeps context concise and non-repetitive)
  const latestByVitalType = new Map<string, (typeof db.vital_readings)[number]>();
  for (const v of db.vital_readings
    .filter((x) => !x.deleted_at)
    .sort((a, b) => (b.measured_at > a.measured_at ? 1 : -1))) {
    if (!latestByVitalType.has(v.type)) {
      latestByVitalType.set(v.type, v);
    }
  }
  for (const v of latestByVitalType.values()) {
    const fmt = formatVitalValue(v, db.settings.unit_prefs);
    const label = v.type.replace("_", " ");
    items.push({
      id: v.id,
      category: "Vital",
      date: v.measured_at.slice(0, 10),
      title: `${label} ${fmt.display} ${fmt.unit}`,
      summary: v.context || "Home reading",
      keywords: `${label} ${v.context} vital reading`.toLowerCase(),
    });
  }

  for (const s of db.symptom_entries
    .filter((x) => !x.deleted_at)
    .sort((a, b) => (b.started_at > a.started_at ? 1 : -1))
    .slice(0, 6)) {
    items.push({
      id: s.id,
      category: "Symptom",
      date: s.started_at.slice(0, 10),
      title: `${s.symptom} (${s.severity}/10)`,
      summary: [s.category, s.body_location, s.triggers, s.notes]
        .filter(Boolean)
        .join("; "),
      keywords: `${s.symptom} ${s.category ?? ""} ${s.body_location ?? ""} ${s.triggers} ${s.notes} symptom`.toLowerCase(),
    });
  }

  for (const l of db.lab_results
    .filter((x) => !x.deleted_at)
    .sort((a, b) => (b.measured_date > a.measured_date ? 1 : -1))
    .slice(0, 5)) {
    items.push({
      id: l.id,
      category: "Lab",
      date: l.measured_date,
      title: `${l.test}: ${l.value} ${l.unit}`,
      summary: `Ref ${l.reference_range || "not specified"}`,
      keywords: `${l.test} lab result test blood`.toLowerCase(),
    });
  }

  return items;
}

const TOPIC_KEYWORDS: Record<string, string[]> = {
  headache: ["blood pressure", "sleep", "headache", "hydration", "migraine", "hypertension"],
  dizziness: ["blood pressure", "blood glucose", "heart rate", "sleep", "dizziness"],
  stomach: ["stomach", "nausea", "vomit", "diarrhoea", "acidity", "metformin", "medication"],
  chest: ["blood pressure", "heart rate", "hypertension", "chest", "breathing", "cough"],
  breath: ["asthma", "allergy", "rhinitis", "spo2", "cough", "breathing"],
  sleep: ["sleep", "fatigue", "tired", "anxiety", "stress", "magnesium", "headache"],
  medicine: ["medication", "allergy", "condition", "hypertension"],
  fever: ["temperature", "fever", "cough", "sore throat"],
  sugar: ["glucose", "hba1c", "diabetes", "metformin"],
  pressure: ["blood pressure", "hypertension", "lisinopril", "heart rate"],
  lab: ["lab", "cholesterol", "glucose", "vitamin", "hba1c"],
};

export function selectRelevantRecords(
  query: string,
  allItems: ShareableItem[],
  maxItems = MAX_AUTO_RECORDS
): ShareableItem[] {
  if (allItems.length === 0) return [];
  const q = query.trim().toLowerCase();
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);

  const expandedTerms = new Set<string>(tokens);
  for (const [trigger, related] of Object.entries(TOPIC_KEYWORDS)) {
    if (q.includes(trigger)) {
      for (const term of related) expandedTerms.add(term);
    }
  }

  const scored = allItems.map((item) => {
    let score = 0;

    // Known conditions should always be taken into account
    if (item.category === "Condition") score += 6;

    // Direct text or expanded clinical-domain relevance
    for (const term of expandedTerms) {
      if (item.keywords.includes(term) || item.title.toLowerCase().includes(term)) {
        score += 5;
      }
    }

    // Include allergies if asking about meds, skin/rash, breathing, or stomach
    if (
      item.category === "Allergy" &&
      /(med|pill|drug|rash|itch|cough|breath|stomach|take)/i.test(q)
    ) {
      score += 4;
    }

    // Include medications when user asks about meds or symptoms that can interact
    if (
      item.category === "Medication" &&
      /(med|medicine|pill|tablet|dose|take|stomach|headache|dizzy|chest|pressure)/i.test(q)
    ) {
      score += 4;
    }

    return { item, score };
  });

  const relevant = scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map((entry) => entry.item);

  return relevant;
}

export function trimHistoryForApi(
  messages: Pick<AiMessage, "role" | "text">[]
): { role: "user" | "assistant"; text: string }[] {
  return messages.slice(-MAX_CHAT_HISTORY).map((m) => ({
    role: m.role,
    text: m.text,
  }));
}

export function getLocalAssistantReply(rawInput: string): string | null {
  const input = rawInput.trim();
  if (!input) return null;

  // Never intercept emergency symptoms with a casual greeting/how-to reply
  if (detectUrgentSymptomText(input)) {
    return null;
  }

  const lower = input.toLowerCase().replace(/[!?.]+$/g, "").trim();

  // 1. Pure greetings & polite closings (0 API tokens)
  const greetingRx =
    /^(hi|hello|hey|heya|hola|namaste|good morning|good afternoon|good evening|morning|evening|howdy|yo|how are you|how r u|thanks|thank you|thx|ok thanks|okay thanks|bye|goodbye|see you)(\s+(medicare|there|friend|assistant))?$/i;
  if (greetingRx.test(lower)) {
    if (/^(thanks|thank you|thx|ok thanks|okay thanks)/i.test(lower)) {
      return "You're very welcome! Let me know anytime if you have another health question or want help preparing for a doctor visit.";
    }
    if (/^(bye|goodbye|see you)/i.test(lower)) {
      return "Take care of yourself! I'm right here whenever you want to check in or ask a question.";
    }
    return "Hi there! I'm your MediCare health companion—glad you stopped by. How are you feeling today, or what would you like to check on?";
  }

  // 2. App how-to & MediCare feature questions (0 API tokens)
  const asksHowTo =
    /^(how (do|can|to)|where (do|can|is)|can i|what does|help with|use medicare)/i.test(
      lower
    ) || /\b(medicare|app|pdf|backup|restore|pin|passcode|emergency card|offline|vault|dark mode|reminder)\b/i.test(lower);

  const mentionsHealthQuery =
    /\b(pain|ache|fever|cough|nausea|dizzy|sleep problem|poor sleep|rash|itch|sick|symptom|blood pressure|sugar|glucose|headache|stomach|chest|breath|feel)\b/i.test(
      lower
    ) && !/^(how (do|can|to)|where (do|can))\s+(i\s+)?(log|add|track|record|delete|edit|export)/i.test(lower);

  if (asksHowTo && !mentionsHealthQuery) {
    if (/(symptom|headache|stomach|pain|cough)/i.test(lower) && /(log|add|track|record)/i.test(lower)) {
      return "Open the Track tab at the bottom and tap Symptoms. You can pick from body categories or type your own, set severity from 0 to 10, and save it straight to your history and charts.";
    }
    if (/(medicine|medication|pill|dose|schedule|reminder)/i.test(lower)) {
      return "Go to Track → Medicines to add a medication and set your daily schedule. On the Today tab, you can mark doses as taken, snoozed, or skipped in one tap.";
    }
    if (/(pdf|export|doctor|visit|summary|report)/i.test(lower)) {
      return "Open Records → Export PDF to choose your date range and sections, then tap Download PDF Report. You can also view an offline Visit Sheet anytime under the Care tab.";
    }
    if (/(backup|restore|pin|lock|security|privacy|encrypt|vault)/i.test(lower)) {
      return "Tap the profile icon at the top right to open Settings. Under Theme, Units & Lock you can set a PIN passcode, and under Backup & Erase you can export or restore a passphrase-encrypted backup file.";
    }
    if (/(emergency card|blood group|allergy|contact)/i.test(lower)) {
      return "Tap the red Emergency button at the top right to view your Emergency Medical Card or call contacts. You can update your blood group, allergies, and contacts inside Profile & Vault Settings.";
    }
    if (/(water|sleep|vital|bp|blood pressure|weight|fitness|activity)/i.test(lower)) {
      return "Tap Quick Log on the Today tab for fast entry of vitals, water, symptoms, or sleep. For full history tables and multi-day trend charts, open the Track tab.";
    }
    if (/(offline|internet|work without|how does medicare)/i.test(lower)) {
      return "Everything in MediCare—tracking medicines, symptoms, vitals, PDF reports, and encrypted backups—works completely offline on your phone. Only this optional AI chat needs an internet connection.";
    }
  }

  return null;
}
