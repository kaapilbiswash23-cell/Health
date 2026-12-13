import assert from "node:assert/strict";
import { createSampleDatabase } from "../src/core/database/sampleData";
import {
  buildOfflineVisitSummary,
  newUuid,
  nowIso,
  searchHealthDatabase,
} from "../src/core/domain/rules";
import {
  ALL_PRESET_SYMPTOMS,
  SYMPTOM_CATEGORIES,
  findSymptomOption,
  requiresEmergencyCarePrompt,
} from "../src/core/domain/symptomsCatalog";

// 1. Verify all 6 categories and 22 requested preset symptoms exist
const expectedByCategory: Record<string, string[]> = {
  Stomach: [
    "Stomach pain",
    "Nausea",
    "Vomiting",
    "Diarrhoea",
    "Constipation",
    "Acidity",
  ],
  Head: ["Headache", "Dizziness"],
  "Chest and breathing": [
    "Cough",
    "Sore throat",
    "Chest pain",
    "Breathing difficulty",
  ],
  General: ["Fever", "Tiredness", "Body pain", "Joint pain", "Back pain"],
  Skin: ["Rash", "Itching"],
  "Mind and sleep": ["Stress", "Anxiety", "Poor sleep"],
};

assert.equal(SYMPTOM_CATEGORIES.length, 6, "Expected 6 symptom category groups");
for (const [cat, labels] of Object.entries(expectedByCategory)) {
  const group = SYMPTOM_CATEGORIES.find((g) => g.label === cat);
  assert.ok(group, `Missing category ${cat}`);
  assert.deepEqual(
    group.items.map((i) => i.label),
    labels,
    `Mismatch in ${cat}`
  );
}
assert.equal(ALL_PRESET_SYMPTOMS.length, 22);

// 2. Verify body location metadata on relevant symptoms
assert.equal(findSymptomOption("Stomach pain")?.askBodyLocation, true);
assert.equal(findSymptomOption("Headache")?.askBodyLocation, true);
assert.equal(findSymptomOption("Joint pain")?.askBodyLocation, true);
assert.equal(findSymptomOption("Rash")?.askBodyLocation, true);
assert.equal(findSymptomOption("Nausea")?.askBodyLocation, false);

// 3. Verify immediate emergency prompt detection
assert.equal(
  requiresEmergencyCarePrompt([{ symptom: "Chest pain", severity: 2 }]).triggered,
  true,
  "Chest pain must trigger emergency care even at low severity"
);
assert.equal(
  requiresEmergencyCarePrompt([{ symptom: "Breathing difficulty", severity: 3 }])
    .triggered,
  true,
  "Breathing difficulty must trigger emergency care"
);
assert.equal(
  requiresEmergencyCarePrompt([{ symptom: "Stomach pain", severity: 9 }]).triggered,
  true,
  "Severe pain (>=8/10) must trigger emergency care"
);
assert.equal(
  requiresEmergencyCarePrompt([
    { symptom: "Headache", severity: 4 },
    { symptom: "Nausea", severity: 3 },
  ]).triggered,
  false,
  "Mild/moderate non-urgent symptoms should not trigger emergency prompt"
);

// 4. Verify multi-symptom persistence, search, soft-delete, and doctor visit summary
const db = createSampleDatabase("Test User");
const ts = nowIso();
const multiId1 = newUuid();
const multiId2 = newUuid();

db.symptom_entries.push(
  {
    id: multiId1,
    profile_id: db.profile.id,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
    time_zone: "UTC",
    symptom: "Acidity",
    category: "Stomach",
    body_location: "Behind breastbone",
    severity: 5,
    started_at: ts,
    ended_at: null,
    triggers: "Late spicy dinner",
    notes: "Started after lying down",
  },
  {
    id: multiId2,
    profile_id: db.profile.id,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
    time_zone: "UTC",
    symptom: "Custom eye strain",
    category: "Other",
    body_location: "Right eye",
    severity: 3,
    started_at: ts,
    ended_at: null,
    triggers: "Bright monitor",
    notes: "Rested eyes",
  }
);

const searchHits = searchHealthDatabase(db, "Behind breastbone", "Symptom");
assert.equal(searchHits.length, 1);
assert.ok(searchHits[0].title.includes("Acidity"));

const visitSummary = buildOfflineVisitSummary(db);
assert.ok(visitSummary.includes("Acidity (Severity 5/10)"));
assert.ok(visitSummary.includes("Location: Behind breastbone"));
assert.ok(visitSummary.includes("Triggers: Late spicy dinner"));

// Soft delete excludes from search and visit summary
db.symptom_entries.find((s) => s.id === multiId1)!.deleted_at = nowIso();
assert.equal(searchHealthDatabase(db, "Behind breastbone", "Symptom").length, 0);
assert.equal(buildOfflineVisitSummary(db).includes("Behind breastbone"), false);

console.log("ALL_SYMPTOM_TESTS_PASSED", {
  categories: SYMPTOM_CATEGORIES.length,
  presetSymptoms: ALL_PRESET_SYMPTOMS.length,
  emergencyTests: 4,
  summaryAndSearchVerified: true,
});
