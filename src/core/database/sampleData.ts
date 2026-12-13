import { HealthDatabase } from "../domain/types";
import { localTimeZone, newUuid } from "../domain/rules";

export function createEmptyDatabase(profileName = ""): HealthDatabase {
  const tz = localTimeZone();
  const now = new Date().toISOString();
  const profileId = newUuid();

  return {
    schema_version: 1,
    onboarding_completed: false,
    profile: {
      id: profileId,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      time_zone: tz,
      name: profileName,
      birth_date: "",
      sex: "prefer_not_to_say",
      height_cm: null,
      blood_group: "",
      organ_donor: false,
    },
    emergency_contacts: [],
    conditions: [],
    allergies: [],
    medications: [],
    med_schedules: [],
    dose_logs: [],
    symptom_entries: [],
    vital_readings: [],
    vital_targets: [],
    sleep_logs: [],
    water_logs: [],
    activity_logs: [],
    medical_records: [],
    attachments: [],
    lab_results: [],
    doctors: [],
    appointments: [],
    visit_questions: [],
    ai_threads: [],
    ai_messages: [],
    settings: {
      theme: "system",
      water_goal_ml: 2250,
      sleep_goal_min: 480,
      steps_goal: 8000,
      lock_enabled: false,
      lock_timeout_min: 5,
      show_med_names_in_notifications: false,
      ai_consent_granted: false,
      ai_consent_timestamp: null,
      emergency_card: {
        allow_without_lock: true,
        show_blood_group: true,
        show_organ_donor: true,
        show_allergies: true,
        show_conditions: true,
        show_medications: true,
        show_contacts: true,
      },
      unit_prefs: {
        weight: "kg",
        temperature: "C",
        glucose: "mg/dL",
      },
    },
  };
}

