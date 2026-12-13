import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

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

const SYSTEM_INSTRUCTION = `You are the optional MediCare Personal Health Assistant. You provide calm, clear, plain-language health education, organize user-selected personal log entries, and help draft questions for a clinician.

Strict safety and clinical boundaries:
1. INFORMATIONAL ONLY: Never diagnose any disease or condition. Never prescribe treatments. Never recommend starting, stopping, skipping, or changing a medication or dose (including advising whether to take a missed dose late or double a dose—always direct the user to the medication label, pharmacist, or prescribing clinician).
2. NO INVENTED SCORES: Never assign health scores, grades, or diagnostic risk percentages.
3. CITATIONS REQUIRED: Whenever summarizing or referencing the user's shared records, explicitly cite the entry's date and title/ID in brackets, e.g. [2026-12-10 · Blood Pressure 124/78 mmHg]. Do not invent entries that were not provided.
4. HONEST GAPS: Acknowledge missing data neutrally without assuming normal or abnormal values.
5. URGENT SYMPTOMS: If the user mentions urgent red-flag symptoms (chest pain/pressure, severe shortness of breath, sudden weakness/numbness/slurred speech, severe bleeding, anaphylaxis/throat swelling, or thoughts of self-harm), immediately urge them to contact emergency medical services or go to the nearest emergency department.
6. Keep responses structured, concise, and easy to read.`;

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
        ? body.selectedRecords.slice(0, 30)
        : [];
      const selectedRecords: SharedRecordSnippet[] = rawRecords
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          id: String(item.id ?? "").slice(0, 64),
          category: String(item.category ?? "Entry").slice(0, 40),
          date: String(item.date ?? "").slice(0, 32),
          title: String(item.title ?? "").slice(0, 120),
          summary: String(item.summary ?? "").slice(0, 400),
        }));

      const rawHistory: unknown[] = Array.isArray(body.history)
        ? body.history.slice(-10)
        : [];
      const history: ChatTurn[] = rawHistory
        .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === "object"))
        .map((h): ChatTurn => ({
          role: h.role === "assistant" ? "assistant" : "user",
          text: String(h.text ?? "").slice(0, 2000),
        }))
        .filter((h) => h.text.length > 0);

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "The AI Assistant is not configured with a GEMINI_API_KEY in the server environment. You can continue using all offline features and template visit summaries.",
        });
        return;
      }

      const recordContext =
        selectedRecords.length > 0
          ? `User-selected anonymized health records (${selectedRecords.length} entries):\n` +
            selectedRecords
              .map(
                (r) =>
                  `- [${r.date || "Undated"} · ${r.category} · ${r.title}] (id: ${r.id}): ${r.summary}`
              )
              .join("\n")
          : "No personal health records were shared for this message.";

      const transcript =
        history.length > 0
          ? `Recent conversation:\n${history
              .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.text}`)
              .join("\n")}\n\n`
          : "";

      const prompt = `${recordContext}\n\n${transcript}User question:\n${message}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
        },
      });

      const replyText = response.text?.trim();
      if (!replyText) {
        res.status(502).json({
          error: "The AI model returned an empty response. Please try again.",
        });
        return;
      }

      res.json({
        reply: replyText,
        provider: "Google Gemini (gemini-4-hydrogen)",
        citedRecordIds: selectedRecords.map((r) => r.id),
      });
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status: unknown }).status)
          : 500;
      const safeStatus = status >= 400 && status < 600 ? status : 500;
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to process assistant request right now.";
      res.status(safeStatus).json({ error: msg });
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
