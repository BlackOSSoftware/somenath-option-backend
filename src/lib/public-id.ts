import { randomInt, randomUUID } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I/O confusion

function pickLetter() {
  return ALPHABET[randomInt(ALPHABET.length)];
}

/** Generates a short unique public id like RCM450Y (3 letters + 3 digits + 1 letter). */
export function generatePublicId(): string {
  const letters = Array.from({ length: 3 }, pickLetter).join("");
  const digits = String(randomInt(100, 1000));
  return `${letters}${digits}${pickLetter()}`;
}

/** UUID fallback kept for internal use only. */
export const newInternalId = () => randomUUID();
