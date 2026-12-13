export type SymptomCategoryId =
  | "stomach"
  | "head"
  | "chest_breathing"
  | "general"
  | "skin"
  | "mind_sleep"
  | "other";

export interface SymptomOption {
  id: string;
  label: string;
  categoryId: SymptomCategoryId;
  categoryLabel: string;
  askBodyLocation: boolean;
  suggestedLocations: string[];
  isUrgentSymptom?: boolean;
}

export interface SymptomCategoryGroup {
  id: SymptomCategoryId;
  label: string;
  items: SymptomOption[];
}

export const SYMPTOM_CATEGORIES: SymptomCategoryGroup[] = [
  {
    id: "stomach",
    label: "Stomach",
    items: [
      {
        id: "stomach_pain",
        label: "Stomach pain",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: true,
        suggestedLocations: [
          "Upper abdomen",
          "Lower abdomen",
          "Left side",
          "Right side",
          "Around navel",
        ],
      },
      {
        id: "nausea",
        label: "Nausea",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "vomiting",
        label: "Vomiting",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "diarrhoea",
        label: "Diarrhoea",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "constipation",
        label: "Constipation",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: true,
        suggestedLocations: ["Lower abdomen", "Left side", "General abdomen"],
      },
      {
        id: "acidity",
        label: "Acidity",
        categoryId: "stomach",
        categoryLabel: "Stomach",
        askBodyLocation: true,
        suggestedLocations: ["Upper stomach", "Behind breastbone", "Throat"],
      },
    ],
  },
  {
    id: "head",
    label: "Head",
    items: [
      {
        id: "headache",
        label: "Headache",
        categoryId: "head",
        categoryLabel: "Head",
        askBodyLocation: true,
        suggestedLocations: [
          "Forehead",
          "Left temple",
          "Right temple",
          "Both temples",
          "Back of head",
          "Behind eyes",
          "All over head",
        ],
      },
      {
        id: "dizziness",
        label: "Dizziness",
        categoryId: "head",
        categoryLabel: "Head",
        askBodyLocation: false,
        suggestedLocations: [],
      },
    ],
  },
  {
    id: "chest_breathing",
    label: "Chest and breathing",
    items: [
      {
        id: "cough",
        label: "Cough",
        categoryId: "chest_breathing",
        categoryLabel: "Chest and breathing",
        askBodyLocation: true,
        suggestedLocations: ["Throat", "Upper chest", "Deep chest"],
      },
      {
        id: "sore_throat",
        label: "Sore throat",
        categoryId: "chest_breathing",
        categoryLabel: "Chest and breathing",
        askBodyLocation: true,
        suggestedLocations: ["Left side", "Right side", "Whole throat"],
      },
      {
        id: "chest_pain",
        label: "Chest pain",
        categoryId: "chest_breathing",
        categoryLabel: "Chest and breathing",
        askBodyLocation: true,
        suggestedLocations: [
          "Center chest",
          "Left chest",
          "Right chest",
          "Upper chest",
        ],
        isUrgentSymptom: true,
      },
      {
        id: "breathing_difficulty",
        label: "Breathing difficulty",
        categoryId: "chest_breathing",
        categoryLabel: "Chest and breathing",
        askBodyLocation: true,
        suggestedLocations: ["Chest", "Throat", "At rest", "On exertion"],
        isUrgentSymptom: true,
      },
    ],
  },
  {
    id: "general",
    label: "General",
    items: [
      {
        id: "fever",
        label: "Fever",
        categoryId: "general",
        categoryLabel: "General",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "tiredness",
        label: "Tiredness",
        categoryId: "general",
        categoryLabel: "General",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "body_pain",
        label: "Body pain",
        categoryId: "general",
        categoryLabel: "General",
        askBodyLocation: true,
        suggestedLocations: [
          "Shoulders",
          "Arms",
          "Legs",
          "Upper body",
          "All over",
        ],
      },
      {
        id: "joint_pain",
        label: "Joint pain",
        categoryId: "general",
        categoryLabel: "General",
        askBodyLocation: true,
        suggestedLocations: [
          "Knees",
          "Hips",
          "Shoulders",
          "Wrists / Hands",
          "Ankles / Feet",
        ],
      },
      {
        id: "back_pain",
        label: "Back pain",
        categoryId: "general",
        categoryLabel: "General",
        askBodyLocation: true,
        suggestedLocations: [
          "Upper back",
          "Middle back",
          "Lower back",
          "Left side",
          "Right side",
        ],
      },
    ],
  },
  {
    id: "skin",
    label: "Skin",
    items: [
      {
        id: "rash",
        label: "Rash",
        categoryId: "skin",
        categoryLabel: "Skin",
        askBodyLocation: true,
        suggestedLocations: ["Face", "Neck", "Arms", "Torso", "Legs", "Hands"],
      },
      {
        id: "itching",
        label: "Itching",
        categoryId: "skin",
        categoryLabel: "Skin",
        askBodyLocation: true,
        suggestedLocations: ["Scalp", "Arms", "Torso", "Legs", "Hands", "Widespread"],
      },
    ],
  },
  {
    id: "mind_sleep",
    label: "Mind and sleep",
    items: [
      {
        id: "stress",
        label: "Stress",
        categoryId: "mind_sleep",
        categoryLabel: "Mind and sleep",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "anxiety",
        label: "Anxiety",
        categoryId: "mind_sleep",
        categoryLabel: "Mind and sleep",
        askBodyLocation: false,
        suggestedLocations: [],
      },
      {
        id: "poor_sleep",
        label: "Poor sleep",
        categoryId: "mind_sleep",
        categoryLabel: "Mind and sleep",
        askBodyLocation: false,
        suggestedLocations: [],
      },
    ],
  },
];

export const ALL_PRESET_SYMPTOMS: SymptomOption[] = SYMPTOM_CATEGORIES.flatMap(
  (g) => g.items
);

export function findSymptomOption(name: string): SymptomOption | undefined {
  const norm = name.trim().toLowerCase();
  return ALL_PRESET_SYMPTOMS.find((item) => item.label.toLowerCase() === norm);
}

export function requiresEmergencyCarePrompt(
  items: { symptom: string; severity: number }[]
): { triggered: boolean; reasons: string[] } {
  const reasons: string[] = [];
  for (const item of items) {
    const lower = item.symptom.trim().toLowerCase();
    if (/chest\s*pain|chest\s*tightness|chest\s*pressure/.test(lower)) {
      if (!reasons.includes("chest pain")) reasons.push("chest pain");
    }
    if (
      /breathing\s*difficulty|shortness\s*of\s*breath|difficulty\s*breathing|can'?t\s*breathe/.test(
        lower
      )
    ) {
      if (!reasons.includes("breathing difficulty")) {
        reasons.push("breathing difficulty");
      }
    }
    if (item.severity >= 8) {
      if (!reasons.includes("severe pain or symptom intensity (8–10/10)")) {
        reasons.push("severe pain or symptom intensity (8–10/10)");
      }
    }
  }
  return { triggered: reasons.length > 0, reasons };
}
