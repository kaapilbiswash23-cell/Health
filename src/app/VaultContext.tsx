import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  EmergencyPublicSnapshot,
  ensureOrGetMasterKey,
  eraseAllVaultData,
  getRawAttachmentCiphertext,
  loadDecryptedAttachmentBytes,
  loadEmergencyPublicSnapshot,
  loadEncryptedDatabase,
  loadPinHash,
  saveEncryptedAttachmentBytes,
  saveEncryptedDatabase,
  savePinHash,
} from "../core/database/vaultDb";
import { createEmptyDatabase, createSampleDatabase } from "../core/database/sampleData";
import { HealthDatabase } from "../core/domain/types";
import {
  EncryptedBackupEnvelope,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  createEncryptedBackup,
  decryptEncryptedBackup,
  hashPin,
  verifyPin,
} from "../core/security/crypto";

export interface UndoToast {
  id: string;
  message: string;
  onUndo: () => void;
}

interface BackupPayloadV1 {
  database: HealthDatabase;
  attachments: {
    id: string;
    plain_b64: string;
  }[];
}

interface VaultContextValue {
  status: "loading" | "locked" | "key_missing" | "ready";
  db: HealthDatabase | null;
  emergencySnapshot: EmergencyPublicSnapshot | null;
  toasts: UndoToast[];
  pushToast: (message: string, onUndo?: () => void) => void;
  dismissToast: (id: string) => void;
  updateDb: (updater: (draft: HealthDatabase) => HealthDatabase) => Promise<void>;
  completeOnboarding: (opts: {
    mode: "blank" | "sample";
    name: string;
    bloodGroup: string;
    birthDate: string;
    pin?: string;
  }) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lockNow: () => void;
  setAppLockPin: (pin: string | null) => Promise<void>;
  saveAttachment: (file: File, attachmentId: string) => Promise<{ iv_b64: string; checksum: string }>;
  openDecryptedAttachmentUrl: (attachmentId: string, iv_b64: string, mime: string) => Promise<string | null>;
  exportEncryptedBackupFile: (passphrase: string) => Promise<void>;
  restoreFromEncryptedBackupFile: (fileText: string, passphrase: string) => Promise<void>;
  eraseAllData: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<VaultContextValue["status"]>("loading");
  const [db, setDb] = useState<HealthDatabase | null>(null);
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);
  const [emergencySnapshot, setEmergencySnapshot] =
    useState<EmergencyPublicSnapshot | null>(null);
  const [toasts, setToasts] = useState<UndoToast[]>([]);
  const inactivityTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((message: string, onUndo?: () => void) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [
      ...prev.slice(-2),
      {
        id,
        message,
        onUndo:
          onUndo ??
          (() => {
            /* noop */
          }),
      },
    ]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Initialize encrypted vault
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const snap = await loadEmergencyPublicSnapshot();
        if (!cancelled) setEmergencySnapshot(snap);

        const { key } = await ensureOrGetMasterKey();
        if (cancelled) return;
        setMasterKey(key);

        const existing = await loadEncryptedDatabase(key);
        const pinRecord = await loadPinHash();

        if (!existing) {
          const fresh = createEmptyDatabase();
          await saveEncryptedDatabase(fresh, key);
          if (!cancelled) {
            setDb(fresh);
            setStatus("ready");
          }
          return;
        }

        if (existing.settings.lock_enabled && pinRecord) {
          if (!cancelled) {
            setDb(null);
            setStatus("locked");
          }
          return;
        }

        if (!cancelled) {
          setDb(existing);
          setStatus("ready");
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof Error && err.message === "VAULT_KEY_MISSING") {
            setStatus("key_missing");
          } else {
            const snap = await loadEmergencyPublicSnapshot();
            setEmergencySnapshot(snap);
            setStatus("key_missing");
          }
        }
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync theme on <html>
  useEffect(() => {
    const pref = db?.settings.theme ?? "system";
    const apply = () => {
      const dark =
        pref === "dark" ||
        (pref === "system" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (pref === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [db?.settings.theme]);

  // Auto-lock after inactivity
  useEffect(() => {
    if (status !== "ready" || !db?.settings.lock_enabled) return;
    const timeoutMs = Math.max(1, db.settings.lock_timeout_min) * 60000;

    const resetTimer = () => {
      if (inactivityTimerRef.current) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      inactivityTimerRef.current = window.setTimeout(() => {
        setDb(null);
        setStatus("locked");
      }, timeoutMs);
    };

    resetTimer();
    const events = ["pointerdown", "keydown", "scroll"];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    return () => {
      if (inactivityTimerRef.current) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [status, db?.settings.lock_enabled, db?.settings.lock_timeout_min]);

  const updateDb = useCallback(
    async (updater: (draft: HealthDatabase) => HealthDatabase) => {
      if (!masterKey) return;
      setDb((prev) => {
        if (!prev) return prev;
        const cloned = structuredClone(prev);
        const next = updater(cloned);
        void saveEncryptedDatabase(next, masterKey).then(async () => {
          const snap = await loadEmergencyPublicSnapshot();
          setEmergencySnapshot(snap);
        });
        return next;
      });
    },
    [masterKey]
  );

  const completeOnboarding = useCallback(
    async (opts: {
      mode: "blank" | "sample";
      name: string;
      bloodGroup: string;
      birthDate: string;
      pin?: string;
    }) => {
      if (!masterKey) return;
      let nextDb =
        opts.mode === "sample"
          ? createSampleDatabase(opts.name.trim() || "Maya Lin")
          : createEmptyDatabase(opts.name.trim() || "Personal Profile");

      nextDb.onboarding_completed = true;
      if (opts.name.trim()) nextDb.profile.name = opts.name.trim();
      if (opts.bloodGroup) nextDb.profile.blood_group = opts.bloodGroup;
      if (opts.birthDate) nextDb.profile.birth_date = opts.birthDate;

      if (opts.pin && opts.pin.trim().length >= 4) {
        const hashed = await hashPin(opts.pin.trim());
        await savePinHash(hashed);
        nextDb.settings.lock_enabled = true;
      }

      await saveEncryptedDatabase(nextDb, masterKey);
      const snap = await loadEmergencyPublicSnapshot();
      setEmergencySnapshot(snap);
      setDb(nextDb);
      setStatus("ready");
    },
    [masterKey]
  );

  const unlockWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!masterKey) return false;
      const stored = await loadPinHash();
      if (!stored) return false;
      const valid = await verifyPin(pin.trim(), stored);
      if (!valid) return false;
      const loaded = await loadEncryptedDatabase(masterKey);
      if (!loaded) return false;
      setDb(loaded);
      setStatus("ready");
      return true;
    },
    [masterKey]
  );

  const lockNow = useCallback(() => {
    if (!db?.settings.lock_enabled) return;
    setDb(null);
    setStatus("locked");
  }, [db?.settings.lock_enabled]);

  const setAppLockPin = useCallback(
    async (pin: string | null) => {
      if (!masterKey || !db) return;
      if (!pin) {
        await savePinHash(null);
        await updateDb((d) => {
          d.settings.lock_enabled = false;
          return d;
        });
      } else {
        const hashed = await hashPin(pin);
        await savePinHash(hashed);
        await updateDb((d) => {
          d.settings.lock_enabled = true;
          return d;
        });
      }
    },
    [masterKey, db, updateDb]
  );

  const saveAttachment = useCallback(
    async (file: File, attachmentId: string) => {
      if (!masterKey) throw new Error("Vault is locked.");
      const bytes = await file.arrayBuffer();
      return saveEncryptedAttachmentBytes(attachmentId, bytes, masterKey);
    },
    [masterKey]
  );

  const openDecryptedAttachmentUrl = useCallback(
    async (attachmentId: string, iv_b64: string, mime: string) => {
      if (!masterKey) return null;
      const plainBytes = await loadDecryptedAttachmentBytes(
        attachmentId,
        iv_b64,
        masterKey
      );
      if (!plainBytes) return null;
      const blob = new Blob([plainBytes], { type: mime });
      return URL.createObjectURL(blob);
    },
    [masterKey]
  );

  const exportEncryptedBackupFile = useCallback(
    async (passphrase: string) => {
      if (!db || !masterKey) throw new Error("Vault must be unlocked to export.");
      if (passphrase.trim().length < 6) {
        throw new Error("Passphrase must be at least 6 characters.");
      }
      const attachments: BackupPayloadV1["attachments"] = [];
      for (const att of db.attachments) {
        if (att.deleted_at) continue;
        const cipher = await getRawAttachmentCiphertext(att.id);
        if (cipher) {
          const plain = await loadDecryptedAttachmentBytes(
            att.id,
            att.iv_b64,
            masterKey
          );
          if (plain) {
            attachments.push({
              id: att.id,
              plain_b64: arrayBufferToBase64(plain),
            });
          }
        }
      }
      const payload: BackupPayloadV1 = { database: db, attachments };
      const envelope = await createEncryptedBackup(payload, passphrase);
      const blob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `medicare-backup-${new Date().toISOString().slice(0, 10)}.medicare.enc.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
    [db, masterKey]
  );

  const restoreFromEncryptedBackupFile = useCallback(
    async (fileText: string, passphrase: string) => {
      const envelope = JSON.parse(fileText) as EncryptedBackupEnvelope;
      const payload = await decryptEncryptedBackup<BackupPayloadV1>(
        envelope,
        passphrase
      );
      if (!payload?.database?.profile?.id) {
        throw new Error("Decrypted backup does not contain a valid MediCare database.");
      }
      await eraseAllVaultData();
      const { key } = await ensureOrGetMasterKey();
      setMasterKey(key);

      // Re-encrypt attachments under the new local vault key
      for (const attItem of payload.attachments ?? []) {
        const plainBuf = base64ToArrayBuffer(attItem.plain_b64);
        const { iv_b64, checksum } = await saveEncryptedAttachmentBytes(
          attItem.id,
          plainBuf,
          key
        );
        const meta = payload.database.attachments.find((a) => a.id === attItem.id);
        if (meta) {
          meta.iv_b64 = iv_b64;
          meta.checksum = checksum;
        }
      }

      payload.database.settings.lock_enabled = false;
      await saveEncryptedDatabase(payload.database, key);
      const snap = await loadEmergencyPublicSnapshot();
      setEmergencySnapshot(snap);
      setDb(payload.database);
      setStatus("ready");
    },
    []
  );

  const eraseAllData = useCallback(async () => {
    await eraseAllVaultData();
    const { key } = await ensureOrGetMasterKey();
    setMasterKey(key);
    const fresh = createEmptyDatabase();
    await saveEncryptedDatabase(fresh, key);
    setEmergencySnapshot(null);
    setDb(fresh);
    setStatus("ready");
  }, []);

  return (
    <VaultContext.Provider
      value={{
        status,
        db,
        emergencySnapshot,
        toasts,
        pushToast,
        dismissToast,
        updateDb,
        completeOnboarding,
        unlockWithPin,
        lockNow,
        setAppLockPin,
        saveAttachment,
        openDecryptedAttachmentUrl,
        exportEncryptedBackupFile,
        restoreFromEncryptedBackupFile,
        eraseAllData,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error("useVault must be used within VaultProvider");
  }
  return ctx;
}
