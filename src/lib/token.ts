import "server-only";

const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A hard-to-guess code with no look-alike characters (same alphabet as random_code() in the database). */
export function random(len: number): string {
  // Draw from 0..219 only (4 × 55), so every character is equally likely.
  let out = "";
  while (out.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) {
      if (b < 220 && out.length < len) out += ALPHABET[b % 55];
    }
  }
  return out;
}
