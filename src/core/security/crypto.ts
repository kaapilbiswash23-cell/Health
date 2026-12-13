// Web Crypto AES-256-GCM encryption & PBKDF2 key derivation utilities

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generateMasterKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportKeyRawB64(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", key);
  return toBase64(new Uint8Array(raw));
}

export async function importKeyRawB64(b64: string): Promise<CryptoKey> {
  const raw = fromBase64(b64);
  return crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function encryptJsonWithKey(
  data: unknown,
  key: CryptoKey
): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );
  return {
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptJsonWithKey<T>(
  payload: { iv: string; ciphertext: string },
  key: CryptoKey
): Promise<T> {
  const iv = fromBase64(payload.iv);
  const cipherBytes = fromBase64(payload.ciphertext);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipherBytes
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as T;
}

export async function encryptBytesWithKey(
  bytes: ArrayBuffer,
  key: CryptoKey
): Promise<{ iv_b64: string; ciphertext: ArrayBuffer; checksum: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const hashBuf = await crypto.subtle.digest("SHA-256", bytes);
  const checksum = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    bytes
  );
  return {
    iv_b64: toBase64(iv),
    ciphertext,
    checksum,
  };
}

export async function decryptBytesWithKey(
  ciphertext: ArrayBuffer,
  iv_b64: string,
  key: CryptoKey
): Promise<ArrayBuffer> {
  const iv = fromBase64(iv_b64);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
}

// Passphrase-derived key (PBKDF2-SHA256) for encrypted backups
async function deriveBackupKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 210000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export interface EncryptedBackupEnvelope {
  format: "medicare-encrypted-backup";
  version: 1;
  created_at: string;
  kdf: "PBKDF2-SHA256";
  iterations: 210000;
  salt: string;
  iv: string;
  ciphertext: string;
}

export async function createEncryptedBackup(
  payload: unknown,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const key = await deriveBackupKey(passphrase, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plainBytes
  );
  return {
    format: "medicare-encrypted-backup",
    version: 1,
    created_at: new Date().toISOString(),
    kdf: "PBKDF2-SHA256",
    iterations: 210000,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptEncryptedBackup<T>(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<T> {
  if (envelope.format !== "medicare-encrypted-backup" || envelope.version !== 1) {
    throw new Error("Unrecognized backup file format.");
  }
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const cipherBytes = fromBase64(envelope.ciphertext);
  const key = await deriveBackupKey(passphrase, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipherBytes
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as T;
}

// App Lock PIN verification via salted PBKDF2-SHA256 hash
export async function hashPin(pin: string): Promise<{ salt: string; hash: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    baseKey,
    256
  );
  return {
    salt: toBase64(salt),
    hash: toBase64(new Uint8Array(bits)),
  };
}

export async function verifyPin(
  pin: string,
  stored: { salt: string; hash: string }
): Promise<boolean> {
  const salt = fromBase64(stored.salt);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    baseKey,
    256
  );
  const candidate = toBase64(new Uint8Array(bits));
  return candidate === stored.hash;
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  return toBase64(new Uint8Array(buf));
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  return fromBase64(b64).buffer;
}