export function createSampleDatabase(profileName = "Maya Lin"): HealthDatabase {
  const db = createEmptyDatabase(profileName);
  const pid = db.profile.id;
  const tz = localTimeZone();
  const now = new Date();
  const daysAgoIso = (days: number, hour = 9, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  const daysAgoDate = (days: number) => daysAgoIso(days).slice(0, 10);

  db.onboarding_completed = true;
  db.profile.birth_date = "1989-04-18";
  db.profile.sex = "female";
  db.profile.height_cm = 166;
  db.profile.blood_group = "O+";
  db.profile.organ_donor = true;

  const doc1Id = newUuid();
  const doc2Id = newUuid();
  db.doctors = [
    {
      id: doc1Id,
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      name: "Dr. Elena Alvarez, MD",
      specialty: "Primary Care",
      clinic: "Harborview Family Medicine",
      phone: "(555) 234-8810",
      address: "420 Cedar Ave, Suite 300",
    },
    {
      id: doc2Id,
      profile_id: pid,
      created_at: daysAgoIso(45),
      updated_at: daysAgoIso(45),
      deleted_at: null,
      time_zone: tz,
      name: "Dr. Kenneth Park, MD",
      specialty: "Cardiology",
      clinic: "Metro Heart & Vascular",
      phone: "(555) 901-4422",
      address: "110 Pine St, Floor 5",
    },
  ];

  db.emergency_contacts = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      name: "David Lin",
      relation: "Partner",
      phone: "(555) 782-1194",
      priority: 1,
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      name: "Grace Chen",
      relation: "Sister",
      phone: "(555) 441-6020",
      priority: 2,
    },
  ];

  db.conditions = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(90),
      updated_at: daysAgoIso(30),
      deleted_at: null,
      time_zone: tz,
      name: "Mild Essential Hypertension",
      status: "managed",
      since: "2024",
      notes: "Tracking morning and evening home readings.",
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(90),
      updated_at: daysAgoIso(90),
      deleted_at: null,
      time_zone: tz,
      name: "Seasonal Allergic Rhinitis",
      status: "active",
      since: "2019",
      notes: "Spring pollen sensitivity.",
    },
  ];

  db.allergies = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(90),
      updated_at: daysAgoIso(90),
      deleted_at: null,
      time_zone: tz,
      substance: "Penicillin",
      reaction: "Generalized hives & itching",
      severity: "severe",
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(90),
      updated_at: daysAgoIso(90),
      deleted_at: null,
      time_zone: tz,
      substance: "Tree Pollen",
      reaction: "Nasal congestion",
      severity: "mild",
    },
  ];

  const med1Id = newUuid();
  const med2Id = newUuid();
  const med3Id = newUuid();
  db.medications = [
    {
      id: med1Id,
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(10),
      deleted_at: null,
      time_zone: tz,
      name: "Lisinopril",
      form: "tablet",
      strength: "10 mg",
      instructions: "Take 1 tablet by mouth every morning with water.",
      prescriber_id: doc1Id,
      start_date: daysAgoDate(60),
      end_date: null,
      stock: 24,
    },
    {
      id: med2Id,
      profile_id: pid,
      created_at: daysAgoIso(45),
      updated_at: daysAgoIso(10),
      deleted_at: null,
      time_zone: tz,
      name: "Vitamin D3",
      form: "capsule",
      strength: "2000 IU",
      instructions: "Take with a meal once daily.",
      prescriber_id: doc1Id,
      start_date: daysAgoDate(45),
      end_date: null,
      stock: 42,
    },
    {
      id: med3Id,
      profile_id: pid,
      created_at: daysAgoIso(30),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      name: "Magnesium Glycinate",
      form: "tablet",
      strength: "200 mg",
      instructions: "Evening supplement with water.",
      prescriber_id: null,
      start_date: daysAgoDate(30),
      end_date: null,
      stock: 18,
    },
  ];

  const sched1Id = newUuid();
  const sched2Id = newUuid();
  const sched3Id = newUuid();
  db.med_schedules = [
    {
      id: sched1Id,
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      medication_id: med1Id,
      rule: "daily",
      times: ["08:00"],
      dose_amount: "1 tablet",
      time_zone_policy: "keep_local_clock",
    },
    {
      id: sched2Id,
      profile_id: pid,
      created_at: daysAgoIso(45),
      updated_at: daysAgoIso(45),
      deleted_at: null,
      time_zone: tz,
      medication_id: med2Id,
      rule: "daily",
      times: ["13:00"],
      dose_amount: "1 capsule",
      time_zone_policy: "keep_local_clock",
    },
    {
      id: sched3Id,
      profile_id: pid,
      created_at: daysAgoIso(30),
      updated_at: daysAgoIso(30),
      deleted_at: null,
      time_zone: tz,
      medication_id: med3Id,
      rule: "daily",
      times: ["21:00"],
      dose_amount: "1 tablet",
      time_zone_policy: "keep_local_clock",
    },
  ];

  // Historical dose logs (leaving today's doses open to act on, and leaving a couple honest skipped days)
  for (let d = 1; d <= 14; d++) {
    const due1 = new Date(now);
    due1.setDate(due1.getDate() - d);
    due1.setHours(8, 0, 0, 0);
    db.dose_logs.push({
      id: newUuid(),
      profile_id: pid,
      created_at: due1.toISOString(),
      updated_at: due1.toISOString(),
      deleted_at: null,
      time_zone: tz,
      schedule_id: sched1Id,
      medication_id: med1Id,
      due_at: due1.toISOString(),
      status: d === 5 ? "skipped" : "taken",
      acted_at: new Date(due1.getTime() + 12 * 60000).toISOString(),
      note: d === 5 ? "Fasting blood draw" : "",
    });

    const due2 = new Date(now);
    due2.setDate(due2.getDate() - d);
    due2.setHours(13, 0, 0, 0);
    db.dose_logs.push({
      id: newUuid(),
      profile_id: pid,
      created_at: due2.toISOString(),
      updated_at: due2.toISOString(),
      deleted_at: null,
      time_zone: tz,
      schedule_id: sched2Id,
      medication_id: med2Id,
      due_at: due2.toISOString(),
      status: d === 9 ? "missed" : "taken",
      acted_at: d === 9 ? null : new Date(due2.getTime() + 20 * 60000).toISOString(),
      note: "",
    });
  }

  db.vital_targets = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      type: "blood_pressure",
      low: 95,
      high: 130,
      unit: "mmHg (systolic)",
      set_by: "Dr. Elena Alvarez (Clinic Goal)",
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(60),
      updated_at: daysAgoIso(60),
      deleted_at: null,
      time_zone: tz,
      type: "heart_rate",
      low: 55,
      high: 95,
      unit: "bpm",
      set_by: "Dr. Kenneth Park",
    },
  ];

  // Vitals with intentional missing days (honest gaps)
  const bpOffsets = [
    { d: 1, s: 121, dia: 78, hr: 68 },
    { d: 2, s: 124, dia: 80, hr: 71 },
    { d: 4, s: 118, dia: 76, hr: 66 },
    { d: 6, s: 127, dia: 82, hr: 74 },
    { d: 7, s: 122, dia: 79, hr: 69 },
    { d: 9, s: 129, dia: 83, hr: 75 },
    { d: 11, s: 120, dia: 77, hr: 67 },
    { d: 14, s: 125, dia: 81, hr: 70 },
    { d: 21, s: 131, dia: 84, hr: 73 },
    { d: 28, s: 126, dia: 80, hr: 72 },
  ];

  for (const item of bpOffsets) {
    db.vital_readings.push({
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(item.d, 8, 25),
      updated_at: daysAgoIso(item.d, 8, 25),
      deleted_at: null,
      time_zone: tz,
      type: "blood_pressure",
      value_1: item.s,
      value_2: item.dia,
      unit: "mmHg",
      measured_at: daysAgoIso(item.d, 8, 25),
      context: "Seated morning rest",
      source: "cuff",
    });
    db.vital_readings.push({
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(item.d, 8, 26),
      updated_at: daysAgoIso(item.d, 8, 26),
      deleted_at: null,
      time_zone: tz,
      type: "heart_rate",
      value_1: item.hr,
      value_2: null,
      unit: "bpm",
      measured_at: daysAgoIso(item.d, 8, 26),
      context: "Resting",
      source: "cuff",
    });
  }

  db.vital_readings.push(
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(2, 7, 45),
      updated_at: daysAgoIso(2, 7, 45),
      deleted_at: null,
      time_zone: tz,
      type: "weight",
      value_1: 62.4,
      value_2: null,
      unit: "kg",
      measured_at: daysAgoIso(2, 7, 45),
      context: "Morning",
      source: "scale",
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(10, 7, 50),
      updated_at: daysAgoIso(10, 7, 50),
      deleted_at: null,
      time_zone: tz,
      type: "weight",
      value_1: 62.9,
      value_2: null,
      unit: "kg",
      measured_at: daysAgoIso(10, 7, 50),
      context: "Morning",
      source: "scale",
    }
  );

  db.symptom_entries = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(2, 16, 0),
      updated_at: daysAgoIso(2, 16, 0),
      deleted_at: null,
      time_zone: tz,
      symptom: "Mild tension headache",
      severity: 3,
      started_at: daysAgoIso(2, 14, 30),
      ended_at: daysAgoIso(2, 18, 0),
      triggers: "Long screen session, low afternoon water",
      notes: "Resolved after hydration and 20 min walk.",
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(8, 10, 15),
      updated_at: daysAgoIso(8, 10, 15),
      deleted_at: null,
      time_zone: tz,
      symptom: "Morning nasal congestion",
      severity: 2,
      started_at: daysAgoIso(8, 7, 15),
      ended_at: daysAgoIso(8, 11, 30),
      triggers: "Dry indoor air",
      notes: "Saline rinse helped.",
    },
  ];

  // Sleep logs crossing midnight properly
  const sleepEntries = [
    { d: 0, startH: 23, startM: 15, endH: 7, endM: 10, q: 4 as const },
    { d: 1, startH: 23, startM: 40, endH: 6, endM: 55, q: 3 as const },
    { d: 2, startH: 22, startM: 50, endH: 7, endM: 5, q: 5 as const },
    { d: 4, startH: 0, startM: 20, endH: 7, endM: 0, q: 3 as const },
    { d: 5, startH: 23, startM: 10, endH: 6, endM: 45, q: 4 as const },
  ];
  for (const s of sleepEntries) {
    const endDt = new Date(now);
    endDt.setDate(endDt.getDate() - s.d);
    endDt.setHours(s.endH, s.endM, 0, 0);

    const startDt = new Date(endDt);
    if (s.startH >= 18) {
      startDt.setDate(startDt.getDate() - 1);
    }
    startDt.setHours(s.startH, s.startM, 0, 0);

    db.sleep_logs.push({
      id: newUuid(),
      profile_id: pid,
      created_at: endDt.toISOString(),
      updated_at: endDt.toISOString(),
      deleted_at: null,
      time_zone: tz,
      start: startDt.toISOString(),
      end: endDt.toISOString(),
      quality: s.q,
      notes: s.q >= 4 ? "Restorative sleep" : "Woke once briefly",
    });
  }

  // Water logs (today + recent days)
  db.water_logs = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(0, 8, 15),
      updated_at: daysAgoIso(0, 8, 15),
      deleted_at: null,
      time_zone: tz,
      amount_ml: 350,
      logged_at: daysAgoIso(0, 8, 15),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(0, 11, 20),
      updated_at: daysAgoIso(0, 11, 20),
      deleted_at: null,
      time_zone: tz,
      amount_ml: 500,
      logged_at: daysAgoIso(0, 11, 20),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(1, 14, 0),
      updated_at: daysAgoIso(1, 14, 0),
      deleted_at: null,
      time_zone: tz,
      amount_ml: 1850,
      logged_at: daysAgoIso(1, 14, 0),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(2, 16, 0),
      updated_at: daysAgoIso(2, 16, 0),
      deleted_at: null,
      time_zone: tz,
      amount_ml: 2100,
      logged_at: daysAgoIso(2, 16, 0),
    },
  ];

  db.activity_logs = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(1, 17, 30),
      updated_at: daysAgoIso(1, 17, 30),
      deleted_at: null,
      time_zone: tz,
      kind: "walk",
      duration_min: 38,
      steps: 4650,
      distance_km: 3.1,
      effort: "moderate",
      logged_at: daysAgoIso(1, 17, 30),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(3, 18, 0),
      updated_at: daysAgoIso(3, 18, 0),
      deleted_at: null,
      time_zone: tz,
      kind: "cycle",
      duration_min: 45,
      steps: null,
      distance_km: 14.2,
      effort: "vigorous",
      logged_at: daysAgoIso(3, 18, 0),
    },
  ];

  const rec1Id = newUuid();
  const rec2Id = newUuid();
  db.medical_records = [
    {
      id: rec1Id,
      profile_id: pid,
      created_at: daysAgoIso(5),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      type: "lab_report",
      title: "Comprehensive Metabolic & Lipid Panel",
      date: daysAgoDate(5),
      doctor_id: doc1Id,
      notes: "Fasting morning lab draw at Harborview Clinical Lab.",
    },
    {
      id: rec2Id,
      profile_id: pid,
      created_at: daysAgoIso(40),
      updated_at: daysAgoIso(40),
      deleted_at: null,
      time_zone: tz,
      type: "note",
      title: "Cardiology Baseline Consultation Summary",
      date: daysAgoDate(40),
      doctor_id: doc2Id,
      notes: "ECG normal sinus rhythm; continue home BP log and bring 30-day trend to next follow-up.",
    },
  ];

  db.lab_results = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(5),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      record_id: rec1Id,
      test: "Total Cholesterol",
      value: "184",
      unit: "mg/dL",
      reference_range: "< 200 mg/dL",
      measured_date: daysAgoDate(5),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(5),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      record_id: rec1Id,
      test: "LDL Cholesterol",
      value: "106",
      unit: "mg/dL",
      reference_range: "< 100 mg/dL",
      measured_date: daysAgoDate(5),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(5),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      record_id: rec1Id,
      test: "Fasting Glucose",
      value: "91",
      unit: "mg/dL",
      reference_range: "70 - 99 mg/dL",
      measured_date: daysAgoDate(5),
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(5),
      updated_at: daysAgoIso(5),
      deleted_at: null,
      time_zone: tz,
      record_id: rec1Id,
      test: "25-OH Vitamin D",
      value: "34",
      unit: "ng/mL",
      reference_range: "30 - 100 ng/mL",
      measured_date: daysAgoDate(5),
    },
  ];

  const appt1Id = newUuid();
  const futureDate = new Date(now);
  futureDate.setDate(futureDate.getDate() + 6);
  futureDate.setHours(10, 30, 0, 0);

  db.appointments = [
    {
      id: appt1Id,
      profile_id: pid,
      created_at: daysAgoIso(12),
      updated_at: daysAgoIso(12),
      deleted_at: null,
      time_zone: tz,
      doctor_id: doc1Id,
      starts_at: futureDate.toISOString(),
      reason: "6-Month Blood Pressure & Lab Review",
      status: "upcoming",
      outcome: "",
    },
  ];

  db.visit_questions = [
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(4),
      updated_at: daysAgoIso(4),
      deleted_at: null,
      time_zone: tz,
      appointment_id: appt1Id,
      text: "My LDL was 106 mg/dL — should we focus on dietary changes before retesting?",
      answered: false,
    },
    {
      id: newUuid(),
      profile_id: pid,
      created_at: daysAgoIso(3),
      updated_at: daysAgoIso(3),
      deleted_at: null,
      time_zone: tz,
      appointment_id: appt1Id,
      text: "Are morning seated BP readings averaging ~123/79 mmHg in the target range you want?",
      answered: false,
    },
  ];

  return db;
}
