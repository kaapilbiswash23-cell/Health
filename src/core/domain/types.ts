export type ISOString = string;

export interface BaseEntity {
  id: string;
  created_at: ISOString;
  updated_at: ISOString;
  deleted_at: ISOString | null;
  time_zone: string;
}

export interface ProfileOwnedEntity extends BaseEntity {
  profile_id: string;
}

export interface Profile extends BaseEntity {
  name: string;
  birth_date: string;
  sex: "female" | "male" | "other" | "prefer_not_to_say";
  height_cm: number | null;
  blood_group: string;
  organ_donor: boolean;
}

export interface EmergencyContact extends ProfileOwnedEntity {
  name: string;
  relation: string;
  phone: string;
  priority: number;
}

export interface Condition extends ProfileOwnedEntity {
  name: string;
  status: "active" | "managed" | "resolved";
  since: string;
  notes: string;
}

export interface Allergy extends ProfileOwnedEntity {
  substance: string;
  reaction: string;
  severity: "mild" | "moderate" | "severe";
}

export interface Medication extends ProfileOwnedEntity {
  name: string;
  form: "tablet" | "capsule" | "liquid" | "inhaler" | "injection" | "other";
  strength: string;
  instructions: string;
  prescriber_id: string | null;
  start_date: string;
  end_date: string | null;
  stock: number | null;
}

export type TimeZonePolicy = "keep_local_clock" | "keep_fixed_interval";

export interface MedSchedule extends ProfileOwnedEntity {
  medication_id: string;
  rule: "daily" | "weekdays" | "as_needed";
  times: string[]; // HH:mm in 24h format
  dose_amount: string;
  time_zone_policy: TimeZonePolicy;
  anchor_utc?: string;
}

export type DoseStatus = "taken" | "skipped" | "missed" | "snoozed";

export interface DoseLog extends ProfileOwnedEntity {
  schedule_id: string;
  medication_id: string;
  due_at: ISOString; // Unique key with schedule_id
  status: DoseStatus;
  acted_at: ISOString | null;
  note: string;
}

export interface SymptomEntry extends ProfileOwnedEntity {
  symptom: string;
  category?: string;
  body_location?: string;
  severity: number; // 0-10
  started_at: ISOString;
  ended_at: ISOString | null;
  triggers: string;
  notes: string;
}

export type VitalType =
  | "blood_pressure"
  | "heart_rate"
  | "weight"
  | "temperature"
  | "blood_glucose"
  | "spo2";

export interface VitalReading extends ProfileOwnedEntity {
  type: VitalType;
  value_1: number;
  value_2: number | null; // Diastolic for BP
  unit: string;
  measured_at: ISOString;
  context: string;
  source: "manual" | "cuff" | "scale" | "meter";
}

export interface VitalTarget extends ProfileOwnedEntity {
  type: VitalType;
  low: number;
  high: number;
  unit: string;
  set_by: string; // Clinician / Report name
}

export interface SleepLog extends ProfileOwnedEntity {
  start: ISOString;
  end: ISOString;
  quality: 1 | 2 | 3 | 4 | 5;
  notes: string;
}

export interface WaterLog extends ProfileOwnedEntity {
  amount_ml: number;
  logged_at: ISOString;
}

export interface ActivityLog extends ProfileOwnedEntity {
  kind: "walk" | "run" | "cycle" | "strength" | "yoga" | "swim" | "other";
  duration_min: number;
  steps: number | null;
  distance_km: number | null;
  effort: "light" | "moderate" | "vigorous";
  logged_at: ISOString;
}

export interface MedicalRecord extends ProfileOwnedEntity {
  type: "lab_report" | "imaging" | "discharge" | "prescription" | "note";
  title: string;
  date: string;
  doctor_id: string | null;
  notes: string;
}

export interface Attachment extends ProfileOwnedEntity {
  record_id: string;
  name: string;
  mime: string;
  size: number;
  checksum: string;
  iv_b64: string; // AES-GCM IV stored with metadata, ciphertext stored in attachment vault
}

export interface LabResult extends ProfileOwnedEntity {
  record_id: string;
  test: string;
  value: string;
  unit: string;
  reference_range: string;
  measured_date: string;
}

export interface Doctor extends ProfileOwnedEntity {
  name: string;
  specialty: string;
  clinic: string;
  phone: string;
  address: string;
}

export interface Appointment extends ProfileOwnedEntity {
  doctor_id: string | null;
  starts_at: ISOString;
  reason: string;
  status: "upcoming" | "completed" | "cancelled";
  outcome: string;
}

export interface VisitQuestion extends ProfileOwnedEntity {
  appointment_id: string;
  text: string;
  answered: boolean;
}

export interface AiThread extends ProfileOwnedEntity {
  title: string;
}

export interface AiMessage extends ProfileOwnedEntity {
  thread_id: string;
  role: "user" | "assistant";
  text: string;
  shared_record_ids: string[];
  provider?: string;
}

export interface EmergencyCardVisibility {
  allow_without_lock: boolean;
  show_blood_group: boolean;
  show_organ_donor: boolean;
  show_allergies: boolean;
  show_conditions: boolean;
  show_medications: boolean;
  show_contacts: boolean;
}

export interface AppSettings {
  theme: "light" | "dark" | "system";
  water_goal_ml: number;
  sleep_goal_min: number;
  steps_goal: number;
  lock_enabled: boolean;
  lock_timeout_min: number;
  show_med_names_in_notifications: boolean;
  ai_consent_granted: boolean;
  ai_consent_timestamp: ISOString | null;
  emergency_card: EmergencyCardVisibility;
  unit_prefs: {
    weight: "kg" | "lb";
    temperature: "C" | "F";
    glucose: "mg/dL" | "mmol/L";
  };
}

export interface HealthDatabase {
  schema_version: number;
  onboarding_completed: boolean;
  profile: Profile;
  emergency_contacts: EmergencyContact[];
  conditions: Condition[];
  allergies: Allergy[];
  medications: Medication[];
  med_schedules: MedSchedule[];
  dose_logs: DoseLog[];
  symptom_entries: SymptomEntry[];
  vital_readings: VitalReading[];
  vital_targets: VitalTarget[];
  sleep_logs: SleepLog[];
  water_logs: WaterLog[];
  activity_logs: ActivityLog[];
  medical_records: MedicalRecord[];
  attachments: Attachment[];
  lab_results: LabResult[];
  doctors: Doctor[];
  appointments: Appointment[];
  visit_questions: VisitQuestion[];
  ai_threads: AiThread[];
  ai_messages: AiMessage[];
  settings: AppSettings;
}

export type MainTab = "today" | "track" | "records" | "care" | "assistant";
export type TrackSubTab = "medicines" | "vitals" | "symptoms" | "wellness" | "trends";
