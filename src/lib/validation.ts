import { z } from "zod";

export const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "That password is too long.")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use both letters and numbers.");

export const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(120);

export type FormState = { error?: string; ok?: boolean; message?: string };

export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Please check the form.";
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}
