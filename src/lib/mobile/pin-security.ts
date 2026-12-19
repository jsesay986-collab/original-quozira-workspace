const PIN_LENGTH = 6;
const PIN_SALT_BYTES = 16;
const PIN_HASH_BITS = 256;
const PIN_HASH_ITERATIONS = 180_000;

type StoredPinVerifier = {
  version: 1;
  salt: string;
  hash: string;
};

export const MOBILE_PIN_ENABLED_EVENT = "quozira:mobile-pin-enabled";

export function getMobilePinStorageKeys(profileId: string) {
  return {
    pin: `quozira.mobile.pin.v1:${profileId}`,
    attempts: `quozira.mobile.pin-attempts.v1:${profileId}`,
    reset: `quozira.mobile.pin-reset.v1:${profileId}`,
  };
}

export function isValidMobilePin(pin: string) {
  return new RegExp(`^[0-9]{${PIN_LENGTH}}$`).test(pin);
}

export async function createMobilePinVerifier(pin: string): Promise<string> {
  if (!isValidMobilePin(pin)) {
    throw new Error("The app PIN must contain exactly six digits.");
  }

  const cryptoApi = getCryptoApi();
  const salt = cryptoApi.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
  const key = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PIN_HASH_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    PIN_HASH_BITS,
  );

  const verifier: StoredPinVerifier = {
    version: 1,
    salt: toHex(salt),
    hash: toHex(new Uint8Array(derivedBits)),
  };
  return JSON.stringify(verifier);
}

export async function verifyMobilePin(
  pin: string,
  serializedVerifier: string,
): Promise<boolean> {
  if (!isValidMobilePin(pin)) return false;

  let verifier: unknown;
  try {
    verifier = JSON.parse(serializedVerifier);
  } catch {
    throw new Error("The saved app PIN data is invalid.");
  }

  if (
    typeof verifier !== "object" ||
    verifier === null ||
    !("version" in verifier) ||
    verifier.version !== 1 ||
    !("salt" in verifier) ||
    typeof verifier.salt !== "string" ||
    !/^[0-9a-f]{32}$/i.test(verifier.salt) ||
    !("hash" in verifier) ||
    typeof verifier.hash !== "string" ||
    !/^[0-9a-f]{64}$/i.test(verifier.hash)
  ) {
    throw new Error("The saved app PIN data is invalid.");
  }

  const cryptoApi = getCryptoApi();
  const salt = fromHex(verifier.salt);
  const expectedHash = fromHex(verifier.hash);
  const key = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PIN_HASH_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    PIN_HASH_BITS,
  );

  return constantTimeEqual(new Uint8Array(derivedBits), expectedHash);
}

function getCryptoApi(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure PIN verification is unavailable in this connection.");
  }

  return globalThis.crypto;
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string) {
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}
