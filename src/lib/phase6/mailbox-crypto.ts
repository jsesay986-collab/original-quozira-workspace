import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

export type EncryptedMailboxPassword = {
  ciphertext: string;
  nonce: string;
  authTag: string;
};

export class MailboxDecryptionError extends Error {
  constructor() {
    super("The stored mailbox password could not be decrypted.");
    this.name = "MailboxDecryptionError";
  }
}

function readEncryptionKey():
  | { key: Buffer; error?: never }
  | { key?: never; error: string } {
  const encoded = process.env.STAFF_EMAIL_ENCRYPTION_KEY?.trim();
  if (!encoded) {
    return {
      error:
        "Set STAFF_EMAIL_ENCRYPTION_KEY on the server before configuring staff mailboxes.",
    };
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    return {
      error:
        "STAFF_EMAIL_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
    };
  }

  return { key };
}

export function getMailboxEncryptionKeyStatus():
  | { configured: true }
  | { configured: false; message: string } {
  const result = readEncryptionKey();
  return result.key
    ? { configured: true }
    : { configured: false, message: result.error };
}

function getEncryptionKey() {
  const result = readEncryptionKey();
  if (!result.key) {
    throw new Error(result.error);
  }
  return result.key;
}

export function encryptMailboxPassword(password: string): EncryptedMailboxPassword {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), nonce);
  const ciphertext = Buffer.concat([
    cipher.update(password, "utf8"),
    cipher.final(),
  ]);

  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptMailboxPassword(
  encrypted: EncryptedMailboxPassword
): string {
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(encrypted.nonce, "base64")
    );
    decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new MailboxDecryptionError();
  }
}
