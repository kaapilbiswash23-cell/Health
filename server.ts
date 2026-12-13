import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

interface SharedRecordSnippet {
  id: string;
  category: string;
  date: string;
  title: string;
  summary: string;
}

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

const SYSTEM_INSTRUCTION =
  "You are MediCare's friendly health companion. Talk like a kind, calm person in simple words. Reply in the user's language, in 2–4 short sentences (under 60 words). No long lists or repeated disclaimers. Ask at most one question at a time. You may give general health tips about rest, fluids, food, sleep and exercise, taking the user's known conditions into account. Never diagnose, and never suggest, start, stop or change any medicine. For symptoms that persist or worsen, gently advise seeing a doctor. For chest pain, breathing trouble, fainting, heavy bleeding, severe pain or thoughts of self-harm, tell the user to get emergency help immediately. Give more detail only if the user asks, or if safety needs it.";

const MAX_OUTPUT_TOKENS = 250;
const MAX_HISTORY_MESSAGES = 6;
const MAX_RELEVANT_RECORDS = 8;

function ensureCompleteSentences(text: string, finishReason?: string): string {
  const cleaned = text.trim();
  if (!cleaned) return "";

  const endsCleanly = /[.!?。！？।]["'”’)\]]?$/.test(cleaned);
  if (finishReason !== "MAX_TOKENS" && endsCleanly) {
    return cleaned;
  }

  // Trim back to the last complete sentence boundary if truncated mid-sentence
  const boundaryMatch = cleaned.match(/^([\s\S]*[.!?。！？।]["'”’)\]]?)(?:\s|$)/);
  if (boundaryMatch && boundaryMatch[1]) {
    // Find the *last* sentence terminator in the string
    let lastEnd = -1;
    const rx = /[.!?。！？।]["'”’)\]]?(?=\s|$)/g;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(cleaned)) !== null) {
      lastEnd = m.index + m[0].length;
    }
    if (lastEnd > 0) {
      return cleaned.slice(0, lastEnd).trim();
    }
  }

  // If still no punctuation (very rare single fragment), close cleanly rather than leaving dangling text
  return endsCleanly ? cleaned : `${cleaned.replace(/[,;:\-\s]+$/, "")}.`;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function generateWithTransientRetry(
  ai: GoogleGenAI,
  prompt: string,
  maxAttempts = 2
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
    } catch (err) {
      lastErr = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status: unknown }).status)
          : 500;
      if (status === 503 && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  // Health check (zero user data logged)
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  // Stateless AI Assistant proxy — stores and logs zero health content
  app.post("/api/assistant", async (req, res) => {
    try {
      const body = req.body ?? {};
      if (body.consentGranted !== true) {
        res.status(403).json({
          error: "Explicit AI Assistant consent is required before sending any request.",
        });
        return;
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message || message.length > 4000) {
        res.status(400).json({
          error: "Message must be a non-empty string up to 4000 characters.",
        });
        return;
      }

      const rawRecords: unknown[] = Array.isArray(body.selectedRecords)
        ? body.selectedRecords.slice(0, MAX_RELEVANT_RECORDS)
        : [];
      const selectedRecords: SharedRecordSnippet[] = rawRecords
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          id: String(item.id ?? "").slice(0, 64),
          category: String(item.category ?? "Entry").slice(0, 32),
          date: String(item.date ?? "").slice(0, 24),
          title: String(item.title ?? "").slice(0, 100),
          summary: String(item.summary ?? "").slice(0, 180),
        }));

      const rawHistory: unknown[] = Array.isArray(body.history)
        ? body.history.slice(-MAX_HISTORY_MESSAGES)
        : [];
      const history: ChatTurn[] = rawHistory
        .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === "object"))
        .map((h): ChatTurn => ({
          role: h.role === "assistant" ? "assistant" : "user",
          text: String(h.text ?? "").slice(0, 800),
        }))
        .filter((h) => h.text.length > 0);

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: "NOT_CONFIGURED",
          error:
            "The AI companion isn't set up right now. All offline tracking, emergency warnings, and visit summaries still work normally.",
        });
        return;
      }

      const recordContext =
        selectedRecords.length > 0
          ? "Relevant health notes:\n" +
            selectedRecords
              .map(
                (r) =>
                  `- ${r.category}${r.date ? ` (${r.date})` : ""}: ${r.title}${r.summary ? ` — ${r.summary}` : ""}`
              )
              .join("\n")
          : "No personal health notes shared for this message.";

      const transcript =
        history.length > 0
          ? `Last messages:\n${history
              .map((h) => `${h.role === "user" ? "User" : "Companion"}: ${h.text}`)
              .join("\n")}\n\n`
          : "";

      const prompt = `${recordContext}\n\n${transcript}User: ${message}`;

      const response = await generateWithTransientRetry(ai, prompt);
      const finishReason = response.candidates?.[0]?.finishReason;
      const rawReply = response.text?.trim() ?? "";
      const replyText = ensureCompleteSentences(rawReply, finishReason);

      if (!replyText) {
        res.status(502).json({
          code: "EMPTY_RESPONSE",
          error: "I couldn't form a reply just now. Please try again in a moment.",
        });
        return;
      }

      res.json({
        reply: replyText,
        provider: "Google Gemini (gemini-3.5-flash-lite)",
        citedRecordIds: selectedRecords.map((r) => r.id),
        finishReason: finishReason ?? "STOP",
        usage: response.usageMetadata ?? null,
      });
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status: unknown }).status)
          : 500;
      const safeStatus = status >= 400 && status < 600 ? status : 500;
      const rawMsg = err instanceof Error ? err.message : "";
      const isQuotaOrRate =
        safeStatus === 429 ||
        /quota|rate|resource_exhausted|limit/i.test(rawMsg);

      if (isQuotaOrRate) {
        res.status(429).json({
          code: "RATE_LIMIT",
          error:
            "Daily AI limit reached for now. Please wait a little bit and try again—all offline tracking, reminders, and emergency warnings still work.",
        });
        return;
      }

      if (safeStatus === 503) {
        res.status(503).json({
          code: "UNAVAILABLE",
          error:
            "The AI companion is busy right now. Please try again in a moment—all offline tracking and emergency warnings still work.",
        });
        return;
      }

      res.status(safeStatus).json({
        code: "SERVER_ERROR",
        error: "Unable to reach the AI companion right now. All offline tools remain ready.",
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MediCare server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
