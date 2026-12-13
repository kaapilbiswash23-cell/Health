import assert from "node:assert/strict";
import { createSampleDatabase } from "../src/core/database/sampleData";
import {
  buildShareableRecords,
  getLocalAssistantReply,
  selectRelevantRecords,
  trimHistoryForApi,
} from "../src/core/domain/assistantHelpers";
import { detectUrgentSymptomText } from "../src/core/domain/rules";

// 1. Local 0-token greetings & app how-to
assert.ok(getLocalAssistantReply("hi"));
assert.ok(getLocalAssistantReply("Good morning!"));
assert.ok(getLocalAssistantReply("thank you"));
assert.ok(getLocalAssistantReply("how do I log symptoms?"));
assert.ok(getLocalAssistantReply("how to export pdf report?"));
assert.ok(getLocalAssistantReply("where is my emergency card?"));

// Health questions must NOT be intercepted as greetings/how-to
assert.equal(getLocalAssistantReply("I have a headache"), null);
assert.equal(getLocalAssistantReply("stomach pain since morning"), null);
assert.equal(getLocalAssistantReply("which medicine should I take?"), null);
assert.equal(getLocalAssistantReply("chest pain"), null);

// 2. Offline emergency warning coverage
for (const redFlag of [
  "chest pain",
  "trouble breathing",
  "I feel like fainting",
  "heavy bleeding",
  "severe pain in abdomen",
  "thoughts of self-harm",
]) {
  assert.equal(
    detectUrgentSymptomText(redFlag),
    true,
    `Expected urgent warning for: ${redFlag}`
  );
}
assert.equal(detectUrgentSymptomText("mild headache"), false);

// 3. Relevant record filtering (conditions included, total <= 5)
const db = createSampleDatabase();
const allShareable = buildShareableRecords(db);
assert.ok(allShareable.some((r) => r.category === "Condition"));

const headacheContext = selectRelevantRecords("I have a headache", allShareable);
assert.ok(headacheContext.length > 0 && headacheContext.length <= 5);
assert.ok(
  headacheContext.some((r) => r.category === "Condition"),
  "Known conditions should be included"
);

// 4. History trimming to last 6 messages
const msgs = Array.from({ length: 10 }, (_, i) => ({
  role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
  text: `Message ${i + 1}`,
}));
const trimmed = trimHistoryForApi(msgs);
assert.equal(trimmed.length, 6);
assert.equal(trimmed[0].text, "Message 5");
assert.equal(trimmed[5].text, "Message 10");

console.log("All assistant helper & offline safety tests passed.");
