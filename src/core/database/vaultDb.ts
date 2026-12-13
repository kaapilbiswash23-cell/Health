import {
  decryptBytesWithKey,
  decryptJsonWithKey,
  encryptBytesWithKey,
  encryptJsonWithKey,
  exportKeyRawB64,
  generateMasterKey,
  importKeyRawB64,
} from "../security/crypto";
import { HealthDatabase } from "../domain/types";

const DB_NAME = "medicare_vault_v1";
const DB_VERSION = 1;
const STORE_META = "vault_meta";
const STORE_ATTACHMENTS = "encrypted_attachments";

const KEY_MASTER = "master_key_raw";
const KEY_PAYLOAD = "encrypted_db_payload";
const KEY_PIN_RECORD = "app_lock_pin_hash";
const KEY_EMERGENCY_CACHE = "emergency_public_cache";

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        db.createObjectStore(STORE_ATTACHMENTS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(storeName: string, key: string, value: unknown): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbClearAll(): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_ATTACHMENTS], "readwrite");
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_ATTACHMENTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface EmergencyPublicSnapshot {
  name: string;
  blood_group: string;
  organ_donor: boolean;
  allergies: { substance: string; reaction: string; severity: string }[];
  conditions: { name: string; status: string }[];
  medications: { name: string; strength: string }[];
  contacts: { name: string; relation: string; phone: string }[];
  visibility: HealthDatabase["settings"]["emergency_card"];
}

export async function ensureOrGetMasterKey(): Promise<{
  key: CryptoKey;
  status: "ready" | "key_missing_with_data";
}> {
  const storedB64 = await idbGet<string>(STORE_META, KEY_MASTER);
  const existingPayload = await idbGet<{ iv: string; ciphertext: string }>(
    STORE_META,
    KEY_PAYLOAD
  );

  if (!storedB64 && existingPayload) {
    // Blueprint rule: Never silently erase if key is missing while encrypted data exists!
    throw new Error("VAULT_KEY_MISSING");
  }

  if (storedB64) {
    const key = await importKeyRawB64(storedB64);
    return { key, status: "ready" };
  }

  const freshKey = await generateMasterKey();
  const exported = await exportKeyRawB64(freshKey);
  await idbSet(STORE_META, KEY_MASTER, exported);
  return { key: freshKey, status: "ready" };
}

export async function loadEncryptedDatabase(
  key: CryptoKey
): Promise<HealthDatabase | null> {
  const payload = await idbGet<{ iv: string; ciphertext: string }>(
    STORE_META,
    KEY_PAYLOAD
  );
  if (!payload) return null;
  return decryptJsonWithKey<HealthDatabase>(payload, key);
}

export async function saveEncryptedDatabase(
  db: HealthDatabase,
  key: CryptoKey
): Promise<void> {
  const encrypted = await encryptJsonWithKey(db, key);
  await idbSet(STORE_META, KEY_PAYLOAD, encrypted);

  // Update scoped emergency snapshot only with user-selected fields if allowed without lock
  if (db.settings.emergency_card.allow_without_lock) {
    const vis = db.settings.emergency_card;
    const snapshot: EmergencyPublicSnapshot = {
      name: db.profile.name,
      blood_group: vis.show_blood_group ? db.profile.blood_group : "",
      organ_donor: vis.show_organ_donor ? db.profile.organ_donor : false,
      allergies: vis.show_allergies
        ? db.allergies
            .filter((a) => !a.deleted_at)
            .map((a) => ({ substance: a.substance, reaction: a.reaction, severity: a.severity }))
        : [],
      conditions: vis.show_conditions
        ? db.conditions
            .filter((c) => !c.deleted_at && c.status !== "resolved")
            .map((c) => ({ name: c.name, status: c.status }))
        : [],
      medications: vis.show_medications
        ? db.medications
            .filter((m) => !m.deleted_at)
            .map((m) => ({ name: m.name, strength: m.strength }))
        : [],
      contacts: vis.show_contacts
        ? db.emergency_contacts
            .filter((c) => !c.deleted_at)
            .sort((a, b) => a.priority - b.priority)
            .map((c) => ({ name: c.name, relation: c.relation, phone: c.phone }))
        : [],
      visibility: vis,
    };
    await idbSet(STORE_META, KEY_EMERGENCY_CACHE, snapshot);
  } else {
    await idbDelete(STORE_META, KEY_EMERGENCY_CACHE);
  }
}

export async function loadEmergencyPublicSnapshot(): Promise<EmergencyPublicSnapshot | null> {
  const snap = await idbGet<EmergencyPublicSnapshot>(STORE_META, KEY_EMERGENCY_CACHE);
  return snap ?? null;
}

export async function savePinHash(record: { salt: string; hash: string } | null): Promise<void> {
  if (!record) {
    await idbDelete(STORE_META, KEY_PIN_RECORD);
    return;
  }
  await idbSet(STORE_META, KEY_PIN_RECORD, record);
}

export async function loadPinHash(): Promise<{ salt: string; hash: string } | null> {
  const rec = await idbGet<{ salt: string; hash: string }>(STORE_META, KEY_PIN_RECORD);
  return rec ?? null;
}

// Attachment binary vault (AES-256-GCM per file)
export async function saveEncryptedAttachmentBytes(
  attachmentId: string,
  plainBytes: ArrayBuffer,
  key: CryptoKey
): Promise<{ iv_b64: string; checksum: string }> {
  const { iv_b64, ciphertext, checksum } = await encryptBytesWithKey(plainBytes, key);
  await idbSet(STORE_ATTACHMENTS, attachmentId, ciphertext);
  return { iv_b64, checksum };
}

export async function loadDecryptedAttachmentBytes(
  attachmentId: string,
  iv_b64: string,
  key: CryptoKey
): Promise<ArrayBuffer | null> {
  const ciphertext = await idbGet<ArrayBuffer>(STORE_ATTACHMENTS, attachmentId);
  if (!ciphertext) return null;
  return decryptBytesWithKey(ciphertext, iv_b64, key);
}

export async function getRawAttachmentCiphertext(
  attachmentId: string
): Promise<ArrayBuffer | null> {
  const buf = await idbGet<ArrayBuffer>(STORE_ATTACHMENTS, attachmentId);
  return buf ?? null;
}

export async function eraseAllVaultData(): Promise<void> {
  await idbClearAll();
}
