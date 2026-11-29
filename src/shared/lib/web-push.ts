/**
 * Ruang Pintar — Standard Web Push Engine (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
 *
 * Menggunakan Web Crypto API murni (crypto.subtle) tanpa dependensi Node-spesifik
 * sehingga berjalan identik di Node.js, Vitest, dan Cloudflare Workers (workerd).
 */

export interface WebPushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject?: string;
}

export interface WebPushSendResult {
  ok: boolean;
  status: number;
  expired: boolean;
  error?: string;
}

const textEncoder = new TextEncoder();

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(input: string): Uint8Array {
  const normalized = input.trim().replace(/-/g, "+").replace(/_/g, "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(paddingLength);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Menghasilkan pasangan kunci VAPID P-256 baru (untuk setup environment).
 */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
  const jwkPriv = await crypto.subtle.exportKey("jwk", keyPair.privateKey);

  if (!jwkPriv.d) {
    throw new Error("Gagal mengekspor kunci privat VAPID.");
  }

  return {
    publicKey: toBase64Url(rawPub),
    privateKey: jwkPriv.d,
  };
}

function resolveEnvVar(name: string): string {
  if (typeof process !== "undefined" && process.env && process.env[name]) {
    return String(process.env[name]).trim();
  }
  try {
    const { getCloudflareContext } = require("@opennextjs/cloudflare");
    const ctx = getCloudflareContext();
    const val = ctx?.env?.[name];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  } catch {
    // Not running inside OpenNext Cloudflare context
  }
  return "";
}

/**
 * Membaca konfigurasi VAPID dari environment server secara aman.
 */
export function getServerVapidConfig(): VapidConfig | null {
  const publicKey =
    resolveEnvVar("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || resolveEnvVar("VAPID_PUBLIC_KEY");
  const privateKey = resolveEnvVar("VAPID_PRIVATE_KEY");
  const subject = resolveEnvVar("VAPID_SUBJECT") || "mailto:admin@ruangpintar.id";

  if (!publicKey || !privateKey) {
    return null;
  }

  return { publicKey, privateKey, subject };
}

export function getPublicVapidKey(): string | null {
  const publicKey =
    resolveEnvVar("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || resolveEnvVar("VAPID_PUBLIC_KEY");
  return publicKey || null;
}

/**
 * Membuat header Authorization VAPID (RFC 8292) bertanda tangan ES256.
 */
export async function createVapidAuthHeader(endpoint: string, vapid: VapidConfig): Promise<string> {
  const pubBytes = fromBase64Url(vapid.publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error("Format VAPID public key tidak valid (harus 65-byte uncompressed P-256).");
  }

  const x = toBase64Url(pubBytes.slice(1, 33));
  const y = toBase64Url(pubBytes.slice(33, 65));

  const signingKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x,
      y,
      d: vapid.privateKey,
      ext: true,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const audience = new URL(endpoint).origin;
  const expiration = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const subject = vapid.subject || "mailto:admin@ruangpintar.id";

  const headerB64 = toBase64Url(textEncoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payloadB64 = toBase64Url(
    textEncoder.encode(
      JSON.stringify({
        aud: audience,
        exp: expiration,
        sub: subject,
      })
    )
  );

  const signingInput = textEncoder.encode(`${headerB64}.${payloadB64}`);
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      signingKey,
      toArrayBuffer(signingInput)
    )
  );

  const jwt = `${headerB64}.${payloadB64}.${toBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Mengenkripsi payload Web Push sesuai RFC 8291 (Content-Encoding: aes128gcm).
 */
export async function encryptWebPushPayload(
  payloadText: string,
  p256dhBase64Url: string,
  authBase64Url: string,
  options?: {
    salt?: Uint8Array;
    ephemeralKeyPair?: CryptoKeyPair;
  }
): Promise<Uint8Array> {
  const uaPubBytes = fromBase64Url(p256dhBase64Url);
  if (uaPubBytes.length !== 65 || uaPubBytes[0] !== 0x04) {
    throw new Error("Kunci p256dh perangkat tidak valid.");
  }

  const authSecret = fromBase64Url(authBase64Url);
  if (authSecret.length < 16) {
    throw new Error("Secret auth perangkat tidak valid.");
  }

  const uaPubKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(uaPubBytes),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const asKeyPair =
    options?.ephemeralKeyPair ??
    (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));

  const asPubBytes = new Uint8Array(await crypto.subtle.exportKey("raw", asKeyPair.publicKey));
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaPubKey }, asKeyPair.privateKey, 256)
  );

  const salt = options?.salt ?? crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291 Section 3.3: IKM = HKDF(salt=auth_secret, IKM=ecdh_secret, info="WebPush: info\0" || ua_public || as_public)
  const ikmBaseKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(sharedSecret),
    "HKDF",
    false,
    ["deriveBits"]
  );
  const keyInfo = concatBytes(textEncoder.encode("WebPush: info\0"), uaPubBytes, asPubBytes);
  const ikm = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(authSecret),
        info: toArrayBuffer(keyInfo),
      },
      ikmBaseKey,
      256
    )
  );

  // RFC 8188: derive CEK (16 bytes) and NONCE (12 bytes) from PRK(salt, IKM)
  const prkBaseKey = await crypto.subtle.importKey("raw", toArrayBuffer(ikm), "HKDF", false, [
    "deriveBits",
  ]);
  const cekBytes = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(textEncoder.encode("Content-Encoding: aes128gcm\0")),
      },
      prkBaseKey,
      128
    )
  );
  const nonceBytes = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(textEncoder.encode("Content-Encoding: nonce\0")),
      },
      prkBaseKey,
      96
    )
  );

  const cekKey = await crypto.subtle.importKey("raw", toArrayBuffer(cekBytes), "AES-GCM", false, [
    "encrypt",
  ]);

  // RFC 8188 final record delimiter byte 0x02
  const plaintext = concatBytes(textEncoder.encode(payloadText), new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: toArrayBuffer(nonceBytes) },
      cekKey,
      toArrayBuffer(plaintext)
    )
  );

  // Header: salt (16B) || rs=4096 (4B BE) || idlen=65 (1B) || keyid (65B)
  const recordSize = new Uint8Array([0x00, 0x00, 0x10, 0x00]);
  const keyIdLen = new Uint8Array([asPubBytes.length]);

  return concatBytes(salt, recordSize, keyIdLen, asPubBytes, ciphertext);
}

/**
 * Mengirim satu push notification ke endpoint perangkat browser/PWA.
 */
export async function sendWebPushNotification(
  subscription: WebPushSubscriptionKeys,
  payload: WebPushPayload,
  vapidConfig?: VapidConfig | null
): Promise<WebPushSendResult> {
  const vapid = vapidConfig ?? getServerVapidConfig();
  if (!vapid) {
    return {
      ok: false,
      status: 0,
      expired: false,
      error: "Kunci VAPID server belum dikonfigurasi.",
    };
  }

  try {
    const payloadJson = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "/dashboard",
      tag: payload.tag || "ruang-pintar-notif",
      icon: payload.icon || "/icons/icon-192x192.png",
      badge: payload.badge || "/icons/icon-192x192.png",
      data: payload.data || {},
    });

    const [authorization, bodyBytes] = await Promise.all([
      createVapidAuthHeader(subscription.endpoint, vapid),
      encryptWebPushPayload(payloadJson, subscription.p256dh, subscription.auth),
    ]);

    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "high",
      },
      body: toArrayBuffer(bodyBytes),
    });

    const expired = response.status === 404 || response.status === 410;
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        expired,
        error: `Push endpoint merespons HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      status: response.status,
      expired: false,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      expired: false,
      error: err instanceof Error ? err.message : "Gagal mengirim Web Push",
    };
  }
}
