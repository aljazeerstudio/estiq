import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
export const DUMMY_HASH = "$2b$12$Phl7fabFXL60f99x1k2HKO2VQw5W6Qk3xU3yc91rltshBzi4LYjvK";

export function passwordProblem(p) {
  if (typeof p !== "string" || p.length < 8) return "Use at least 8 characters";
  if (p.length > 128) return "Use at most 128 characters";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use at least one letter and one number";
  return null;
}

export const hashPassword = (p) => bcrypt.hash(p, 12);
export const checkPassword = (p, hash) => bcrypt.compare(p, hash);

// Readable temporary passwords: no 0/O, 1/l/I.
const ALPHA = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
export function temporaryPassword() {
  const pick = (set, n) => Array.from({ length: n }, () => set[randomInt(set.length)]).join("");
  return `${pick(ALPHA, 4)}-${pick(DIGITS, 4)}-${pick(ALPHA, 4)}`;
}

export function lockMessage(lockedUntil) {
  const minutes = Math.ceil((lockedUntil - Date.now()) / 60000);
  return `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
